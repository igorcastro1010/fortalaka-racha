// node tests/penalidades.test.mjs <diretorio com @electric-sql/pglite>
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const { PGlite } = createRequire(resolve(process.argv[2], 'package.json'))('@electric-sql/pglite');
const db = new PGlite();
const sql = name => readFileSync(`supabase/${name}.sql`, 'utf8');
const scalar = async (query, args = []) => Object.values((await db.query(query, args)).rows[0])[0];
const admin = randomUUID(), player = randomUUID(), oldRound = randomUUID(), round = randomUUID();

try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
    grant usage on schema storage to authenticated,anon;
    grant select,insert,update,delete on storage.objects to authenticated;`);
  for (const name of ['schema','sorteio-times','validacao-sorteio-avatars','partidas-estatisticas','avaliacoes','finalizar-rodada','entrada-avaliacoes','fluxo-principal','fluxo-sem-posicoes','avaliacoes-elegibilidade','correcao-inscricao-lista','pagamentos','presenca-rodada']) await db.exec(sql(name));
  for (const id of [admin, player]) await db.query('insert into auth.users values($1,$2,$3)', [id,'local@example.invalid',JSON.stringify({ name: 'Teste' })]);
  await db.query("update public.profiles set role='organizador' where id=$1", [admin]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
  await db.query("insert into public.rachas(id,nome,data) values($1,'Anterior','2026-10-01'),($2,'Atual','2026-11-01')", [oldRound,round]);
  await db.query("insert into public.racha_participantes(racha_id,jogador_id,nome,tipo,status,forma_pagamento) values($1,$3,'Teste','linha','confirmado','pix'),($2,$3,'Teste','linha','confirmado','pix')", [oldRound,round,player]);
  await db.query('select public.registrar_presenca($1,$2,false,0)', [oldRound,player]);
  await db.exec(sql('penalidades'));
  await db.exec(sql('penalidades-datas'));
  assert.equal(await scalar('select count(*)::int from public.penalidades_ausencia'), 0, 'Instalação não cria penalidades retroativas');
  await db.query('select public.registrar_presenca($1,$2,false,0)', [round,player]);
  await db.query('select public.registrar_presenca($1,$2,false,0)', [round,player]);
  assert.equal(await scalar('select count(*)::int from public.penalidades_ausencia where racha_origem_id=$1 and jogador_id=$2', [round,player]), 1, 'Falta repetida não duplica penalidade');
  await db.query('select public.registrar_presenca($1,$2,true,0)', [round,player]);
  assert.equal(await scalar('select count(*)::int from public.penalidades_ausencia where racha_origem_id=$1 and jogador_id=$2 and status=$3', [round,player,'pendente']), 1, 'Correção para presente mantém a pendência');
  const nextRound = randomUUID();
  await db.query("insert into public.rachas(id,nome,data) values($1,'Próxima','2026-11-08')", [nextRound]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [player]);
  await db.exec('set role authenticated');
  await assert.rejects(() => db.query('select * from public.penalidades_ausencia'), /permission denied/i);
  await assert.rejects(() => db.query('insert into public.aceites_penalidade(racha_id,jogador_id,valor_racha_centavos,valor_penalidades_centavos) values($1,$2,1500,0)', [nextRound,player]), /permission denied/i);
  await assert.rejects(
    () => db.query("insert into public.racha_participantes(racha_id,jogador_id,nome,tipo,status,forma_pagamento) values($1,$2,'Teste','linha','confirmado','pix')", [nextRound,player]),
    /penalidade|aceite/i,
    'Inscrição direta deve exigir aceite das penalidades pendentes',
  );
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
  await db.query('select public.registrar_presenca($1,$2,true,0)', [oldRound,player]);
  await db.query('select public.registrar_presenca($1,$2,false,0)', [oldRound,player]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [player]);
  await db.exec('set role authenticated');
  const proposal = await scalar('select public.consultar_penalidades_inscricao($1)', [nextRound]);
  assert.equal(proposal.valor_racha_centavos, 1500);
  assert.equal(proposal.penalidade_centavos, 600);
  assert.deepEqual(proposal.detalhes.map(item => item.data).sort(), ['2026-10-01','2026-11-01']);
  assert.equal(proposal.total_centavos, 2100);
  await assert.rejects(() => db.query('select public.aceitar_penalidades_e_inscrever($1,$2,$3,$4,$5)', [nextRound,'pix',false,2100,proposal.penalidades]), /aceite/i);
  await assert.rejects(() => db.query('select public.aceitar_penalidades_e_inscrever($1,$2,$3,$4,$5)', [nextRound,'pix',true,1,proposal.penalidades]), /alterad|valor/i);
  await assert.rejects(() => db.query('select public.aceitar_penalidades_e_inscrever($1,$2,$3,$4,$5)', [nextRound,'pix',true,2100,[]]), /alterad|valor/i);
  await assert.rejects(() => db.query('select public.aceitar_penalidades_e_inscrever($1,$2,$3,$4,$5)', [nextRound,'cartao',true,2100,proposal.penalidades]), /pix|dinheiro/i);
  await db.query('select public.aceitar_penalidades_e_inscrever($1,$2,$3,$4,$5)', [nextRound,'pix',true,2100,proposal.penalidades]);
  assert.equal(await scalar("select count(*)::int from public.racha_participantes where racha_id=$1 and jogador_id=$2 and status='confirmado'", [nextRound,player]), 1);
  await db.exec('reset role');
  assert.equal(await scalar("select count(*)::int from public.penalidades_ausencia where jogador_id=$1 and status='pendente'", [player]), 2, 'Aceite não quita a penalidade');
  assert.equal(await scalar('select count(*)::int from public.aceites_penalidade'), 1, 'Tentativas inválidas não persistem aceite');
  console.log('PASS ausência, soma, RLS, bloqueio, aceite e inscrição atômica');
} finally { await db.close(); }
