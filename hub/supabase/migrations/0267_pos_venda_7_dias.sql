-- Pós-venda que não se perde: o Hub olha os últimos 7 dias, 3 vezes por dia (7h40, 13h e 23h30 de Recife),
-- e o pós-venda fica na lista da vendedora até ela marcar, por até 5 dias.
-- Cada dia lido fica aqui com os arquivos que tinha: só relê quando a loja troca ou sobe arquivo novo.
set lock_timeout='8s';
create table if not exists public.loja_pos_venda_lido (
  portal_id uuid not null references public.portais(id) on delete cascade,
  loja text not null default '',          -- pasta da loja (pitanga-morena, geral…)
  dia date not null,                      -- dia das vendas
  assinatura text not null,               -- nomes dos arquivos caixa_* daquele dia
  vendas int, criados int,
  lido_em timestamptz not null default now(),
  primary key (portal_id, loja, dia)
);
alter table public.loja_pos_venda_lido enable row level security;
comment on table public.loja_pos_venda_lido is 'Dias de caixa já lidos pelo pós-venda automático (Edge Function pos-venda). Só o agendamento escreve.';

-- Os dias que já existiam antes desta mudança contam como lidos (nada de pós-venda atrasado de outras lojas).
insert into public.loja_pos_venda_lido (portal_id, loja, dia, assinatura)
select split_part(o.name, '/', 1)::uuid, split_part(o.name, '/', 3), split_part(o.name, '/', 4)::date,
  string_agg(split_part(o.name, '/', 5), '|' order by split_part(o.name, '/', 5))
from storage.objects o
where o.bucket_id = 'relatorios' and split_part(o.name, '/', 2) = 'gestao' and split_part(o.name, '/', 5) like 'caixa\_%'
  and split_part(o.name, '/', 4) ~ '^\d{4}-\d{2}-\d{2}$' and split_part(o.name, '/', 4)::date between current_date - 8 and date '2026-12-13'
  and exists (select 1 from public.portais p where p.id::text = split_part(o.name, '/', 1))
group by 1, 2, 3
on conflict do nothing;

-- vez_extras: o pós-venda aparece do dia seguinte à compra até 4 dias depois (ou até ela marcar).
do $do$
declare src text; cfg text;
begin
  select prosrc, array_to_string(proconfig, ',') into src, cfg from pg_proc where proname = 'vez_extras';
  if src not like '%c.dia >= hoje - 1%' then return; end if;
  src := replace(src, $a$c.tipo = 'pos_venda' and c.dia >= hoje - 1$a$, $b$c.tipo = 'pos_venda' and c.dia between hoje - 4 and hoje$b$);
  execute format('create or replace function public.vez_extras(p_token uuid) returns jsonb language plpgsql security definer %s as %L',
    case when cfg is not null then 'set ' || replace(cfg, '=', ' = ') else '' end, src);
end $do$;

-- 7h40 (com o resgate da semana), 13h e 23h30 (logo depois do agente dos arquivos do caixa, às 23h).
select cron.unschedule('pos-venda-do-dia');
select cron.schedule(j.nome, j.quando, format($c$
  select net.http_post(
    url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/pos-venda',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
    body := %L::jsonb,
    timeout_milliseconds := 30000
  );
$c$, j.corpo))
from (values ('pos-venda-do-dia', '40 10 * * *', '{"resgate":true}'), ('pos-venda-tarde', '0 16 * * *', '{}'), ('pos-venda-noite', '30 2 * * *', '{}')) as j(nome, quando, corpo);
