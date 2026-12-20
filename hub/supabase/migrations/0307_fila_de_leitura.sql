-- Fila de leitura dos relatórios grandes (20/12/2026): arquivo cortado em partes (drive-importar "dividir") entra com
-- cada parte "na fila" (loja_relatorios_lidos.motivo = 'fila: …'). O gatilho de chegada não lê essas partes; este
-- passo do banco manda ler no máximo 3 por vez (mais que isso estoura o tempo do leitor) e tenta de novo até 3 vezes.
set lock_timeout = '8s';

create or replace function public.relatorios_fila_andar() returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare r record; lendo int; n int := 0; tent int; dt text;
begin
  select count(*) into lendo from public.loja_relatorios_lidos
  where motivo like 'fila: tentativa%' and lido_em > now() - interval '4 minutes';
  for r in
    select arquivo, motivo from public.loja_relatorios_lidos
    where motivo like 'fila:%' and (motivo not like 'fila: tentativa%' or lido_em <= now() - interval '4 minutes')
    order by lido_em, arquivo limit greatest(0, 3 - lendo)
  loop
    tent := coalesce(substring(r.motivo from 'tentativa (\d+)')::int, 0);
    dt := substring(r.motivo from 'data (\d{4}-\d{2}-\d{2})');
    if tent >= 3 then
      update public.loja_relatorios_lidos set legivel = false, motivo = 'Parte não lida depois de 3 tentativas (tempo do leitor).', lido_em = now() where arquivo = r.arquivo;
      continue;
    end if;
    update public.loja_relatorios_lidos set motivo = 'fila: tentativa ' || (tent + 1) || coalesce(' · data ' || dt, ''), lido_em = now() where arquivo = r.arquivo;
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/relatorio-ler',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
      body := jsonb_build_object('caminho', r.arquivo, 'fila', true) || case when dt is not null then jsonb_build_object('data', dt) else '{}'::jsonb end,
      timeout_milliseconds := 30000);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.relatorios_fila_andar() from public, anon, authenticated;

select cron.schedule('relatorios-fila', '* * * * *', 'select public.relatorios_fila_andar()');
