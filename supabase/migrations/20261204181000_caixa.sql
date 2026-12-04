begin;

create table public.caixa_config (
  unico boolean primary key default true check (unico),
  inicio date not null,
  saldo_inicial_centavos bigint not null check (saldo_inicial_centavos between -9999999999 and 9999999999),
  responsavel uuid not null references public.profiles(id),
  criado_em timestamptz not null default now()
);
create table public.caixa_lancamentos (
  id uuid primary key default gen_random_uuid(),
  requisicao uuid unique,
  tipo text not null check (tipo in ('receita','despesa')),
  categoria text not null check (categoria in ('participacao','penalidade','extraordinaria','quadra','bolas','coletes','equipamentos','manutencao','outras')),
  valor_centavos bigint not null check (valor_centavos between 1 and 9999999999),
  data date not null,
  descricao text not null check (length(btrim(descricao)) between 1 and 200),
  forma text check (forma in ('pix','dinheiro','outro')),
  responsavel uuid references public.profiles(id),
  participante_id uuid references public.racha_participantes(id),
  reverte uuid unique references public.caixa_lancamentos(id),
  criado_em timestamptz not null default now(),
  check ((tipo = 'receita') = (categoria in ('participacao','penalidade','extraordinaria'))),
  check ((participante_id is not null) = (categoria in ('participacao','penalidade')))
);
create index caixa_lancamentos_data_idx on public.caixa_lancamentos(data);
create index caixa_lancamentos_participante_idx on public.caixa_lancamentos(participante_id) where participante_id is not null;
alter table public.caixa_config enable row level security;
alter table public.caixa_lancamentos enable row level security;
revoke all on public.caixa_config, public.caixa_lancamentos from public, anon, authenticated;

create function public.exigir_organizador_ativo() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if not public.is_organizer(auth.uid()) or not exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.active
  ) then
    raise exception 'Acesso exclusivo para organizadores ativos.' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;
revoke all on function public.exigir_organizador_ativo() from public, anon, authenticated;

create function public.configurar_caixa(p_inicio date, p_saldo_centavos bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare ator uuid := public.exigir_organizador_ativo();
begin
  if p_inicio is null or p_inicio < (now() at time zone 'America/Fortaleza')::date or p_saldo_centavos is null then
    raise exception 'Informe uma data de início atual ou futura e o saldo inicial.';
  end if;
  insert into public.caixa_config(inicio,saldo_inicial_centavos,responsavel)
  values(p_inicio,p_saldo_centavos,ator) on conflict (unico) do nothing;
  if not found and not exists (select 1 from public.caixa_config
    where inicio = p_inicio and saldo_inicial_centavos = p_saldo_centavos and responsavel = ator) then
    raise exception 'O caixa já tem uma abertura registrada. Registre ajustes em lançamentos separados.';
  end if;
end;
$$;

create function public.registrar_caixa(p_requisicao uuid,p_tipo text,p_categoria text,
  p_centavos bigint,p_data date,p_descricao text,p_forma text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare ator uuid := public.exigir_organizador_ativo(); item public.caixa_lancamentos%rowtype;
begin
  if p_requisicao is null or p_tipo is null or p_categoria is null
    or not (p_tipo = 'receita' and p_categoria = 'extraordinaria'
      or p_tipo = 'despesa' and p_categoria in ('quadra','bolas','coletes','equipamentos','manutencao','outras')) then
    raise exception 'Tipo ou categoria inválida.';
  end if;
  if p_data is null or p_data > (now() at time zone 'America/Fortaleza')::date
    or not exists(select 1 from public.caixa_config where inicio <= p_data) then
    raise exception 'A data do lançamento deve estar no período de controle do caixa.';
  end if;
  insert into public.caixa_lancamentos(requisicao,tipo,categoria,valor_centavos,data,descricao,forma,responsavel)
    values(p_requisicao,p_tipo,p_categoria,p_centavos,p_data,btrim(p_descricao),p_forma,ator)
    on conflict (requisicao) do nothing returning * into item;
  if item.id is null then
    select * into item from public.caixa_lancamentos where requisicao = p_requisicao;
    if (item.responsavel,item.tipo,item.categoria,item.valor_centavos,item.data,item.descricao,item.forma,item.reverte)
      is distinct from (ator,p_tipo,p_categoria,p_centavos,p_data,btrim(p_descricao),p_forma,null::uuid) then
      raise exception 'O identificador já pertence a outro lançamento.';
    end if;
  end if;
  return item.id;
end;
$$;

create function public.reverter_caixa(p_lancamento uuid,p_motivo text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare ator uuid := public.exigir_organizador_ativo(); item public.caixa_lancamentos%rowtype; reversao uuid;
begin
  select * into item from public.caixa_lancamentos where id = p_lancamento for update;
  if item.id is null or item.reverte is not null or item.participante_id is not null then
    raise exception 'Lançamento manual inexistente ou não reversível pelo Caixa.';
  end if;
  select id into reversao from public.caixa_lancamentos where reverte = item.id;
  if reversao is not null then return reversao; end if;
  insert into public.caixa_lancamentos(tipo,categoria,valor_centavos,data,descricao,forma,responsavel,reverte)
    values(item.tipo,item.categoria,item.valor_centavos,(now() at time zone 'America/Fortaleza')::date,btrim(p_motivo),item.forma,ator,item.id)
    returning id into reversao;
  return reversao;
end;
$$;

-- A liquidação de penalidades preexistente roda antes deste gatilho.
create function public.acompanhar_recebimento_caixa() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dia date := (now() at time zone 'America/Fortaleza')::date;
  total bigint; multa bigint; ator uuid := auth.uid();
begin
  if (old.status_pagamento,old.valor_pagamento) is not distinct from (new.status_pagamento,new.valor_pagamento)
    or not exists (select 1 from public.caixa_config where inicio <= dia) then return new; end if;
  if old.status_pagamento = 'recebido' and new.status_pagamento = 'recebido' and old.valor_pagamento > 0
    and not exists (select 1 from public.caixa_lancamentos l where l.participante_id = new.id and l.reverte is null
      and not exists(select 1 from public.caixa_lancamentos r where r.reverte = l.id)) then
    -- Uma correção cadastral em recebimento anterior à abertura não é uma entrada de caixa.
    return new;
  end if;
  if old.status_pagamento = 'recebido' then
    insert into public.caixa_lancamentos(tipo,categoria,valor_centavos,data,descricao,forma,responsavel,participante_id,reverte)
      select l.tipo,l.categoria,l.valor_centavos,dia,'Reversão do recebimento da rodada',l.forma,ator,new.id,l.id
      from public.caixa_lancamentos l where l.participante_id = new.id and l.reverte is null
        and not exists(select 1 from public.caixa_lancamentos r where r.reverte = l.id)
      on conflict (reverte) do nothing;
  end if;
  if new.status_pagamento = 'recebido' and new.valor_pagamento > 0 then
    total := (new.valor_pagamento * 100)::bigint;
    select coalesce(sum(a.valor_penalidades_centavos),0) into multa
    from public.quitacoes_penalidade q join public.aceites_penalidade a on a.id = q.aceite_id
    where q.participante_id = new.id and q.ativo;
    insert into public.caixa_lancamentos(tipo,categoria,valor_centavos,data,descricao,forma,responsavel,participante_id)
    select 'receita', v.categoria, v.valor, dia, v.descricao, new.forma_pagamento, ator, new.id
    from (values ('participacao',total-multa,'Participação na rodada'),('penalidade',multa,'Penalidades quitadas')) v(categoria,valor,descricao)
    where v.valor > 0;
  end if;
  return new;
end;
$$;
revoke all on function public.acompanhar_recebimento_caixa() from public, anon, authenticated;
create trigger acompanhar_recebimento_caixa after update of status_pagamento, valor_pagamento
on public.racha_participantes for each row execute function public.acompanhar_recebimento_caixa();

create function public.ler_caixa(p_inicio date,p_fim date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare abertura public.caixa_config%rowtype; result jsonb; pendente bigint;
begin
  perform public.exigir_organizador_ativo();
  if p_inicio is null or p_fim is null or p_fim <= p_inicio or p_fim-p_inicio > 366 then
    raise exception 'Período inválido.';
  end if;
  select * into abertura from public.caixa_config;
  if abertura.inicio is null then return jsonb_build_object('configurado',false); end if;
  select coalesce((select sum(coalesce(a.valor_racha_centavos,(rp.valor_pagamento*100)::bigint,1500))
    from public.racha_participantes rp join public.rachas r on r.id=rp.racha_id
    left join lateral (select ac.valor_racha_centavos from public.aceites_penalidade ac
      where ac.racha_id=rp.racha_id and ac.jogador_id=rp.jogador_id order by ac.created_at desc,ac.id desc limit 1) a on true
    where r.data >= greatest(abertura.inicio,p_inicio) and r.data < p_fim and rp.status='confirmado'
      and rp.tipo <> 'suplente' and rp.status_pagamento='pendente'),0)
    + coalesce((select sum(p.valor_centavos) from public.penalidades_ausencia p
      where p.status in ('pendente','aceita') and (p.created_at at time zone 'America/Fortaleza')::date >= greatest(abertura.inicio,p_inicio)
      and (p.created_at at time zone 'America/Fortaleza')::date < p_fim),0)
  into pendente;
  with valores as (
    select l.*, case when l.reverte is null then l.valor_centavos else -l.valor_centavos end as liquido
    from public.caixa_lancamentos l
  ), periodo as (select * from valores where data >= p_inicio and data < p_fim),
  totais as (
    select coalesce(sum(liquido) filter (where tipo='receita'),0) receitas,
      coalesce(sum(liquido) filter (where tipo='despesa'),0) despesas,
      coalesce(sum(liquido) filter (where categoria='participacao'),0) participacoes,
      coalesce(sum(liquido) filter (where categoria='penalidade'),0) penalidades
    from periodo
  ), saldos as (
    select case when abertura.inicio < p_fim then abertura.saldo_inicial_centavos else 0 end
      + coalesce(sum(case when tipo='receita' then liquido else -liquido end) filter(where data < p_inicio),0) inicial,
      case when abertura.inicio <= (now() at time zone 'America/Fortaleza')::date then abertura.saldo_inicial_centavos else 0 end
      + coalesce(sum(case when tipo='receita' then liquido else -liquido end),0) disponivel
    from valores
  )
  select jsonb_build_object('configurado',true,'inicio',abertura.inicio,'saldo_inicial',s.inicial,
    'saldo_final',s.inicial+t.receitas-t.despesas,'saldo_disponivel',s.disponivel,'receitas',t.receitas,'despesas',t.despesas,
    'participacoes',t.participacoes,'penalidades',t.penalidades,'pendente',pendente,
    'lancamentos',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'data',l.data,'tipo',l.tipo,
      'categoria',l.categoria,'valor_centavos',l.liquido,'descricao',l.descricao,'forma',l.forma,
      'responsavel',p.name,'reverte',l.reverte,'estornado',exists(select 1 from valores r where r.reverte=l.id),
      'automatico',l.participante_id is not null) order by l.data desc,l.criado_em desc,l.id)
      from periodo l left join public.profiles p on p.id=l.responsavel),'[]'::jsonb))
  into result from totais t cross join saldos s;
  return result;
end;
$$;

revoke all on function public.configurar_caixa(date,bigint), public.registrar_caixa(uuid,text,text,bigint,date,text,text),
  public.reverter_caixa(uuid,text), public.ler_caixa(date,date) from public, anon;
grant execute on function public.configurar_caixa(date,bigint), public.registrar_caixa(uuid,text,text,bigint,date,text,text),
  public.reverter_caixa(uuid,text), public.ler_caixa(date,date) to authenticated;
commit;
