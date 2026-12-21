-- Plano Mensal por loja (trava de loja): cada item pode ser de uma loja do portal; sem loja = das lojas juntas (a empresa).
set lock_timeout = '8s';
alter table public.plano_mensal_itens add column if not exists loja text;
create index if not exists plano_mensal_itens_loja on public.plano_mensal_itens (portal_id, mes, loja);
