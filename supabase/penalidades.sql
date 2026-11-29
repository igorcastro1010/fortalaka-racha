-- Trabalho em andamento: nao aplicar antes de concluir e validar a integracao.
-- Depende de presenca-rodada.sql. Sem backfill de faltas anteriores.
begin;

create table if not exists public.penalidades_ausencia (
  id uuid primary key default gen_random_uuid(),
  racha_origem_id uuid not null references public.rachas(id),
  jogador_id uuid not null references public.profiles(id),
  valor_centavos integer not null check (valor_centavos >= 0),
  status text not null default 'pendente' check (status in ('pendente','aceita','quitada','isenta')),
  criado_por uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (racha_origem_id, jogador_id)
);
alter table public.penalidades_ausencia enable row level security;
revoke all on public.penalidades_ausencia from public, anon, authenticated;

create or replace function public.gerar_penalidade_ausencia()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform 1 from public.profiles where id=new.jogador_id for update;
  if not new.presente then
    insert into public.penalidades_ausencia(racha_origem_id,jogador_id,valor_centavos,criado_por)
    values(new.racha_id,new.jogador_id,300,new.atualizado_por)
    on conflict(racha_origem_id,jogador_id) do nothing;
  end if;
  return new;
end; $$;
revoke all on function public.gerar_penalidade_ausencia() from public, anon, authenticated;
drop trigger if exists gerar_penalidade_ausencia on public.presencas_rodada;
create trigger gerar_penalidade_ausencia after insert or update of presente on public.presencas_rodada
  for each row execute function public.gerar_penalidade_ausencia();

-- O registro e seus itens sao internos: somente a RPC pode criar o aceite.
create table if not exists public.aceites_penalidade (
  id uuid primary key default gen_random_uuid(),
  racha_id uuid not null references public.rachas(id),
  jogador_id uuid not null references public.profiles(id),
  valor_racha_centavos integer not null check(valor_racha_centavos >= 0),
  valor_penalidades_centavos integer not null check(valor_penalidades_centavos >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.aceites_penalidade_itens (
  aceite_id uuid not null references public.aceites_penalidade(id),
  penalidade_id uuid not null references public.penalidades_ausencia(id),
  valor_centavos integer not null check(valor_centavos >= 0),
  primary key(aceite_id,penalidade_id)
);
alter table public.aceites_penalidade enable row level security;
alter table public.aceites_penalidade_itens enable row level security;
revoke all on public.aceites_penalidade, public.aceites_penalidade_itens from public,anon,authenticated;

create or replace function public.consultar_penalidades_inscricao(p_racha uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare ids jsonb; soma bigint;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Entre para participar.'; end if;
  if not exists(select 1 from public.rachas where id=p_racha and estado='aberto') then raise exception 'A lista esta fechada.'; end if;
  select coalesce(jsonb_agg(id order by id),'[]'::jsonb),coalesce(sum(valor_centavos),0)
    into ids,soma from public.penalidades_ausencia where jogador_id=auth.uid() and status in ('pendente','aceita');
  return jsonb_build_object('penalidades',ids,'valor_racha_centavos',1500,'penalidade_centavos',soma,'total_centavos',1500+soma);
end; $$;
revoke all on function public.consultar_penalidades_inscricao(uuid) from public,anon;
grant execute on function public.consultar_penalidades_inscricao(uuid) to authenticated;

create or replace function public.bloquear_inscricao_penalidade_pendente()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.jogador_id is not null and new.status = 'confirmado' and (tg_op = 'INSERT' or old.status is distinct from 'confirmado') then
    perform 1 from public.profiles where id=new.jogador_id for update;
    if exists(select 1 from public.penalidades_ausencia p where p.jogador_id=new.jogador_id and p.status in ('pendente','aceita'))
      and not exists(select 1 from public.aceites_penalidade a where a.racha_id=new.racha_id and a.jogador_id=new.jogador_id
        and not exists(select 1 from public.penalidades_ausencia p where p.jogador_id=new.jogador_id and p.status in ('pendente','aceita')
          and not exists(select 1 from public.aceites_penalidade_itens i where i.aceite_id=a.id and i.penalidade_id=p.id and i.valor_centavos=p.valor_centavos))) then
      raise exception 'Aceite da penalidade pendente necessario.';
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.bloquear_inscricao_penalidade_pendente() from public, anon, authenticated;
drop trigger if exists bloquear_inscricao_penalidade_pendente on public.racha_participantes;
create trigger bloquear_inscricao_penalidade_pendente before insert or update of status on public.racha_participantes
  for each row execute function public.bloquear_inscricao_penalidade_pendente();

create or replace function public.aceitar_penalidades_e_inscrever(p_racha uuid,p_forma_pagamento text,p_aceito boolean,p_total_centavos bigint,p_penalidades jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare proposta jsonb; aceite uuid;
begin
  if p_aceito is distinct from true then raise exception 'Aceite obrigatorio.'; end if;
  perform 1 from public.profiles where id=auth.uid() and active for update;
  if not found then raise exception 'Entre para participar.'; end if;
  perform 1 from public.rachas where id=p_racha and estado='aberto' for update;
  if not found then raise exception 'A lista esta fechada.'; end if;
  proposta := public.consultar_penalidades_inscricao(p_racha);
  if p_total_centavos is distinct from (proposta->>'total_centavos')::bigint or p_penalidades is distinct from proposta->'penalidades' then
    raise exception 'Valores ou penalidades alterados; confira novamente.';
  end if;
  insert into public.aceites_penalidade(racha_id,jogador_id,valor_racha_centavos,valor_penalidades_centavos)
    values(p_racha,auth.uid(),1500,(proposta->>'penalidade_centavos')::integer) returning id into aceite;
  insert into public.aceites_penalidade_itens(aceite_id,penalidade_id,valor_centavos)
    select aceite,id,valor_centavos from public.penalidades_ausencia where jogador_id=auth.uid() and status in ('pendente','aceita');
  perform public.inscricao_rodada(p_racha,null,true,p_forma_pagamento);
end; $$;
revoke all on function public.aceitar_penalidades_e_inscrever(uuid,text,boolean,bigint,jsonb) from public,anon;
grant execute on function public.aceitar_penalidades_e_inscrever(uuid,text,boolean,bigint,jsonb) to authenticated;

commit;
