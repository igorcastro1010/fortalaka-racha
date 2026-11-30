-- Incremental: nao altera as definicoes das migrations anteriores.
begin;
alter function public.set_updated_at() set search_path = pg_catalog, pg_temp;
-- As cinco funcoes de trigger nao sao RPCs. Triggers existentes continuam ativos.
revoke execute on function public.handle_new_user(), public.validar_avaliacao(),
  public.validar_evento_partida(), public.validar_jogador_partida(), public.validar_partida()
  from public, anon;
-- As policies revisadas utilizam estes helpers apenas para authenticated.
revoke execute on function public.is_organizer(uuid), public.profile_role(uuid) from public, anon;
grant execute on function public.is_organizer(uuid), public.profile_role(uuid) to authenticated;
commit;
