-- Sem loop que gera custo (regra 6 da Camilla, 23/12/2026): falhou, para e registra; retomar é decisão da equipe.
set lock_timeout = '8s';

-- Pós-venda: o dia que falhou fica registrado com o erro e não é lido de novo sozinho (3 vezes por dia, 7 dias).
alter table public.loja_pos_venda_lido add column if not exists erro text;

-- Caixa do dia: cada dia é lido uma vez por conjunto de arquivos (antes, relia toda noite por 7 dias).
create table if not exists public.caixa_arquivos_lido (
  portal_id uuid not null references public.portais(id) on delete cascade,
  loja text not null default '',
  dia date not null,
  assinatura text not null,
  achou boolean not null default false,
  erro text,
  lido_em timestamptz not null default now(),
  primary key (portal_id, loja, dia)
);
alter table public.caixa_arquivos_lido enable row level security;
drop policy if exists caixa_arquivos_lido_equipe on public.caixa_arquivos_lido;
create policy caixa_arquivos_lido_equipe on public.caixa_arquivos_lido for select using (public.is_equipe());

-- Diagnóstico: a retomada automática de uma parada que parou no meio acontece UMA vez (antes, até 20).
create or replace function public.diagnostico_retomar()
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  r record;
  tent int;
begin
  for r in
    select portal_id, agente from diagnostico_preparo
    where agente->>'estado' = 'trabalhando' and agente->>'lote' is null and updated_at < now() - interval '90 seconds'
  loop
    tent := coalesce((r.agente->>'tentativas')::int, 0);
    if tent >= 1 then
      update diagnostico_preparo set updated_at = now(), agente = agente || jsonb_build_object('estado', 'erro', 'fim', now(),
        'msg', 'A parada parou no meio e já foi retomada uma vez. Para não gastar de novo sem decisão, ela ficou parada: confira os arquivos e peça de novo.')
      where portal_id = r.portal_id;
      continue;
    end if;
    update diagnostico_preparo set updated_at = now(), agente = agente || jsonb_build_object('tentativas', tent + 1)
    where portal_id = r.portal_id;
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/diagnostico-agente',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select valor from chaves_internas where nome = 'anon'),
        'x-hub-interno', (select valor from chaves_internas where nome = 'diagnostico')),
      body := jsonb_build_object('portal_id', r.portal_id, 'parada', r.agente->>'parada', 'continuar', true),
      timeout_milliseconds := 10000);
  end loop;
end $function$;

-- Fila de leitura de relatórios: cada parte é mandada UMA vez. Sem resposta em 15 minutos, fica parada com o motivo
-- (antes: até 3 tentativas a cada 4 min, e a mesma parte podia ser lida duas vezes ao mesmo tempo).
create or replace function public.relatorios_fila_andar()
 returns integer language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare r record; lendo int; n int := 0; tent int; dt text;
begin
  -- Parte mandada há mais de 15 min sem resposta: para e registra (retomar é decisão da equipe).
  update public.loja_relatorios_lidos set legivel = false,
    motivo = 'Parada: a leitura não respondeu em 15 minutos. Para não gastar de novo sem decisão, não foi mandada outra vez.', lido_em = now()
  where motivo like 'fila: tentativa%' and lido_em < now() - interval '15 minutes';
  -- Um lote por vez: enquanto o lote anterior está lendo (até 3 min), não manda outro.
  select count(*) into lendo from public.loja_relatorios_lidos
  where motivo like 'fila: tentativa%' and lido_em > now() - interval '3 minutes';
  if lendo > 0 then return 0; end if;
  for r in
    select arquivo, motivo from public.loja_relatorios_lidos
    where motivo like 'fila:%' and motivo not like 'fila: tentativa%'
    order by lido_em, arquivo limit 4
  loop
    dt := substring(r.motivo from 'data (\d{4}-\d{2}-\d{2})');
    update public.loja_relatorios_lidos set motivo = 'fila: tentativa 1' || coalesce(' · data ' || dt, ''), lido_em = now() where arquivo = r.arquivo;
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/relatorio-ler',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
      body := jsonb_build_object('caminho', r.arquivo, 'fila', true) || case when dt is not null then jsonb_build_object('data', dt) else '{}'::jsonb end,
      timeout_milliseconds := 30000);
    n := n + 1;
  end loop;
  return n;
end $function$;
