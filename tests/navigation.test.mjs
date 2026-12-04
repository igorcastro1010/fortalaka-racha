// Fluxo completo da navegação com componentes reais e PostgreSQL local.
// node tests/navigation.test.mjs <diretório com node_modules de esbuild, jsdom e PGlite>
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';

const dependencies = createRequire(resolve(process.argv[2], 'package.json'));
const { build } = dependencies('esbuild');
const { JSDOM } = dependencies('jsdom');
const fixture = spawn(process.execPath, ['tests/preview-sorteio.mjs', process.argv[2], process.argv[2], '--app', '--payments', '--no-css'], { stdio: ['ignore', 'pipe', 'inherit'] });
const originalFetch = globalThis.fetch;
const requests=[];
const completedReads=[];
globalThis.fetch=async(input,options)=>{
  if(String(input).endsWith('/api') && options?.body)requests.push(JSON.parse(options.body));
  const response = await originalFetch(input,options);
  if(String(input).endsWith('/api') && options?.body && !options.signal?.aborted) completedReads.push(JSON.parse(options.body));
  return response;
};
let root;
let window;
let testAct;
let playerId;

try {
  await new Promise((done, fail) => {
    fixture.stdout.on('data', chunk => { if (chunk.toString().includes('Validação isolada:')) done(); });
    fixture.once('exit', code => fail(new Error(`Preview encerrou: ${code}`)));
    fixture.once('error', fail);
  });
  const output = mkdtempSync(join(tmpdir(), 'fortalaka-navigation-'));
  const client = join(output, 'client.ts');
  writeFileSync(client, `import {createFixtureClient} from ${JSON.stringify(resolve('tests/fixture-client.mjs'))};export function createClient(){return createFixtureClient('http://127.0.0.1:3011',new URLSearchParams(window.location.search).get('role')||'organizador');}`);
  const router = join(output, 'router.ts');
  writeFileSync(router, 'export function useRouter(){return {replace(){},refresh(){}};}');
  const entry = join(output, 'entry.ts');
  writeFileSync(entry, `export {act,createElement} from 'react';export {createRoot} from 'react-dom/client';export {FortalakaApp} from ${JSON.stringify(resolve('src/components/app/FortalakaApp.tsx'))};`);
  const bundle = join(output, 'app.cjs');
  await build({ entryPoints: [entry], outfile: bundle, bundle: true, platform: 'node', jsx: 'automatic', tsconfig: resolve('tsconfig.json'), nodePaths: [resolve('node_modules')], plugins: [{name:'local-only',setup(b){b.onResolve({filter:/^@\/lib\/supabase\/client$/},()=>({path:client}));b.onResolve({filter:/^next\/navigation$/},()=>({path:router}));}}] });
  window = new JSDOM('<div></div>',{url:'http://127.0.0.1:3011/'}).window;
  globalThis.window=window;globalThis.self=window;globalThis.document=window.document;
  const { act, createElement, createRoot, FortalakaApp } = createRequire(import.meta.url)(bundle);
  testAct=act;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  async function flush() {
    await act(async () => { await new Promise(done => setTimeout(done, 20)); });
  }
  async function waitFor(check) {
    for (let i=0;i<100;i++) { await flush(); if(check()) return; }
    assert.fail(`Estado esperado não apareceu: ${document.body.textContent}`);
  }
  function button(name) {
    return [...document.querySelectorAll('button')].find(e => !e.closest('[hidden]') && !e.closest('dialog:not([open])') && (e.getAttribute('aria-label') === name || e.textContent.trim() === name));
  }
  async function click(name) {
    await waitFor(()=>button(name) && !button(name).disabled);
    await act(async()=>button(name).click());
  }
  async function openManagementOptions() {
    const summary=[...document.querySelectorAll('summary')].find(e=>!e.closest('[hidden]') && e.textContent.trim()==='Mais opções');
    if (!summary.parentElement.open) await act(async()=>summary.click());
  }
  async function selectMoney() {
    const moneyRadio = () => [...document.querySelectorAll('input[type="radio"]')].find(input => !input.closest('[hidden]') && input.closest('label')?.textContent.includes('Dinheiro'));
    await waitFor(moneyRadio);
    await act(async () => moneyRadio().click());
  }
  async function mount(role) {
    if(root) await act(async()=>root.unmount());
    window?.close();
    window = new JSDOM('<div id="root"></div>', {url:`http://127.0.0.1:3011/?role=${role}`}).window;
    for(const key of ['window','self','document','location','HTMLElement','HTMLDialogElement'])globalThis[key]=(key==='window'||key==='self')?window:window[key];
    window.confirm=()=>{throw new Error('Native confirmation is blocked');};
    window.scrollTo=()=>{};
    window.matchMedia=()=>({matches:true});
    window.HTMLElement.prototype.scrollIntoView=()=>{};
    window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    window.HTMLDialogElement.prototype.close=function(){this.open=false;};
    const data=await originalFetch('http://127.0.0.1:3011/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'user',role})}).then(r=>r.json());
    playerId=data.data.id;
    root=createRoot(document.getElementById('root'));
    await act(async()=>root.render(createElement(FortalakaApp,{profile:{id:data.data.id,name:'Conta teste',email:null,role,active:true}})));
    await waitFor(()=>document.body.textContent.includes('Rodada isolada'));
    assert.deepEqual([...document.querySelectorAll('nav[aria-label="Navegação principal"] button')].map(e=>e.textContent),['Início','Racha','Times','Avaliação','Resultados']);
  }
  await mount('jogador');
  assert(!document.querySelector('section[aria-label="Painel do Organizador"]'));
  assert(!requests.some(r=>r.name==='ler_times_rodada'||r.name==='ler_progresso_avaliacoes'),'Home do jogador não carrega dados do painel');
  await click('SAIR DA LISTA');
  await click('Cancelar');
  assert(button('SAIR DA LISTA'),'Cancelar a saída deve manter a inscrição');
  assert(!button('ENTRAR NA LISTA'));
  await click('SAIR DA LISTA');
  await click('Confirmar');
  await waitFor(()=>button('ENTRAR NA LISTA'));
  await click('ENTRAR NA LISTA');
  await selectMoney();
  await click('CONFIRMAR INSCRIÇÃO');
  await waitFor(()=>button('SAIR DA LISTA'));
  await click('SAIR DA LISTA');await click('Confirmar');await waitFor(()=>button('ENTRAR NA LISTA'));
  await click('ENTRAR NA LISTA');
  await selectMoney();
  await click('CONFIRMAR INSCRIÇÃO');
  await waitFor(()=>button('SAIR DA LISTA'));
  assert.equal(requests.filter(r=>r.name==='ler_partidas_rodada').length,1,'Inscrições do jogador não disparam leituras extras de partidas');
  requests.length=0; completedReads.length=0;
  await mount('organizador');
  const organizerPanel=()=>document.querySelector('section[aria-label="Painel do Organizador"]');
  async function expectOrganizerCTA(label){
    await click('Início');
    await waitFor(()=>organizerPanel()?.getAttribute('aria-busy')==='false');
    await waitFor(()=>organizerPanel()?.textContent.includes(label));
    return organizerPanel();
  }
  await waitFor(()=>organizerPanel()?.getAttribute('aria-busy')==='false');
  assert.deepEqual([...organizerPanel().querySelectorAll('dl dd')].map(e=>e.textContent),['10','0','0','FECHADAS']);
  // Contagem inicial exclui leituras abortadas e chamadas da sessão anterior.
  // O teste performance-browser mede separadamente todos os requests de rede.
  for(const name of ['ler_times_rodada','ler_partidas_rodada','ler_progresso_avaliacoes','avatars_da_rodada']){const count=completedReads.filter(r=>r.name===name && r.role==='organizador').length;assert(count >= 1 && count <= 2,`${name}: ${count} leituras concluídas na inicialização`);}
  assert(completedReads.filter(r=>r.table==='rachas' && r.role==='organizador').length <= 2,'Rodada compartilhada, com reconciliação inicial do socket');
  assert(completedReads.filter(r=>r.table==='racha_participantes' && r.role==='organizador').length <= 2,'Participantes compartilhados, com reconciliação inicial do socket');
  assert(!requests.some(r=>r.name==='ler_avaliacoes_atual'),'Painel usa progresso agregado, sem chamada pessoal redundante');
  await click('Racha');
  assert(!button('Fechar lista'), 'Consulta da lista não expõe gestão');
  await click('Gestão');
  await waitFor(()=>button('Fechar lista'));
  assert(![...document.querySelectorAll('h3')].some(e=>['Partidas','Avaliações'].includes(e.textContent)));
  await openManagementOptions();
  await click('Encerrar rodada');
  assert.equal(button('FINALIZAR RACHA').disabled,true);
  assert(!document.body.textContent.includes('ABRIR AVALIAÇÕES'));
  await click('Fechar lista');await click('Confirmar');
  await waitFor(()=>button('Reabrir lista'));
  await click('Reabrir lista');await click('Confirmar');await waitFor(()=>button('Fechar lista'));
  await click('Fechar lista');await click('Confirmar');await waitFor(()=>button('Reabrir lista'));
  await click('Times');
  assert(!button('Sortear times'), 'Consulta dos times não expõe ajustes');
  await click('Ajustes');
  assert(!document.body.textContent.toLowerCase().includes('goleiro'));
  await click('Sortear times');
  await waitFor(()=>button('Confirmar times') && !button('Confirmar times').disabled);
  await expectOrganizerCTA('REVISAR TIMES');
  assert(organizerPanel().textContent.includes('RASCUNHO'));
  await click('REVISAR TIMES');
  await click('Ajustes');
  assert(!document.body.textContent.toLowerCase().includes('goleiro'));
  await click('Confirmar times');await click('Confirmar');
  await waitFor(()=>document.body.textContent.includes('Times confirmados'));
  await click('Racha');await click('Gestão');await openManagementOptions();await click('Reabrir lista');
  await click('Confirmar');
  await waitFor(()=>button('Fechar lista'));
  await click('Resultados');
  await waitFor(()=>document.body.textContent.includes('Nenhuma partida começou ainda'));
  assert(!button('INICIAR PRIMEIRA PARTIDA'),'Fila antiga não habilita início com lista reaberta');
  assert(!button('Criar partida'));
  assert(!document.querySelector('section[aria-label="Resumo para compartilhar"]'),'Rodada aberta não oferece compartilhamento final');
  await click('Racha');await click('Gestão');await click('Fechar lista');await click('Confirmar');
  await waitFor(()=>button('Reabrir lista'));
  await click('Times');await click('Ajustes');await click('Confirmar times');await click('Confirmar');
  await waitFor(()=>document.body.textContent.includes('Times confirmados'));
  assert(!document.querySelector('[data-current-player="true"]'),
    'Organizador fora do sorteio nao deve ter jogador destacado');
  await mount('jogador');
  await click('Times');
  await waitFor(()=>document.body.textContent.includes('Times confirmados'));
  const highlightedPlayers = [...document.querySelectorAll('[data-current-player="true"]')];
  assert.equal(highlightedPlayers.length, 1, 'Somente o jogador conectado deve ser identificado');
  assert(highlightedPlayers[0].textContent.includes('Conta teste'), 'Destaque deve pertencer ao perfil conectado');
  assert(highlightedPlayers[0].classList.contains('bg-emerald-100'), 'Jogador conectado deve ter fundo verde claro');
  await mount('organizador');
  await click('Racha');
  await click('Gestão');
  await click('IR PARA RESULTADOS');
  await click('INICIAR PRIMEIRA PARTIDA');
  await expectOrganizerCTA('GERENCIAR PARTIDAS');
  assert(organizerPanel().textContent.includes('Partida em andamento.'));
  assert(organizerPanel().textContent.includes('EM CAMPO'));
  await click('GERENCIAR PARTIDAS');
  if (button('LANÇAR PLACAR E EVENTOS')) await click('LANÇAR PLACAR E EVENTOS');
  await click('Aumentar placar de Time 1');
  await waitFor(()=>document.body.textContent.includes('Placar atualizado.'));
  if (!button('Adicionar gols de Conta teste')) await click('Time 2');
  await waitFor(()=>button('Adicionar gols de Conta teste'));
  await click('Adicionar gols de Conta teste');
  await click('Aumentar placar de Time 1');
  await waitFor(()=>document.querySelector('dialog[open]')?.open);
  assert(document.body.textContent.includes('Time 1 atingiu 2 gols.'));
  await click('CONTINUAR');
  assert.equal(document.querySelectorAll('article').length,0, 'Partida aberta fica no placar, não no histórico');
  await click('Diminuir placar de Time 1');
  await click('Aumentar placar de Time 1');
  await waitFor(()=>document.querySelector('dialog[open]')?.open);
  await click('FINALIZAR');
  await click('Histórico');
  const completedMatches=[...document.querySelectorAll('summary')].find(element=>element.textContent.trim()==='Partidas da rodada atual');
  if(completedMatches && !completedMatches.parentElement.open) await act(async()=>completedMatches.click());
  await waitFor(()=>document.body.textContent.includes('Vencedor: Time 1'));
  assert.equal(document.querySelectorAll('article').length,1);
  await click('Ranking');
  await waitFor(()=>document.body.textContent.includes('Classificação por overall'));
  await click('Gols');
  assert.equal(button('Gols').getAttribute('aria-pressed'),'true');
  await click('Partidas');
  await click('Ranking');
  await waitFor(()=>button('Gols')?.getAttribute('aria-pressed')==='true');
  await click('Geral');
  await click('Racha');
  await click('Gestão');
  await openManagementOptions();
  if (button('Encerrar rodada').getAttribute('aria-expanded')==='false') await click('Encerrar rodada');
  await click('FINALIZAR RACHA');
  await waitFor(()=>document.querySelector('dialog[open]')?.open);
  await click('FINALIZAR');
  await waitFor(()=>/rodada finalizada/i.test(document.body.textContent));
  await expectOrganizerCTA('ABRIR AVALIAÇÕES');
  await click('ABRIR AVALIAÇÕES');
  await waitFor(()=>button('ABRIR AVALIAÇÕES'));
  assert(button('ABRIR AVALIAÇÕES'),'Atalho navega e não abre automaticamente');
  await click('Resultados');
  await click('Partidas'); await click('Resumo');
  await waitFor(()=>document.querySelector('section[aria-label="Resumo para compartilhar"]'));
  const postSummary=document.querySelector('section[aria-label="Resumo pós-racha"]');
  assert(postSummary,'Resumo visível somente após finalizar rodada');
  const numbers=postSummary.querySelector('section[aria-label="Números do racha"]');
  assert.deepEqual([...numbers.querySelectorAll('dd')].map(el=>el.textContent),['10','1','2','2,0']);
  assert(postSummary.querySelector('section[aria-label="Artilharia do racha"]'));
  assert(!postSummary.querySelector('section[aria-label="Assistências"]'),'Oculta assistências sem eventos');
  assert(!postSummary.querySelector('section[aria-label="Maiores notas"]'),'Oculta notas insuficientes');
  assert(postSummary.querySelector('section[aria-label="Resultados da rodada"]').textContent.includes('2 × 0'));
  assert(postSummary.querySelector('summary').textContent.includes('VER PARTICIPANTES · 10'));
  const shareLink=[...document.querySelectorAll('a')].find(a=>a.textContent.includes('COMPARTILHAR NO WHATSAPP'));
  assert(shareLink,'Rodada finalizada oferece o link de compartilhamento');
  const sharedText=new URL(shareLink.href).searchParams.get('text');
  assert(sharedText.includes('Time 1 2 x 0 Time 2'));
  assert(sharedText.includes('Conta teste — 1 gol'));
  assert(sharedText.includes('*MAIS VITÓRIAS*'));
  assert(button('COPIAR RESULTADO'));
  await click('VER RESUMO');
  assert([...document.querySelectorAll('dialog')].some(d=>d.open && d.textContent.includes(sharedText)));
  await click('Fechar resumo');
  await click('Avaliação');
  await click('Progresso');
  await click('ABRIR AVALIAÇÕES');
  await click('Confirmar');
  await waitFor(()=>document.body.textContent.includes('ABERTA'));
  await expectOrganizerCTA('ACOMPANHAR AVALIAÇÕES');
  await click('ACOMPANHAR AVALIAÇÕES');
  await mount('jogador');
  await click('Racha');
  await waitFor(()=>document.body.textContent.includes('RODADA FINALIZADA'));
  assert(!button('FINALIZAR RACHA'));
  await click('Resultados');
  await click('Histórico');
  await waitFor(()=>document.querySelectorAll('article').length===1);
  assert(!button('Editar resultado'));
  assert(!document.body.textContent.includes('NOVA PARTIDA'));
  await click('Avaliação');
  await click('Progresso');
  await click('AVALIAR MEU TIME');
  await waitFor(()=>document.body.textContent.includes('0 de 4 companheiros avaliados'));
  assert(!button('ABRIR AVALIAÇÕES'));
  const rpc=async(name,args)=>originalFetch('http://127.0.0.1:3011/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'rpc',role:'jogador',name,args})}).then(r=>r.json()).then(r=>r.data);
  const evaluation=await rpc('ler_avaliacoes_atual',{p_racha:null});
  const matches=await rpc('ler_partidas_rodada',{p_racha:evaluation.roundId});
  const players=matches.partidas[0].jogadores;
  const ownTeam=players.find(p=>p.jogador_id===playerId).time_id;
  const expected=players.filter(p=>p.time_id===ownTeam && p.jogador_id!==playerId).map(p=>`Avaliar ${p.nome}`).sort();
  const shown=[...document.querySelectorAll('button')].filter(e=>e.textContent==='AVALIAR').map(e=>e.getAttribute('aria-label')).sort();
  assert.deepEqual(shown,expected,'A lista deve excluir o próprio usuário e adversários');
  const evaluate=[...document.querySelectorAll('button')].find(e=>e.textContent==='AVALIAR');
  assert(evaluate);
  await act(async()=>evaluate.click());
  for(const label of ['Passe','Chute','Velocidade','Defesa','Físico'])assert(button(`${label}: 5 de 5`));
  await click('ENVIAR AVALIAÇÃO');
  await waitFor(()=>document.body.textContent.includes('1 de 4 companheiros avaliados'));
  assert(button('EDITAR'));
  await click('EDITAR');
  await click('Passe: 5 de 5');
  await click('ENVIAR AVALIAÇÃO');
  await waitFor(()=>document.body.textContent.includes('1 de 4 companheiros avaliados') && !button('ENVIAR AVALIAÇÃO'));
  const raters=players.filter(p=>p.time_id===ownTeam && p.jogador_id!==playerId).slice(0,2);
  async function receiveRating(actorId,scores){
    const result=await originalFetch('http://127.0.0.1:3011/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'rpc',role:'jogador',actorId,name:'salvar_avaliacao',args:{p_racha:evaluation.roundId,p_avaliado:playerId,p_passe:scores[0],p_chute:scores[1],p_velocidade:scores[2],p_defesa:scores[3],p_fisico:scores[4]}})}).then(r=>r.json());
    assert.equal(result.error,null);
  }
  await receiveRating(raters[0].jogador_id,[4,5,3,4,5]);
  await click('Abrir meu perfil');
  await click('Avaliações');
  await waitFor(()=>document.body.textContent.includes('A nota aparece com 2 respostas.'));
  assert(!document.querySelector('svg polygon[stroke="#f87171"]'),'Uma resposta ainda não desenha radar');
  await receiveRating(raters[1].jogador_id,[5,5,4,4,5]);
  await act(async()=>window.dispatchEvent(new window.Event('focus')));
  await waitFor(()=>document.querySelector('[aria-label="Nota geral: 88"]'));
  assert(document.querySelector('svg polygon[stroke="#f87171"]'),'Duas respostas desenham radar');
  assert(document.querySelector('svg[aria-label*="Passe: 9 de 10"]'));
  await click('Resultados');await click('Ranking');
  await waitFor(()=>document.querySelector('article [aria-label="Nota media 88"]'));
  assert(document.querySelector('section[aria-label="Ranking dos jogadores"] article').querySelector('[aria-label="Nota media 88"]'),'Maior overall aparece primeiro');
  await click('Partidas');
  await waitFor(()=>document.querySelector('section[aria-label="Maiores notas"]'));
  assert(document.querySelector('section[aria-label="Maiores notas"]').textContent.includes('88'));
  assert(document.body.textContent.includes('Overall histórico dos participantes desta rodada'));

  await click('Abrir meu perfil');
  await waitFor(()=>button('Sair da conta'));
  await mount('jogador');await click('Avaliação');await click('Progresso');await click('AVALIAR MEU TIME');
  await waitFor(()=>document.body.textContent.includes('1 de 4 companheiros avaliados'));
  await mount('organizador');await click('Avaliação');await click('Progresso');await click('FECHAR AVALIAÇÕES');
  await click('Confirmar');
  await waitFor(()=>document.body.textContent.includes('FECHADA'));
  await mount('jogador');await click('Avaliação');
  await click('Progresso');
  await waitFor(()=>document.body.textContent.includes('Avaliações fechadas'));
  assert(!button('AVALIAR MEU TIME'));
  await click('VER MINHAS AVALIAÇÕES');
  await waitFor(()=>document.body.textContent.includes('1 de 4 companheiros avaliados'));
  const viewOwn=[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')?.startsWith('Ver avaliação de '));
  assert(viewOwn,'Avaliações enviadas continuam acessíveis após fechar');
  await act(async()=>viewOwn.click());
  assert(button('ENVIAR AVALIAÇÃO').disabled,'Consulta fechada não permite enviar');
  assert(button('Passe: 5 de 5').disabled);
  assert.equal(button('Passe: 5 de 5').getAttribute('aria-pressed'),'true','Consulta carrega a nota enviada');
  assert(![...document.querySelectorAll('button')].some(e=>e.textContent==='EDITAR'));
  await mount('organizador');await click('Racha');
  await click('Gestão');
  await openManagementOptions();
  await waitFor(()=>button('Criar próxima rodada'));
  assert(!button('FINALIZAR RACHA'));
  await click('Criar próxima rodada');
  for(const [type,value] of [['date','2026-10-15'],['time','20:30'],['text','Quadra teste']])await act(async()=>{
    const input=document.querySelector(`input[type="${type}"]`);
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,value);
    input.dispatchEvent(new window.Event('input',{bubbles:true}));
    input.dispatchEvent(new window.Event('change',{bubbles:true}));
  });
  await act(async()=>document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
  await waitFor(()=>document.body.textContent.includes('Racha Fortalaka') && button('Fechar lista'));
  assert(document.body.textContent.includes('Quadra teste'));
  await click('Resultados');
  await waitFor(()=>document.body.textContent.includes('Nenhuma partida começou ainda'));
  assert(!document.querySelector('section[aria-label="Resumo pós-racha"]'),'Nova rodada não apresenta resumo final');
  assert(!document.querySelector('section[aria-label="Resumo para compartilhar"]'),'Nova rodada não compartilha partidas da rodada antiga');
  console.log('OK: cinco abas; processos separados; partida → rodada → avaliações; roles; envio/edição sem duplicata; Ranking e Perfil acessíveis.');
} finally {
  if(root)await testAct(async()=>root.unmount());
  window?.close();
  fixture.kill();
  globalThis.fetch=originalFetch;
}
// React/Next podem manter MessageChannels abertos no ambiente DOM isolado.
process.exit(0);
