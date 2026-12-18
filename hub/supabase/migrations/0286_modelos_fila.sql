-- Fila de conversão em lote dos modelos do Montador (pack inteiro sem depender da tela aberta).
-- A equipe manda o lote; o agente modelo-converter baixa as páginas para o Hub e a fila converte uma a uma
-- (o cron chama a função a cada minuto enquanto houver página pendente). Cada página cai em "Modelos para revisar"
-- ou em "não reproduzível", como no envio pela tela. Nada é aprovado em lote.
set lock_timeout = '8s';
create table if not exists public.modelos_fila (
  id uuid primary key default gen_random_uuid(),
  lote text not null,
  ordem int not null default 0,
  nome text not null,
  segmento text not null,
  objetivo text not null default 'auto',
  colecao text not null,
  original text not null,
  url text not null,
  largura int not null,
  altura int not null,
  situacao text not null default 'pendente' check (situacao in ('pendente', 'convertendo', 'feito', 'erro')),
  modelo_id uuid references public.modelos_design(id),
  erro text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.modelos_fila enable row level security;
create policy modelos_fila_equipe on public.modelos_fila for select to authenticated using (public.is_equipe());

-- Pega a próxima página pendente (uma por chamada, sem duas chamadas pegarem a mesma).
create or replace function public.modelos_fila_proxima() returns public.modelos_fila language plpgsql security definer set search_path = public as $$
declare r public.modelos_fila;
begin
  update public.modelos_fila set situacao = 'convertendo', atualizado_em = now()
  where id = (select id from public.modelos_fila where situacao = 'pendente' order by lote, ordem limit 1 for update skip locked)
  returning * into r;
  return r;
end $$;
revoke all on function public.modelos_fila_proxima() from public, anon, authenticated;

-- O cron: enquanto houver pendente, chama o agente (até 2 páginas por minuto).
create or replace function public.modelos_fila_rodar() returns void language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select least(2, count(*)) into n from public.modelos_fila where situacao = 'pendente';
  -- Página presa em "convertendo" há mais de 10 minutos volta para a fila.
  update public.modelos_fila set situacao = 'pendente' where situacao = 'convertendo' and atualizado_em < now() - interval '10 minutes';
  for i in 1..coalesce(n, 0) loop
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/modelo-converter',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
      body := '{"fila":true}'::jsonb, timeout_milliseconds := 300000);
  end loop;
end $$;
select cron.schedule('modelos-fila', '* * * * *', 'select public.modelos_fila_rodar()');
