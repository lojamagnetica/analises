-- Plano Mensal no mapa de estados por área (Bloco 9): liberar o plano do mês marca a área "plano_mensal" como liberada.
-- Só grava o estado em loja que já usa o mapa de estados (uma linha nova numa loja sem estados mudaria o modo dela).
set lock_timeout = '8s';

create or replace function public.plano_mensal_liberar(p_portal uuid, p_mes text, p_quem text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_equipe() then raise exception 'Só a equipe libera o plano do mês.'; end if;
  if exists (select 1 from jsonb_array_elements(public.plano_mensal_checklist(p_portal, p_mes)) c where not (c->>'ok')::boolean) then
    raise exception 'O checklist do plano do mês ainda não está completo.';
  end if;
  insert into loja_plano_mes (portal_id, mes, dados, status, plano_liberado_por, plano_liberado_em)
    values (p_portal, p_mes, '{}'::jsonb, 'rascunho', p_quem, now())
    on conflict (portal_id, mes) do update set plano_liberado_por = p_quem, plano_liberado_em = now();
  if exists (select 1 from loja_area_estado where portal_id = p_portal) then
    insert into loja_area_estado (portal_id, area, estado, evidencia, falta, falta_de, atualizado_por, atualizado_em)
      values (p_portal, 'plano_mensal', 'liberada', 'Plano do mês ' || p_mes || ' liberado por ' || coalesce(p_quem, 'equipe'), null, null, auth.uid(), now())
      on conflict (portal_id, area) do update set estado = 'liberada', evidencia = excluded.evidencia, falta = null, falta_de = null,
        atualizado_por = excluded.atualizado_por, atualizado_em = now();
  end if;
end $$;
revoke execute on function public.plano_mensal_liberar(uuid, text, text) from public, anon;
grant execute on function public.plano_mensal_liberar(uuid, text, text) to authenticated;
