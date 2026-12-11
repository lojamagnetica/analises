-- Agente do Diagnóstico: "Montar tudo". A Camilla escolhe o gargalo e o banco roda sozinho Solução, Diagnóstico
-- da loja e Plano, uma etapa depois da outra (fila em diagnostico_preparo). O Raio-X também entra na fila sozinho
-- quando a loja termina de mandar os dados. Usa as mesmas chaves internas de 0109/0112.
set lock_timeout = '8s';

alter table public.diagnostico_preparo
  add column if not exists fila text[] not null default '{}',
  add column if not exists fila_em timestamptz,
  add column if not exists fila_atual text;

-- A cada minuto: loja com fila e agente parado pede a próxima etapa. Se a etapa pedida não começou em 5 minutos,
-- pede de novo. Etapa com erro para a fila (a Camilla vê o erro na tela e manda de novo).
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
    if r.agente->>'estado' = 'erro' and r.fila_em is not null and (r.agente->>'inicio')::timestamptz >= r.fila_em then
      update diagnostico_preparo set fila = '{}', fila_atual = null, fila_em = null where portal_id = r.portal_id;
      continue;
    end if;
    inicio := nullif(r.agente->>'inicio', '')::timestamptz;
    -- Pedida e ainda não começou: espera 5 minutos e pede a mesma de novo.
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

select cron.schedule('diagnostico-seguir', '* * * * *', 'select public.diagnostico_seguir()');

-- A loja terminou de mandar os dados e ainda não tem Raio-X: o Raio-X entra na fila sozinho.
create or replace function public.diagnostico_raiox_auto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.dados_enviados_em is not null and (tg_op = 'INSERT' or old.dados_enviados_em is null) then
    insert into diagnostico_preparo (portal_id, fila) values (new.portal_id, '{raiox}')
    on conflict (portal_id) do update set fila = '{raiox}'
      where diagnostico_preparo.raiox is null and cardinality(diagnostico_preparo.fila) = 0;
  end if;
  return new;
end $$;
drop trigger if exists diagnostico_raiox_auto on public.portal_entrada;
create trigger diagnostico_raiox_auto after insert or update of dados_enviados_em on public.portal_entrada
  for each row execute function public.diagnostico_raiox_auto();
