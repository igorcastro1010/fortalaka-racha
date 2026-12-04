import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.profiles(id uuid primary key,name text,avatar_url text,active boolean);
    create table public.rachas(id int primary key,data date);
    create table public.partidas(id int primary key,racha_id int,time_a_id int,time_b_id int,placar_a int,placar_b int,status text);
    create table public.partida_jogadores(partida_id int,jogador_id uuid,time_id int,participou boolean);
    create table public.eventos_partida(partida_id int,jogador_id uuid,tipo text,quantidade int);
    create table public.avaliacoes(racha_id int,avaliado_id uuid,passe int,chute int,velocidade int,defesa int,fisico int);
    create function public.faltou_rodada(int,uuid) returns boolean language sql stable as $$select false$$;
    insert into public.profiles values ('00000000-0000-4000-8000-000000000001','Ativo',null,true);
    insert into public.rachas values (1,'2026-11-30'),(2,'2026-12-31'),(3,'2027-01-01');
    insert into public.partidas values (1,1,1,2,3,0,'finalizada'),(2,2,1,2,3,0,'finalizada'),(3,3,1,2,3,0,'finalizada'),(4,2,1,2,3,0,'aberta');
    insert into public.partida_jogadores select id,'00000000-0000-4000-8000-000000000001',1,true from public.partidas;
    insert into public.eventos_partida select id,'00000000-0000-4000-8000-000000000001','gol',id from public.partidas;
    insert into public.eventos_partida values (2,'00000000-0000-4000-8000-000000000001','assistencia',1);
    insert into public.avaliacoes values
      (1,'00000000-0000-4000-8000-000000000001',1,1,1,1,1),
      (2,'00000000-0000-4000-8000-000000000001',3,3,3,3,3),
      (2,'00000000-0000-4000-8000-000000000001',5,5,5,5,5);
  `);
  await db.exec(readFileSync('supabase/migrations/20261204180000_ranking_temporada.sql','utf8'));
  const query = (start, end) => db.query('select * from public.ler_ranking_periodo($1,$2)', [start,end]);
  await db.exec('set role anon');
  await assert.rejects(query('2026-12-01','2027-01-01'), /permission denied/);
  await db.exec('reset role; set role authenticated');
  await assert.rejects(query('2026-12-01','2027-01-01'), /Entre/);
  await db.exec("set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001'");
  const [dec] = (await query('2026-12-01','2027-01-01')).rows;
  assert.deepEqual([dec.jogos, dec.gols, dec.assistencias, dec.vitorias, dec.nota_geral_100], [1,2,1,1,80]);
  const [nov] = (await query('2026-11-01','2026-12-01')).rows;
  assert.equal(nov.nota_geral_100, null);
  assert.deepEqual((await query('2026-10-01','2026-11-01')).rows, []);
  await assert.rejects(query('2026-01-01','2027-04-01'), /inválido/);
} finally {
  await db.close();
}
