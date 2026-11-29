-- Em desenvolvimento. Nao aplicar ate concluir a integracao e validacao.
-- Executar apos pagamentos.sql, presenca-rodada.sql, penalidades.sql e penalidades-datas.sql.
begin;
create table if not exists public.quitacoes_penalidade (
  id uuid primary key default gen_random_uuid(),
  participante_id uuid not null references public.racha_participantes(id),
  aceite_id uuid not null references public.aceites_penalidade(id),
  ativo boolean not null default true,
  responsavel uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create unique index if not exists quitacao_ativa_participante on public.quitacoes_penalidade(participante_id) where ativo;
create table if not exists public.quitacoes_penalidade_itens (
  quitacao_id uuid not null references public.quitacoes_penalidade(id),
  penalidade_id uuid not null references public.penalidades_ausencia(id),
  primary key(quitacao_id,penalidade_id)
);
create table if not exists public.historico_quitacoes_penalidade (
  id uuid primary key default gen_random_uuid(),
  quitacao_id uuid not null references public.quitacoes_penalidade(id),
  acao text not null check(acao in ('recebido','revertido')),
  responsavel uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.quitacoes_penalidade enable row level security;
alter table public.quitacoes_penalidade_itens enable row level security;
alter table public.historico_quitacoes_penalidade enable row level security;
revoke all on public.quitacoes_penalidade,public.quitacoes_penalidade_itens,public.historico_quitacoes_penalidade from public,anon,authenticated;

-- A reentrada jamais pode reutilizar um recebimento anterior como pagamento
-- de uma nova proposta. O organizador precisa reverter o registro primeiro.
create or replace function public.proteger_aceite_pagamento_recebido()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if exists(select 1 from public.racha_participantes where racha_id=new.racha_id
      and jogador_id=new.jogador_id and status_pagamento='recebido') then
    raise exception 'Pagamento recebido: reverta o registro antes de novo aceite.';
  end if;
  return new;
end; $$;
revoke all on function public.proteger_aceite_pagamento_recebido() from public,anon,authenticated;
drop trigger if exists proteger_aceite_pagamento_recebido on public.aceites_penalidade;
create trigger proteger_aceite_pagamento_recebido before insert on public.aceites_penalidade
  for each row execute function public.proteger_aceite_pagamento_recebido();

create or replace function public.reconciliar_pagamento_penalidades()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.aceites_penalidade%rowtype; q uuid; numero integer; esperado integer;
begin
  if new.jogador_id is null or (new.status_pagamento,new.valor_pagamento) is not distinct from (old.status_pagamento,old.valor_pagamento) then return new; end if;
  perform 1 from public.profiles where id=new.jogador_id for update;
  select * into a from public.aceites_penalidade where racha_id=new.racha_id and jogador_id=new.jogador_id and valor_penalidades_centavos>0 order by created_at desc,id desc limit 1;
  if not found then return new; end if;
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem atualizar pagamentos.'; end if;
  if new.valor_pagamento is not null and new.valor_pagamento is distinct from (a.valor_racha_centavos+a.valor_penalidades_centavos)::numeric/100 then
    raise exception 'Informe o valor total integral aceito.';
  end if;
  if old.status_pagamento='recebido' and new.status_pagamento='recebido' then
    raise exception 'Reverta o recebimento antes de alterar o valor.';
  end if;
  if new.status_pagamento='recebido' then
    if new.valor_pagamento is distinct from (a.valor_racha_centavos+a.valor_penalidades_centavos)::numeric/100 then raise exception 'Informe o valor total integral aceito.'; end if;
    select count(*) into esperado from public.aceites_penalidade_itens where aceite_id=a.id;
    select count(*) into numero from public.aceites_penalidade_itens i join public.penalidades_ausencia p on p.id=i.penalidade_id
      where i.aceite_id=a.id and p.jogador_id=new.jogador_id and p.status in ('pendente','aceita') and p.valor_centavos=i.valor_centavos;
    if esperado=0 or numero<>esperado then raise exception 'Penalidades ja quitadas ou alteradas; atualize a cobranca.'; end if;
    insert into public.quitacoes_penalidade(participante_id,aceite_id,responsavel) values(new.id,a.id,auth.uid()) returning id into q;
    insert into public.quitacoes_penalidade_itens(quitacao_id,penalidade_id) select q,penalidade_id from public.aceites_penalidade_itens where aceite_id=a.id;
    update public.penalidades_ausencia set status='quitada' where id in(select penalidade_id from public.quitacoes_penalidade_itens where quitacao_id=q);
    insert into public.historico_quitacoes_penalidade(quitacao_id,acao,responsavel) values(q,'recebido',auth.uid());
  elsif old.status_pagamento='recebido' and new.status_pagamento='pendente' then
    select id into q from public.quitacoes_penalidade where participante_id=new.id and ativo for update;
    if q is null then raise exception 'Quitacao vinculada nao encontrada.'; end if;
    update public.penalidades_ausencia set status='pendente' where id in(select penalidade_id from public.quitacoes_penalidade_itens where quitacao_id=q) and status='quitada';
    update public.quitacoes_penalidade set ativo=false where id=q;
    insert into public.historico_quitacoes_penalidade(quitacao_id,acao,responsavel) values(q,'revertido',auth.uid());
  end if;
  return new;
end; $$;
revoke all on function public.reconciliar_pagamento_penalidades() from public,anon,authenticated;
drop trigger if exists aa_reconciliar_pagamento_penalidades on public.racha_participantes;
create trigger aa_reconciliar_pagamento_penalidades before update of status_pagamento,valor_pagamento on public.racha_participantes
  for each row execute function public.reconciliar_pagamento_penalidades();

create or replace function public.ler_cobranca_penalidades(p_participante uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare participante public.racha_participantes%rowtype; a public.aceites_penalidade%rowtype;
begin
  select * into participante from public.racha_participantes where id=p_participante;
  if not found or not exists(select 1 from public.profiles where id=auth.uid() and active)
    or (participante.jogador_id is distinct from auth.uid() and not public.is_organizer(auth.uid())) then
    raise exception 'Cobranca nao encontrada ou acesso nao autorizado.';
  end if;
  select * into a from public.aceites_penalidade where racha_id=participante.racha_id and jogador_id=participante.jogador_id
    and valor_penalidades_centavos>0 order by created_at desc,id desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('valor_racha_centavos',a.valor_racha_centavos,'penalidade_centavos',a.valor_penalidades_centavos,
    'total_centavos',a.valor_racha_centavos+a.valor_penalidades_centavos);
end; $$;
revoke all on function public.ler_cobranca_penalidades(uuid) from public,anon;
grant execute on function public.ler_cobranca_penalidades(uuid) to authenticated;

create or replace function public.ler_cobrancas_penalidades_rodada(p_racha uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then
    raise exception 'Somente organizadores ativos podem consultar cobrancas.';
  end if;
  return coalesce((select jsonb_object_agg(rp.id::text,jsonb_build_object(
    'valor_racha_centavos',a.valor_racha_centavos,'penalidade_centavos',a.valor_penalidades_centavos,
    'total_centavos',a.valor_racha_centavos+a.valor_penalidades_centavos,
    'conflito',case when rp.status_pagamento='recebido' then not exists(
      select 1 from public.quitacoes_penalidade q where q.participante_id=rp.id and q.ativo and q.aceite_id=a.id)
      else exists(select 1 from public.aceites_penalidade_itens i join public.penalidades_ausencia p on p.id=i.penalidade_id
        where i.aceite_id=a.id and (p.status not in ('pendente','aceita') or p.valor_centavos<>i.valor_centavos)) end))
    from public.racha_participantes rp
    join lateral (select * from public.aceites_penalidade where racha_id=rp.racha_id and jogador_id=rp.jogador_id
      and valor_penalidades_centavos>0 order by created_at desc,id desc limit 1) a on true
    where rp.racha_id=p_racha),'{}'::jsonb);
end; $$;
revoke all on function public.ler_cobrancas_penalidades_rodada(uuid) from public,anon;
grant execute on function public.ler_cobrancas_penalidades_rodada(uuid) to authenticated;
commit;
