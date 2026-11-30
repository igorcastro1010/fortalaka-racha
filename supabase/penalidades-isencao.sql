-- Em desenvolvimento: nao aplicar antes da integracao e verificacao completas.
-- Depende de penalidades-administracao.sql.
begin;
alter table public.historico_configuracao_penalidades add column if not exists motivo text;
create or replace function public.configurar_penalidade_com_motivo(p_centavos integer,p_motivo text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare anterior integer;
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem configurar penalidades.'; end if;
  if p_motivo is null or length(btrim(p_motivo)) not between 3 and 500 then raise exception 'Informe uma justificativa de 3 a 500 caracteres.'; end if;
  if p_centavos is null or p_centavos<0 or p_centavos>10000000 then raise exception 'Valor invalido.'; end if;
  select valor_padrao_centavos into anterior from public.configuracao_penalidades where id for update;
  if anterior is distinct from p_centavos then
    update public.configuracao_penalidades set valor_padrao_centavos=p_centavos where id;
    insert into public.historico_configuracao_penalidades(valor_anterior_centavos,valor_novo_centavos,responsavel,motivo) values(anterior,p_centavos,auth.uid(),btrim(p_motivo));
  end if;
end; $$;
revoke all on function public.configurar_penalidade_com_motivo(integer,text) from public,anon;
grant execute on function public.configurar_penalidade_com_motivo(integer,text) to authenticated;
-- A antiga RPC permitiria alterar o padrao sem justificativa.
revoke execute on function public.configurar_penalidade(integer) from authenticated;
create table if not exists public.historico_isencoes_penalidade (
  id uuid primary key default gen_random_uuid(),
  penalidade_id uuid not null references public.penalidades_ausencia(id),
  responsavel uuid not null references public.profiles(id),
  motivo text not null check(length(btrim(motivo)) between 3 and 500),
  valor_centavos integer not null,
  created_at timestamptz not null default now(),
  unique(penalidade_id)
);
alter table public.historico_isencoes_penalidade enable row level security;
revoke all on public.historico_isencoes_penalidade from public,anon,authenticated;

create or replace function public.isentar_penalidade(p_id uuid,p_motivo text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare item public.penalidades_ausencia%rowtype; jogador uuid;
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem isentar.'; end if;
  if p_motivo is null or length(btrim(p_motivo)) not between 3 and 500 then raise exception 'Informe uma justificativa de 3 a 500 caracteres.'; end if;
  select jogador_id into jogador from public.penalidades_ausencia where id=p_id;
  if not found then raise exception 'Penalidade nao encontrada.'; end if;
  perform 1 from public.profiles where id=jogador for update;
  select * into item from public.penalidades_ausencia where id=p_id for update;
  if item.status not in ('pendente','aceita') then raise exception 'Penalidade nao esta pendente.'; end if;
  insert into public.historico_isencoes_penalidade(penalidade_id,responsavel,motivo,valor_centavos) values(item.id,auth.uid(),btrim(p_motivo),item.valor_centavos);
  update public.penalidades_ausencia set status='isenta' where id=item.id;
  update public.rachas set updated_at=now() where id in(select a.racha_id from public.aceites_penalidade a join public.aceites_penalidade_itens i on i.aceite_id=a.id where i.penalidade_id=item.id) and estado='aberto';
end; $$;
revoke all on function public.isentar_penalidade(uuid,text) from public,anon;
grant execute on function public.isentar_penalidade(uuid,text) to authenticated;

create or replace function public.ler_historico_penalidade(p_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem consultar historico.'; end if;
  if not exists(select 1 from public.penalidades_ausencia where id=p_id) then raise exception 'Penalidade nao encontrada.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('acao',x.acao,'responsavel',x.responsavel,'motivo',x.motivo,'valor_centavos',x.valor,'data',x.data) order by x.data desc)
    from (
      select 'falta'::text acao,pr.name responsavel,null::text motivo,p.valor_centavos valor,p.created_at data from public.penalidades_ausencia p join public.profiles pr on pr.id=p.criado_por where p.id=p_id
      union all select 'isenta',pr.name,h.motivo,h.valor_centavos,h.created_at from public.historico_isencoes_penalidade h join public.profiles pr on pr.id=h.responsavel where h.penalidade_id=p_id
      union all select 'aceite',pr.name,null::text,i.valor_centavos,a.created_at from public.aceites_penalidade_itens i join public.aceites_penalidade a on a.id=i.aceite_id join public.profiles pr on pr.id=a.jogador_id where i.penalidade_id=p_id
      union all select h.acao,pr.name,null::text,p.valor_centavos,h.created_at from public.historico_quitacoes_penalidade h join public.quitacoes_penalidade_itens i on i.quitacao_id=h.quitacao_id join public.penalidades_ausencia p on p.id=i.penalidade_id join public.profiles pr on pr.id=h.responsavel where i.penalidade_id=p_id
    ) x),'[]'::jsonb);
end; $$;
revoke all on function public.ler_historico_penalidade(uuid) from public,anon;
grant execute on function public.ler_historico_penalidade(uuid) to authenticated;

create or replace function public.ler_pendencias_presenca(p_racha uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Somente organizadores ativos podem consultar penalidades.'; end if;
  return coalesce((select jsonb_object_agg(jogador_id::text,total) from (
    select rp.jogador_id,sum(p.valor_centavos) total from public.racha_participantes rp
    join public.penalidades_ausencia p on p.jogador_id=rp.jogador_id and p.status in ('pendente','aceita')
    where rp.racha_id=p_racha group by rp.jogador_id) x),'{}'::jsonb);
end; $$;
revoke all on function public.ler_pendencias_presenca(uuid) from public,anon;
grant execute on function public.ler_pendencias_presenca(uuid) to authenticated;

create or replace function public.precisa_reaceitar_penalidades(p_racha uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare a uuid; atual jsonb; aceita jsonb;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Entre para participar.'; end if;
  if not exists(select 1 from public.racha_participantes where racha_id=p_racha and jogador_id=auth.uid() and status='confirmado' and status_pagamento='pendente') then return false; end if;
  select id into a from public.aceites_penalidade where racha_id=p_racha and jogador_id=auth.uid() order by created_at desc,id desc limit 1;
  if a is null then return false; end if;
  select coalesce(jsonb_agg(id order by id),'[]'::jsonb) into atual from public.penalidades_ausencia where jogador_id=auth.uid() and status in ('pendente','aceita');
  select coalesce(jsonb_agg(penalidade_id order by penalidade_id),'[]'::jsonb) into aceita from public.aceites_penalidade_itens where aceite_id=a;
  return atual is distinct from aceita or exists(select 1 from public.aceites_penalidade_itens i join public.penalidades_ausencia p on p.id=i.penalidade_id where i.aceite_id=a and i.valor_centavos<>p.valor_centavos);
end; $$;
revoke all on function public.precisa_reaceitar_penalidades(uuid) from public,anon;
grant execute on function public.precisa_reaceitar_penalidades(uuid) to authenticated;

create or replace function public.bloquear_inscricao_penalidade_pendente()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare atual jsonb; aceita jsonb; ultimo uuid;
begin
  if new.jogador_id is not null and new.status='confirmado' and (tg_op='INSERT' or old.status is distinct from 'confirmado') then
    perform 1 from public.profiles where id=new.jogador_id for update;
    select coalesce(jsonb_agg(id order by id),'[]'::jsonb) into atual from public.penalidades_ausencia where jogador_id=new.jogador_id and status in ('pendente','aceita');
    select a.id into ultimo from public.aceites_penalidade a where a.racha_id=new.racha_id and a.jogador_id=new.jogador_id order by a.created_at desc,a.id desc limit 1;
    select coalesce(jsonb_agg(i.penalidade_id order by i.penalidade_id),'[]'::jsonb) into aceita from public.aceites_penalidade_itens i where i.aceite_id=ultimo;
    if atual <> '[]'::jsonb and (atual is distinct from aceita or exists(select 1 from public.aceites_penalidade_itens i join public.penalidades_ausencia p on p.id=i.penalidade_id where i.aceite_id=ultimo and i.valor_centavos<>p.valor_centavos)) then raise exception 'Aceite da penalidade pendente necessario.'; end if;
  end if;
  return new;
end; $$;
revoke all on function public.bloquear_inscricao_penalidade_pendente() from public,anon,authenticated;
create or replace function public.reconciliar_pagamento_penalidades()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.aceites_penalidade%rowtype; q uuid; numero integer; esperado integer;
begin
  if new.jogador_id is null or (new.status_pagamento,new.valor_pagamento) is not distinct from (old.status_pagamento,old.valor_pagamento) then return new; end if;
  perform 1 from public.profiles where id=new.jogador_id for update;
  select * into a from public.aceites_penalidade where racha_id=new.racha_id and jogador_id=new.jogador_id order by created_at desc,id desc limit 1;
  if not found then return new; end if;
  if a.valor_penalidades_centavos=0 then
    if new.status_pagamento='recebido' and exists(select 1 from public.penalidades_ausencia where jogador_id=new.jogador_id and status in ('pendente','aceita')) then
      raise exception 'Penalidades alteradas: novo aceite necessario.';
    end if;
    if new.valor_pagamento is not null and new.valor_pagamento is distinct from a.valor_racha_centavos::numeric/100 then
      raise exception 'Informe o valor total integral aceito.';
    end if;
    return new;
  end if;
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

create or replace function public.ler_cobrancas_penalidades_rodada(p_racha uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.is_organizer(auth.uid()) or not exists(select 1 from public.profiles where id=auth.uid() and active) then
    raise exception 'Somente organizadores ativos podem consultar cobrancas.';
  end if;
  return coalesce((select jsonb_object_agg(rp.id::text,jsonb_build_object(
    'valor_racha_centavos',a.valor_racha_centavos,'penalidade_centavos',a.valor_penalidades_centavos,
    'total_centavos',a.valor_racha_centavos+a.valor_penalidades_centavos,
    'conflito',case when a.valor_penalidades_centavos=0 then exists(
      select 1 from public.penalidades_ausencia p where p.jogador_id=rp.jogador_id and p.status in ('pendente','aceita'))
      when rp.status_pagamento='recebido' then not exists(
      select 1 from public.quitacoes_penalidade q where q.participante_id=rp.id and q.ativo and q.aceite_id=a.id)
      else exists(select 1 from public.aceites_penalidade_itens i join public.penalidades_ausencia p on p.id=i.penalidade_id
        where i.aceite_id=a.id and (p.status not in ('pendente','aceita') or p.valor_centavos<>i.valor_centavos)) end))
    from public.racha_participantes rp
    join lateral (select * from public.aceites_penalidade where racha_id=rp.racha_id and jogador_id=rp.jogador_id
      order by created_at desc,id desc limit 1) a on true
    where rp.racha_id=p_racha),'{}'::jsonb);
end; $$;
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
    'historico_configuracao',coalesce((select jsonb_agg(jsonb_build_object('anterior',h.valor_anterior_centavos,'novo',h.valor_novo_centavos,'responsavel',pr.name,'motivo',h.motivo,'data',h.created_at) order by h.created_at desc)
      from public.historico_configuracao_penalidades h join public.profiles pr on pr.id=h.responsavel),'[]'::jsonb));
end; $$;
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
  if jsonb_array_length(ids)>0 and not exists(select 1 from public.racha_participantes where racha_id=p_racha and jogador_id=auth.uid() and status='confirmado') then
    insert into public.notifications(recipient_id,round_id,event_key,title,body,destination)
    select pr.id,p_racha,p_racha::text||':penalidade_tentativa:'||auth.uid()::text,'Tentativa de inscrição',nome||' consultou suas penalidades antes de entrar na lista.','racha'
      from public.profiles pr where pr.active and pr.role='organizador' on conflict(recipient_id,event_key) do nothing;
  end if;
  return jsonb_build_object('penalidades',ids,'detalhes',detalhes,'valor_racha_centavos',1500,'penalidade_centavos',soma,'total_centavos',1500+soma);
end; $$;
commit;
