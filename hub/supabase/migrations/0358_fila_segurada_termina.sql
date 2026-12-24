-- A montagem do Diagnóstico ("Montar tudo") não fica presa no aviso quando a última parada sai segurada por números sem
-- fonte: com a fila vazia, o estado de montagem é limpo (a parada continua segurada na conferência até a Camilla decidir).
-- Caso que travou (uma loja, 19 a 23/12/2026): o guia saiu pronto com 2 números segurados, a fila estava vazia e
-- fila_atual ficou "guia" para sempre, com a tela mostrando "Montando tudo… Agora: Guia da reunião".
create or replace function public.diagnostico_seguir() returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  prox text;
  inicio timestamptz;
begin
  for r in
    select portal_id, agente, escolha, fila, fila_em, fila_atual from diagnostico_preparo
    where cardinality(fila) > 0 or (fila_atual is not null and fila_em is not null)
  loop
    if r.agente->>'estado' = 'trabalhando' then continue; end if;
    if r.agente->>'estado' in ('erro', 'bloqueado') and r.fila_em is not null and (r.agente->>'inicio')::timestamptz >= r.fila_em then
      update diagnostico_preparo set fila = '{}', fila_atual = null, fila_em = null where portal_id = r.portal_id;
      continue;
    end if;
    -- Parada segurada (números sem fonte): a próxima só sai depois que a Camilla decidir cada número.
    if coalesce((r.agente->>'segurada')::int, 0) > 0 and r.fila_atual is not null and r.agente->>'parada' = r.fila_atual then
      -- Sem mais nada na fila, a montagem acabou: a parada fica segurada só na conferência, sem "Montando tudo…" na tela.
      if cardinality(r.fila) = 0 then update diagnostico_preparo set fila_atual = null, fila_em = null where portal_id = r.portal_id; end if;
      continue;
    end if;
    inicio := nullif(r.agente->>'inicio', '')::timestamptz;
    if r.fila_em is not null and r.fila_atual is not null and (inicio is null or inicio < r.fila_em) then
      if r.fila_em > now() - interval '5 minutes' then continue; end if;
      prox := r.fila_atual;
      update diagnostico_preparo set fila_em = now() where portal_id = r.portal_id;
    else
      if cardinality(r.fila) = 0 then
        update diagnostico_preparo set fila_atual = null, fila_em = null where portal_id = r.portal_id;
        continue;
      end if;
      prox := r.fila[1];
      if prox not in ('raiox', 'mercado') and r.escolha is null then continue; end if;
      update diagnostico_preparo set fila = r.fila[2:], fila_atual = prox, fila_em = now() where portal_id = r.portal_id;
    end if;
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/diagnostico-agente',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select valor from chaves_internas where nome = 'anon'),
        'x-hub-interno', (select valor from chaves_internas where nome = 'diagnostico')),
      body := jsonb_build_object('portal_id', r.portal_id, 'parada', prox),
      timeout_milliseconds := 10000);
  end loop;
end $$;
revoke execute on function public.diagnostico_seguir() from public, anon, authenticated;
