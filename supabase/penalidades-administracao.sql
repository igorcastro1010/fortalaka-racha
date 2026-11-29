-- EM DESENVOLVIMENTO: nao aplicar antes de concluir isencao, interface e notificacoes.
-- Executar depois de penalidades-financeiro.sql e notificacoes.sql.
begin;
create table if not exists public.configuracao_penalidades (
  id boolean primary key default true check(id),
  valor_padrao_centavos integer not null check(valor_padrao_centavos between 0 and 10000000)
);
insert into public.configuracao_penalidades(id,valor_padrao_centavos) values(true,300) on conflict(id) do nothing;
create table if not exists public.historico_configuracao_penalidades (
  id uuid primary key default gen_random_uuid(),
  valor_anterior_centavos integer not null,
  valor_novo_centavos integer not null,
  responsavel uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.configuracao_penalidades enable row level security;
alter table public.historico_configuracao_penalidades enable row level security;
revoke all on public.configuracao_penalidades,public.historico_configuracao_penalidades from public,anon,authenticated;

create or replace function public.configurar_penalidade(p_centavos integer)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare anterior integer;
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then
    raise exception 'Somente organizadores ativos podem configurar penalidades.';
  end if;
  if p_centavos is null or p_centavos<0 or p_centavos>10000000 then raise exception 'Valor invalido.'; end if;
  select valor_padrao_centavos into anterior from public.configuracao_penalidades where id for update;
  if anterior is distinct from p_centavos then
    update public.configuracao_penalidades set valor_padrao_centavos=p_centavos where id;
    insert into public.historico_configuracao_penalidades(valor_anterior_centavos,valor_novo_centavos,responsavel) values(anterior,p_centavos,auth.uid());
  end if;
end; $$;
revoke all on function public.configurar_penalidade(integer) from public,anon;
grant execute on function public.configurar_penalidade(integer) to authenticated;

create or replace function public.gerar_penalidade_ausencia()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare valor integer;
begin
  perform 1 from public.profiles where id=new.jogador_id for update;
  if not new.presente then
    select valor_padrao_centavos into strict valor from public.configuracao_penalidades where id;
    insert into public.penalidades_ausencia(racha_origem_id,jogador_id,valor_centavos,criado_por)
      values(new.racha_id,new.jogador_id,valor,new.atualizado_por) on conflict(racha_origem_id,jogador_id) do nothing;
  end if;
  return new;
end; $$;
revoke all on function public.gerar_penalidade_ausencia() from public,anon,authenticated;

create or replace function public.ler_painel_penalidades()
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then
    raise exception 'Somente organizadores ativos podem consultar penalidades.';
  end if;
  return jsonb_build_object(
    'valor_padrao_centavos',(select valor_padrao_centavos from public.configuracao_penalidades where id),
    'penalidades',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'jogador_id',p.jogador_id,'nome',pr.name,'avatar_url',pr.avatar_url,
      'data_falta',r.data,'valor_centavos',p.valor_centavos,'status',p.status,
      'aceito_em',(select max(a.created_at) from public.aceites_penalidade a join public.aceites_penalidade_itens i on i.aceite_id=a.id where i.penalidade_id=p.id),
      'quitado_em',(select max(q.created_at) from public.quitacoes_penalidade q join public.quitacoes_penalidade_itens i on i.quitacao_id=q.id where i.penalidade_id=p.id and q.ativo)
      ) order by r.data desc,p.id) from public.penalidades_ausencia p join public.profiles pr on pr.id=p.jogador_id join public.rachas r on r.id=p.racha_origem_id),'[]'::jsonb),
    'historico_configuracao',coalesce((select jsonb_agg(jsonb_build_object('anterior',h.valor_anterior_centavos,'novo',h.valor_novo_centavos,'responsavel',pr.name,'data',h.created_at) order by h.created_at desc)
      from public.historico_configuracao_penalidades h join public.profiles pr on pr.id=h.responsavel),'[]'::jsonb));
end; $$;
revoke all on function public.ler_painel_penalidades() from public,anon;
grant execute on function public.ler_painel_penalidades() to authenticated;

create or replace function public.consultar_penalidades_inscricao(p_racha uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare ids jsonb; detalhes jsonb; soma bigint; nome text;
begin
  select name into nome from public.profiles where id=auth.uid() and active;
  if not found then raise exception 'Entre para participar.'; end if;
  if not exists(select 1 from public.rachas where id=p_racha and estado='aberto') then raise exception 'A lista esta fechada.'; end if;
  select coalesce(jsonb_agg(p.id order by p.id),'[]'::jsonb),coalesce(jsonb_agg(jsonb_build_object('id',p.id,'data',r.data) order by p.id),'[]'::jsonb),coalesce(sum(p.valor_centavos),0)
    into ids,detalhes,soma from public.penalidades_ausencia p join public.rachas r on r.id=p.racha_origem_id
    where p.jogador_id=auth.uid() and p.status in ('pendente','aceita');
  if jsonb_array_length(ids)>0 then
    insert into public.notifications(recipient_id,round_id,event_key,title,body,destination)
    select pr.id,p_racha,p_racha::text||':penalidade_tentativa:'||auth.uid()::text,'Tentativa de inscrição',nome||' consultou suas penalidades antes de entrar na lista.','racha'
      from public.profiles pr where pr.active and pr.role='organizador' on conflict(recipient_id,event_key) do nothing;
  end if;
  return jsonb_build_object('penalidades',ids,'detalhes',detalhes,'valor_racha_centavos',1500,'penalidade_centavos',soma,'total_centavos',1500+soma);
end; $$;
revoke all on function public.consultar_penalidades_inscricao(uuid) from public,anon;
grant execute on function public.consultar_penalidades_inscricao(uuid) to authenticated;

create or replace function public.notificar_aceite_penalidades()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.aceites_penalidade%rowtype; quantidade integer; nome text;
begin
  if new.jogador_id is null or new.status<>'confirmado' then return new; end if;
  select * into a from public.aceites_penalidade where racha_id=new.racha_id and jogador_id=new.jogador_id and valor_penalidades_centavos>0 order by created_at desc,id desc limit 1;
  if not found then return new; end if;
  select count(*) into quantidade from public.aceites_penalidade_itens where aceite_id=a.id;
  select name into nome from public.profiles where id=new.jogador_id;
  insert into public.notifications(recipient_id,round_id,event_key,title,body,destination)
  select pr.id,new.racha_id,new.racha_id::text||':penalidade_aceite:'||new.jogador_id::text,'Penalidade aceita',
    nome||' aceitou '||quantidade::text||' penalidade(s), totalizando R$ '||replace(to_char(a.valor_penalidades_centavos::numeric/100,'FM999999990.00'),'.',',')||' adicionais. Valor total: R$ '||replace(to_char((a.valor_racha_centavos+a.valor_penalidades_centavos)::numeric/100,'FM999999990.00'),'.',',')||'. Pagamento: '||upper(new.forma_pagamento)||'.','racha'
  from public.profiles pr where pr.active and pr.role='organizador' on conflict(recipient_id,event_key) do nothing;
  return new;
end; $$;
revoke all on function public.notificar_aceite_penalidades() from public,anon,authenticated;
drop trigger if exists notificar_aceite_penalidades on public.racha_participantes;
create trigger notificar_aceite_penalidades after insert or update of status on public.racha_participantes for each row execute function public.notificar_aceite_penalidades();
commit;
