begin;

create table public.materiais (
  id uuid primary key default gen_random_uuid(),
  requisicao uuid not null unique,
  nome text not null check(length(btrim(nome)) between 1 and 100),
  categoria text not null check(categoria in ('bolas','coletes','apitos','cronometros','bombas','bolsas','outros')),
  estado text not null check(estado in ('bom','manutencao','danificado','indisponivel')),
  quantidade integer not null default 0 check(quantidade between 0 and 99999),
  minimo integer not null check(minimo between 0 and 99999),
  responsavel text not null check(length(btrim(responsavel)) between 1 and 100),
  criado_por uuid not null references public.profiles(id),
  criado_em timestamptz not null default now()
);
create table public.materiais_movimentos (
  id uuid primary key default gen_random_uuid(),
  requisicao uuid not null unique,
  material_id uuid not null references public.materiais(id),
  tipo text not null check(tipo in ('inventario','entrada','saida','compra','perda','reposicao','conservacao')),
  quantidade integer not null check(quantidade between 0 and 99999),
  estado text not null check(estado in ('bom','manutencao','danificado','indisponivel')),
  responsavel text not null check(length(btrim(responsavel)) between 1 and 100),
  descricao text not null check(length(btrim(descricao)) between 1 and 200),
  registrado_por uuid not null references public.profiles(id),
  data date not null default ((now() at time zone 'America/Fortaleza')::date),
  caixa_id uuid unique references public.caixa_lancamentos(id),
  compra_centavos bigint,
  criado_em timestamptz not null default now()
);
create index materiais_movimentos_data_idx on public.materiais_movimentos(data, criado_em);
alter table public.materiais enable row level security;
alter table public.materiais_movimentos enable row level security;
revoke all on public.materiais,public.materiais_movimentos from public,anon,authenticated;

create function public.cadastrar_material(p_requisicao uuid,p_nome text,p_categoria text,p_estado text,
  p_quantidade integer,p_minimo integer,p_responsavel text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare ator uuid := public.exigir_organizador_ativo(); item uuid;
begin
  insert into public.materiais(requisicao,nome,categoria,estado,quantidade,minimo,responsavel,criado_por)
    values(p_requisicao,btrim(p_nome),p_categoria,p_estado,p_quantidade,p_minimo,btrim(p_responsavel),ator)
    on conflict (requisicao) do nothing returning id into item;
  if item is not null then
    insert into public.materiais_movimentos(requisicao,material_id,tipo,quantidade,estado,responsavel,descricao,registrado_por)
      values(p_requisicao,item,'inventario',p_quantidade,p_estado,btrim(p_responsavel),'Inventário inicial',ator);
  else
    select m.id into item from public.materiais m join public.materiais_movimentos h
      on h.material_id=m.id and h.requisicao=m.requisicao
      where m.requisicao=p_requisicao and m.criado_por=ator and m.nome=btrim(p_nome) and m.categoria=p_categoria
        and m.minimo=p_minimo and h.estado=p_estado and h.quantidade=p_quantidade and h.responsavel=btrim(p_responsavel);
    if item is null then raise exception 'O identificador já pertence a outro cadastro.'; end if;
  end if;
  return item;
end;
$$;

create function public.movimentar_material(p_requisicao uuid,p_material uuid,p_tipo text,p_quantidade integer,p_estado text,
  p_responsavel text,p_descricao text,p_despesa uuid,p_centavos bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare ator uuid := public.exigir_organizador_ativo(); item public.materiais%rowtype;
  anterior public.materiais_movimentos%rowtype; movimento uuid; caixa uuid; delta integer;
begin
  if p_requisicao is null or p_tipo is null or p_tipo not in ('entrada','saida','compra','perda','reposicao','conservacao')
    or p_quantidade is null or p_quantidade not between 0 and 99999
    or (p_tipo='conservacao') <> (p_quantidade=0)
    or (p_tipo <> 'compra' and (p_despesa is not null or p_centavos is not null))
    or (p_despesa is not null and p_centavos is not null) then
    raise exception 'Revise os dados da movimentação.';
  end if;
  select * into item from public.materiais where id=p_material for update;
  if item.id is null then raise exception 'Material não encontrado.'; end if;
  select * into anterior from public.materiais_movimentos where requisicao=p_requisicao;
  if anterior.id is not null then
    if (anterior.material_id,anterior.tipo,anterior.quantidade,anterior.estado,anterior.responsavel,anterior.descricao,anterior.registrado_por,
      anterior.compra_centavos,case when anterior.compra_centavos is null then anterior.caixa_id end)
      is distinct from (p_material,p_tipo,p_quantidade,p_estado,btrim(p_responsavel),btrim(p_descricao),ator,p_centavos,p_despesa) then
      raise exception 'O identificador já pertence a outra movimentação.';
    end if;
    return anterior.id;
  end if;
  delta := case when p_tipo in ('saida','perda') then -p_quantidade else p_quantidade end;
  if item.quantidade+delta not between 0 and 99999 then raise exception 'Movimentação excede o estoque disponível.'; end if;
  if p_despesa is not null then
    select id into caixa from public.caixa_lancamentos l
      where l.id=p_despesa and l.tipo='despesa' and l.categoria in ('bolas','coletes','equipamentos')
        and l.reverte is null
      for update;
    if caixa is null or exists(select 1 from public.caixa_lancamentos r where r.reverte=caixa)
      or exists(select 1 from public.materiais_movimentos m where m.caixa_id=caixa) then
      raise exception 'Despesa indisponível para vínculo.';
    end if;
  elsif p_centavos is not null then
    caixa := public.registrar_caixa(p_requisicao,'despesa',
      case when item.categoria in ('bolas','coletes') then item.categoria else 'equipamentos' end,
      p_centavos,(now() at time zone 'America/Fortaleza')::date,p_descricao,null);
  end if;
  insert into public.materiais_movimentos(requisicao,material_id,tipo,quantidade,estado,responsavel,descricao,registrado_por,caixa_id,compra_centavos)
    values(p_requisicao,p_material,p_tipo,p_quantidade,p_estado,btrim(p_responsavel),btrim(p_descricao),ator,caixa,p_centavos)
    returning id into movimento;
  update public.materiais set quantidade=quantidade+delta,estado=p_estado,responsavel=btrim(p_responsavel) where id=item.id;
  return movimento;
end;
$$;

create function public.ler_materiais(p_pagina integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exigir_organizador_ativo();
  if p_pagina is null or p_pagina not between 0 and 10000 then raise exception 'Página inválida.'; end if;
  return jsonb_build_object(
    'itens',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'nome',m.nome,'categoria',m.categoria,
      'estado',m.estado,'quantidade',m.quantidade,'minimo',m.minimo,'responsavel',m.responsavel) order by m.nome,m.id)
      from public.materiais m),'[]'::jsonb),
    'historico',coalesce((select jsonb_agg(to_jsonb(h) order by h.criado_em desc,h.id) from (
      select m.id,m.tipo,m.quantidade,m.estado,m.responsavel,m.descricao,m.data,m.criado_em,m.caixa_id,i.nome,p.name registrado_por
      from public.materiais_movimentos m join public.materiais i on i.id=m.material_id
      join public.profiles p on p.id=m.registrado_por order by m.criado_em desc,m.id limit 21 offset p_pagina*20
    ) h),'[]'::jsonb),
    'despesas',coalesce((select jsonb_agg(to_jsonb(l)) from (
      select c.id,c.data,c.descricao,c.valor_centavos from public.caixa_lancamentos c
      where c.tipo='despesa' and c.categoria in ('bolas','coletes','equipamentos') and c.reverte is null
        and not exists(select 1 from public.caixa_lancamentos r where r.reverte=c.id)
        and not exists(select 1 from public.materiais_movimentos m where m.caixa_id=c.id)
      order by c.data desc,c.criado_em desc limit 100
    ) l),'[]'::jsonb),
    'caixa_ativo',exists(select 1 from public.caixa_config c where c.inicio <= (now() at time zone 'America/Fortaleza')::date));
end;
$$;

revoke all on function public.cadastrar_material(uuid,text,text,text,integer,integer,text),
  public.movimentar_material(uuid,uuid,text,integer,text,text,text,uuid,bigint),public.ler_materiais(integer) from public,anon;
grant execute on function public.cadastrar_material(uuid,text,text,text,integer,integer,text),
  public.movimentar_material(uuid,uuid,text,integer,text,text,text,uuid,bigint),public.ler_materiais(integer) to authenticated;
commit;
