-- Entrada da loja concluída pela equipe (23/12/2026): mentorado atual não entra no Hub "como se estivesse entrando agora".
-- A equipe conclui (ou reabre) a entrada de uma loja: só muda o que a LOJA vê (sem "Comece aqui" na frente, sem passo
-- pendente travando área). O vídeo e a marca continuam com o estado real (video_visto_em e o kit não mudam).
set lock_timeout = '8s';
alter table public.portal_entrada add column if not exists concluida_em timestamptz;
alter table public.portal_entrada add column if not exists concluida_por text;
alter table public.portal_entrada add column if not exists historico jsonb not null default '[]'::jsonb;

create or replace function public.entrada_concluir(p_portal uuid, p_concluir boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_nome text; h jsonb;
begin
  if not public.is_equipe() then raise exception 'Só a equipe conclui ou reabre a entrada de uma loja.'; end if;
  select nome into v_nome from perfis where id = auth.uid();
  h := jsonb_build_object('em', now(), 'por', coalesce(v_nome, 'Equipe'), 'por_id', auth.uid(), 'acao', case when p_concluir then 'concluiu' else 'reabriu' end);
  insert into portal_entrada (portal_id, concluida_em, concluida_por, historico, updated_at)
    values (p_portal, case when p_concluir then now() end, case when p_concluir then coalesce(v_nome, 'Equipe') end, jsonb_build_array(h), now())
  on conflict (portal_id) do update set
    concluida_em = case when p_concluir then now() end,
    concluida_por = case when p_concluir then coalesce(v_nome, 'Equipe') end,
    historico = coalesce(portal_entrada.historico, '[]'::jsonb) || jsonb_build_array(h),
    updated_at = now();
  return h;
end $$;
revoke all on function public.entrada_concluir(uuid, boolean) from public, anon;
grant execute on function public.entrada_concluir(uuid, boolean) to authenticated;
