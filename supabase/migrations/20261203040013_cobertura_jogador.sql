-- Cobertura preserva a composição sorteada e registra o time efetivo por partida.
begin;
create table if not exists public.coberturas_rodada (
  id uuid primary key default gen_random_uuid(),
  racha_id uuid not null references public.rachas(id),
  ausente_id uuid not null references public.profiles(id),
  substituto_id uuid not null references public.profiles(id),
  time_coberto_id uuid not null references public.times(id),
  time_original_id uuid not null references public.times(id),
  ativa boolean not null default true,
  criado_por uuid not null references public.profiles(id),
  criado_em timestamptz not null default now(),
  encerrado_em timestamptz,
  check (ausente_id <> substituto_id)
);
create unique index if not exists cobertura_ausente_ativa on public.coberturas_rodada(racha_id,ausente_id) where ativa;
create unique index if not exists cobertura_substituto_ativa on public.coberturas_rodada(racha_id,substituto_id) where ativa;
alter table public.coberturas_rodada enable row level security;
revoke all on public.coberturas_rodada from public,anon,authenticated;

create table if not exists public.coberturas_confronto (
  partida_id uuid not null references public.partidas(id),
  cobertura_id uuid not null references public.coberturas_rodada(id),
  substituto_id uuid not null references public.profiles(id),
  time_id uuid not null references public.times(id),
  criado_por uuid not null references public.profiles(id),
  criado_em timestamptz not null default now(),
  primary key(partida_id,cobertura_id),
  unique(partida_id,substituto_id)
);
alter table public.coberturas_confronto enable row level security;
revoke all on public.coberturas_confronto from public,anon,authenticated;

create or replace function public.validar_cobertura_confronto() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.status='finalizada' and old.status='aberta' and exists(
  select 1 from public.coberturas_rodada c
  where c.racha_id=new.racha_id and c.ativa
    and c.time_coberto_id in(new.time_a_id,new.time_b_id)
    and c.time_original_id in(new.time_a_id,new.time_b_id)
    and not exists(select 1 from public.coberturas_confronto cc where cc.partida_id=new.id and cc.cobertura_id=c.id)
 ) then raise exception 'Escolha o substituto para este confronto antes de finalizar.'; end if;
 return new;
end; $$;
drop trigger if exists validar_cobertura_confronto on public.partidas;
create trigger validar_cobertura_confronto before update on public.partidas
for each row execute function public.validar_cobertura_confronto();
revoke all on function public.validar_cobertura_confronto() from public,anon,authenticated;

create or replace function public.validar_jogador_partida() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform 1 from public.partidas where id=new.partida_id for update;
 if tg_op='UPDATE' then
  if new.partida_id<>old.partida_id or new.jogador_id<>old.jogador_id or new.time_id<>old.time_id then raise exception 'A identidade histórica da participação não pode mudar.'; end if;
 else
  if not exists(select 1 from public.partidas p where p.id=new.partida_id and new.time_id in(p.time_a_id,p.time_b_id)
    and (exists(select 1 from public.time_jogadores j where j.time_id=new.time_id and j.jogador_id=new.jogador_id and j.ativo)
      or exists(select 1 from public.coberturas_rodada c where c.racha_id=p.racha_id and c.ativa and c.substituto_id=new.jogador_id and c.time_coberto_id=new.time_id and c.time_original_id not in(p.time_a_id,p.time_b_id))
      or exists(select 1 from public.coberturas_confronto c where c.partida_id=p.id and c.substituto_id=new.jogador_id and c.time_id=new.time_id))) then
    raise exception 'Jogador não pertence aos times desta partida.';
  end if;
 end if;
 return new;
end; $$;

revoke all on function public.validar_jogador_partida() from public,anon,authenticated;

create or replace function public.aplicar_coberturas_partida(p_partida uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.partidas; c public.coberturas_rodada; registro public.partida_jogadores;
begin
 select * into m from public.partidas where id=p_partida for update;
 if not found or m.status<>'aberta' then raise exception 'A partida precisa estar aberta.'; end if;
 for c in select * from public.coberturas_rodada where racha_id=m.racha_id and ativa and time_coberto_id in(m.time_a_id,m.time_b_id) loop
  select * into registro from public.partida_jogadores where partida_id=m.id and jogador_id=c.ausente_id;
  if found and registro.participou then
   if exists(select 1 from public.eventos_partida where partida_id=m.id and jogador_id=c.ausente_id) then raise exception 'O jogador ausente possui eventos; corrija antes de registrar a cobertura.'; end if;
   update public.partida_jogadores set participou=false where id=registro.id;
  end if;
  if c.time_original_id not in(m.time_a_id,m.time_b_id) then
   insert into public.partida_jogadores(partida_id,jogador_id,time_id,participou) values(m.id,c.substituto_id,c.time_coberto_id,true)
     on conflict(partida_id,jogador_id) do nothing;
   if not exists(select 1 from public.partida_jogadores where partida_id=m.id and jogador_id=c.substituto_id and time_id=c.time_coberto_id and participou) then raise exception 'A participação do substituto conflita com a súmula.'; end if;
  end if;
 end loop;
end; $$;
revoke all on function public.aplicar_coberturas_partida(uuid) from public,anon,authenticated;

create or replace function public.registrar_cobertura_rodada(p_racha uuid,p_ausente uuid,p_substituto uuid,p_versao_partida integer)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare alvo uuid; origem uuid; partida public.partidas; cobertura uuid;
begin
 if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem registrar cobertura.'; end if;
 perform 1 from public.rachas where id=p_racha and estado in('times_confirmados','em_andamento') for update;
 if not found then raise exception 'A rodada precisa ter times confirmados e estar em andamento.'; end if;
 select t.id into alvo from public.times t join public.time_jogadores j on j.time_id=t.id and j.ativo where t.racha_id=p_racha and t.ativo and t.confirmado and j.jogador_id=p_ausente;
 select t.id into origem from public.times t join public.time_jogadores j on j.time_id=t.id and j.ativo where t.racha_id=p_racha and t.ativo and t.confirmado and j.jogador_id=p_substituto;
 if alvo is null or origem is null or alvo=origem or p_ausente=p_substituto then raise exception 'Escolha jogadores de times diferentes e confirmados.'; end if;
 if not exists(select 1 from public.profiles where id=p_substituto and active) then raise exception 'O substituto precisa estar ativo.'; end if;
 if public.faltou_rodada(p_racha,p_substituto) then raise exception 'O substituto está marcado como ausente. Corrija a presença antes de continuar.'; end if;
 if exists(select 1 from public.coberturas_rodada where racha_id=p_racha and ativa and (ausente_id in(p_ausente,p_substituto) or substituto_id in(p_ausente,p_substituto))) then raise exception 'Um dos jogadores já participa de outra cobertura.'; end if;
 select * into partida from public.partidas where racha_id=p_racha and status='aberta' for update;
 if found and partida.versao is distinct from p_versao_partida then raise exception 'A partida foi alterada. Atualize antes de continuar.'; end if;
 if not found and p_versao_partida is not null then raise exception 'A partida foi alterada. Atualize antes de continuar.'; end if;
 if partida.id is not null and exists(
   select 1 from public.coberturas_rodada c join public.partida_jogadores j on j.partida_id=partida.id
     and j.jogador_id=c.substituto_id and j.time_id=c.time_coberto_id and j.participou
   where c.racha_id=p_racha and c.ausente_id=p_ausente and not c.ativa and c.substituto_id<>p_substituto
 ) then raise exception 'A cobertura anterior permanece nesta súmula. Registre o novo substituto na próxima partida.'; end if;
 insert into public.coberturas_rodada(racha_id,ausente_id,substituto_id,time_coberto_id,time_original_id,criado_por)
 values(p_racha,p_ausente,p_substituto,alvo,origem,auth.uid()) returning id into cobertura;
 if partida.id is not null then
  perform public.aplicar_coberturas_partida(partida.id);
  update public.partidas set updated_at=now() where id=partida.id;
 end if;
 update public.rachas set updated_at=now() where id=p_racha;
 return jsonb_build_object('id',cobertura);
end; $$;
revoke all on function public.registrar_cobertura_rodada(uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.registrar_cobertura_rodada(uuid,uuid,uuid,integer) to authenticated;

create or replace function public.ler_coberturas_rodada(p_racha uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Acesso não autorizado.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'ausenteId',c.ausente_id,'ausente',a.name,
   'substitutoId',c.substituto_id,'substituto',s.name,'timeCoberto',t.nome,'timeOriginal',o.nome,
   'timeCobertoId',t.id,'timeOriginalId',o.id,
   'confrontoSubstituto',(select pr.name from public.coberturas_confronto cc
     join public.partidas p on p.id=cc.partida_id and p.status='aberta'
     join public.profiles pr on pr.id=cc.substituto_id where cc.cobertura_id=c.id limit 1)) order by a.name,c.id)
   from public.coberturas_rodada c join public.profiles a on a.id=c.ausente_id join public.profiles s on s.id=c.substituto_id
   join public.times t on t.id=c.time_coberto_id join public.times o on o.id=c.time_original_id where c.racha_id=p_racha and c.ativa),'[]'::jsonb);
end; $$;
create or replace function public.encerrar_cobertura_rodada(p_racha uuid,p_cobertura uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem encerrar cobertura.'; end if;
 perform 1 from public.rachas where id=p_racha and estado in('times_confirmados','em_andamento') for update;
 if not found then raise exception 'A rodada precisa estar em andamento.'; end if;
 update public.coberturas_rodada set ativa=false,encerrado_em=now() where id=p_cobertura and racha_id=p_racha and ativa;
 if not found then raise exception 'Cobertura não encontrada.'; end if;
 update public.rachas set updated_at=now() where id=p_racha;
end; $$;
revoke all on function public.ler_coberturas_rodada(uuid),public.encerrar_cobertura_rodada(uuid,uuid) from public,anon;
grant execute on function public.ler_coberturas_rodada(uuid),public.encerrar_cobertura_rodada(uuid,uuid) to authenticated;

create or replace function public.registrar_cobertura_confronto(p_partida uuid,p_ausente uuid,p_substituto uuid,p_versao integer)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.partidas; c public.coberturas_rodada;
begin
 if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem registrar cobertura.'; end if;
 select * into m from public.partidas where id=p_partida;
 if not found then raise exception 'Partida não encontrada.'; end if;
 perform 1 from public.rachas where id=m.racha_id and estado='em_andamento' for update;
 if not found then raise exception 'A rodada precisa estar em andamento.'; end if;
 select * into m from public.partidas where id=p_partida for update;
 if m.status<>'aberta' or m.versao is distinct from p_versao then raise exception 'A partida foi alterada. Atualize antes de continuar.'; end if;
 select * into c from public.coberturas_rodada where racha_id=m.racha_id and ausente_id=p_ausente and ativa
   and time_coberto_id in(m.time_a_id,m.time_b_id) and time_original_id in(m.time_a_id,m.time_b_id);
 if not found then raise exception 'Esta cobertura não está em confronto direto.'; end if;
 if exists(select 1 from public.partida_jogadores where partida_id=m.id and jogador_id=p_substituto) then raise exception 'Este jogador já participa da partida.'; end if;
 if not exists(select 1 from public.racha_participantes rp join public.profiles pr on pr.id=rp.jogador_id
   where rp.racha_id=m.racha_id and rp.jogador_id=p_substituto and rp.status='confirmado' and pr.active)
   or public.faltou_rodada(m.racha_id,p_substituto) then raise exception 'Escolha um jogador disponível na rodada.'; end if;
 insert into public.coberturas_confronto(partida_id,cobertura_id,substituto_id,time_id,criado_por)
 values(m.id,c.id,p_substituto,c.time_coberto_id,auth.uid());
 insert into public.partida_jogadores(partida_id,jogador_id,time_id) values(m.id,p_substituto,c.time_coberto_id);
 update public.partidas set updated_at=now() where id=m.id;
end; $$;
revoke all on function public.registrar_cobertura_confronto(uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.registrar_cobertura_confronto(uuid,uuid,uuid,integer) to authenticated;

create or replace function public.criar_partida(p_racha uuid,p_time_a uuid,p_time_b uuid) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid;
begin
 if not public.is_organizer(auth.uid()) then raise exception 'Somente organizadores podem criar partidas.'; end if;
 insert into public.partidas(racha_id,time_a_id,time_b_id) values(p_racha,p_time_a,p_time_b) returning id into pid;
 insert into public.partida_jogadores(partida_id,jogador_id,time_id)
 select pid,j.jogador_id,j.time_id from public.time_jogadores j where j.time_id in(p_time_a,p_time_b) and j.ativo;
 if not exists(select 1 from public.partida_jogadores where partida_id=pid) then raise exception 'Os times não têm jogadores.'; end if;
 perform public.aplicar_coberturas_partida(pid);
 return pid;
end; $$;
commit;
