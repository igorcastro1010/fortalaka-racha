import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export async function adminFixture() {
  const db = new PGlite();
  const admin = randomUUID(), player = randomUUID(), round = randomUUID();
  const scalar = async (query, args = []) => Object.values((await db.query(query, args)).rows[0])[0];
  const install = async (...files) => {
    for (const file of files) await db.exec(readFileSync(`supabase/${file}.sql`, 'utf8'));
  };
  const user = async (id, role = 'authenticated') => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    if (role === 'authenticated') await db.exec('set role authenticated');
    else if (role === 'anon') await db.exec('set role anon');
  };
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
    await install('schema','sorteio-times','validacao-sorteio-avatars','partidas-estatisticas','avaliacoes','finalizar-rodada','entrada-avaliacoes',
      'fluxo-principal','fluxo-sem-posicoes','avaliacoes-elegibilidade','correcao-inscricao-lista','pagamentos','presenca-rodada',
      'penalidades','penalidades-datas','penalidades-financeiro','notificacoes','penalidades-administracao',
      'penalidades-isencao','penalidades-revisao-financeira','seguranca-funcoes-pos-auditoria');
    const today = await scalar("select (now() at time zone 'America/Fortaleza')::date::text");
    for (const [id,name] of [[admin,'Organizador de teste'],[player,'Jogador de teste']]) {
      await db.query('insert into auth.users values($1,$2,$3)', [id,'local@example.invalid',JSON.stringify({ name })]);
    }
    await db.query("update public.profiles set role='organizador' where id=$1", [admin]);
    await user(admin, 'owner');
    await db.query("insert into public.rachas(id,nome,data) values($1,'Rodada de teste',$2)", [round,today]);
    const participant = await scalar("insert into public.racha_participantes(racha_id,jogador_id,nome,tipo,forma_pagamento) values($1,$2,'Teste','linha','pix') returning id", [round,player]);
    return { db, admin, player, round, participant, today, scalar, install, user };
  } catch (error) {
    await db.close();
    throw error;
  }
}
