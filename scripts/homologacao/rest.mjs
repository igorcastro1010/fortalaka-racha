import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(url, 'http://127.0.0.1:54321', 'Use somente o Supabase isolado.');
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.HOMOLOGACAO_SERVICE_KEY;
assert(anonKey && serviceKey);
const password = 'Fortalaka-fixture-2026!';
const email = (role) => `homologacao-${role}@example.com`;
const client = (key) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const service = client(serviceKey);
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const month = today.slice(0, 7) + '-01';
const [year, monthNumber] = month.split('-').map(Number);
const nextMonth = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
const monthArgs = { p_inicio: month, p_fim: nextMonth };

async function ok(query, operation) {
  const result = await query;
  assert.equal(result.error, null, `${operation}: ${result.error?.message ?? ''}`);
  return result.data;
}

async function login(role) {
  const user = client(anonKey);
  await ok(user.auth.signInWithPassword({ email: email(role), password }), 'Login ' + role);
  return user;
}

async function addRound(name, date, players) {
  const round = await ok(service.from('rachas').insert({ nome: name, data: date }).select('id').single(), 'Criar rodada');
  const rows = await ok(service.from('racha_participantes').insert(players.map(({ id, name }) => ({
    racha_id: round.id, jogador_id: id, nome: name, tipo: 'linha', forma_pagamento: 'pix',
  }))).select('id,jogador_id'), 'Inscrever elenco sintético');
  return { ...round, rows };
}

async function seed() {
  const users = await Promise.all(['organizador','jogador','a','b','c','d','e'].map(async role => {
    const name = role === 'jogador' ? 'Jogador Homologação' : 'Fixture ' + role;
    const data = await ok(service.auth.admin.createUser({ email: email(role), password, email_confirm: true, user_metadata: { name } }), 'Criar conta sintética');
    return { id: data.user.id, name };
  }));
  const [admin, ...players] = users;
  await ok(service.from('profiles').update({ role: 'organizador' }).eq('id', admin.id).select('id').single(), 'Organizador ativo');
  const organizer = await login('organizador');
  const historical = await addRound('Rodada histórica homologação', month, players);
  const rpc = (name, args) => ok(organizer.rpc(name, args), name);
  await rpc('alterar_estado_rodada', { p_racha: historical.id, p_estado: 'lista_fechada' });
  const state = await rpc('ler_times_rodada', {});
  const goalAuthor = historical.rows.find(row => row.jogador_id === players[0].id);
  const rest = historical.rows.filter(row => row.id !== goalAuthor.id);
  await rpc('salvar_rascunho_times', { p_racha: historical.id, p_versao: state.version, p_times: [
    { numero: 1, nome: 'Time 1', jogadores: [goalAuthor, ...rest.slice(0,2)].map(row=>row.id) },
    { numero: 2, nome: 'Time 2', jogadores: rest.slice(2).map(row=>row.id) },
  ] });
  const draft = await rpc('ler_times_rodada', {});
  await rpc('confirmar_rascunho_times', { p_racha: historical.id, p_versao: draft.version });
  const confirmed = await rpc('ler_times_rodada', {});
  const matchId = await rpc('criar_partida', { p_racha: historical.id, p_time_a: confirmed.teams[0].id, p_time_b: confirmed.teams[1].id });
  const matches = await rpc('ler_partidas_rodada', { p_racha: historical.id });
  const match = matches.partidas.find(item=>item.id===matchId);
  match.jogadores.find(item=>item.jogador_id===goalAuthor.jogador_id).gols = 2;
  await rpc('salvar_partida_com_desempate', { p_partida: match.id, p_versao: match.versao, p_placar_a: 2, p_placar_b: 0,
    p_status: 'finalizada', p_jogadores: match.jogadores, p_vencedor_penaltis: null });
  await rpc('finalizar_rodada', { p_racha: historical.id });
  await addRound('Rodada atual homologação', today, players);
  const ranking = await ok((await login('jogador')).rpc('ler_ranking_periodo', monthArgs), 'Ranking mensal vinculado à partida');
  assert.equal(ranking.find(p=>p.jogador_id===players[0].id)?.gols, 2);
  console.log('OK: Auth real, elenco e partida finalizada pelas RPCs oficiais, ranking mensal com gols reais da fixture.');
}

async function verify() {
  const admin = await login('organizador');
  const player = await login('jogador');
  const anonymous = client(anonKey);
  for (const [name,args] of [['ler_caixa',monthArgs],['ler_materiais',{p_pagina:0}],['ler_relatorio_mensal',{p_mes:month}]]) {
    for(const unauthorised of [anonymous,player]){
      const { error } = await unauthorised.rpc(name,args);
      assert.equal(error?.code,'42501',name);
    }
  }
  for (const table of ['caixa_config','caixa_lancamentos','materiais','materiais_movimentos']) {
    const { error } = await player.from(table).select('*').limit(1);
    assert.equal(error?.code,'42501',table);
  }
  const current = await ok(service.from('rachas').select('id').eq('nome','Rodada atual homologação').single(), 'Rodada em homologação');
  const participant = await ok(service.from('racha_participantes').select('id').eq('racha_id',current.id).limit(1).single(), 'Participante para confirmação');
  const cash = () => ok(admin.rpc('ler_caixa',monthArgs), 'Extrato após recebimento');
  const balance = (await cash()).saldo_disponivel;
  const receive = (status,value) => ok(admin.rpc('atualizar_pagamento',{p_participante:participant.id,p_status:status,p_valor:value}), 'Atualização de pagamento');
  await Promise.all([receive('recebido',15),receive('recebido',15)]);
  assert.equal((await cash()).saldo_disponivel,balance+1500);
  await Promise.all([receive('pendente',null),receive('pendente',null)]);
  assert.equal((await cash()).saldo_disponivel,balance);
  const inventory = await ok(admin.rpc('ler_materiais',{p_pagina:0}), 'Compra vinculada no navegador');
  assert.equal(inventory.itens.find(item=>item.nome==='Bola de treino')?.quantidade,2);
  assert.equal(inventory.historico.filter(item=>item.caixa_id).length,1);
  const report = await ok(admin.rpc('ler_relatorio_mensal',{p_mes:month}), 'Relatório pela API');
  assert(report.atual.esporte.partidas >= 1);
  assert.equal(report.atual.financeiro.saldo_final,balance);

  const object = Buffer.from('FORTALAKA: objeto sintético de homologação');
  const path = randomUUID() + '.txt';
  await ok(service.storage.createBucket('homologacao-origem'), 'Criar bucket isolado');
  await ok(service.storage.createBucket('homologacao-restaurado'), 'Criar destino isolado');
  await ok(service.storage.from('homologacao-origem').upload(path,object,{contentType:'text/plain'}), 'Gravar objeto sintético');
  const exported = await ok(service.storage.from('homologacao-origem').download(path), 'Exportar objeto sintético');
  await ok(service.storage.from('homologacao-restaurado').upload(path,exported,{contentType:'text/plain'}), 'Restaurar objeto sintético');
  const restored = await ok(service.storage.from('homologacao-restaurado').download(path), 'Ler cópia restaurada');
  assert.deepEqual(Buffer.from(await restored.arrayBuffer()),object);
  console.log('OK: isolamento por perfil, concorrência de baixa/estorno, vínculo financeiro, relatório e cópia sintética de Storage.');
}

if (process.argv[2] === 'seed') await seed();
else if (process.argv[2] === 'verify') await verify();
else throw new Error('Use seed ou verify.');
