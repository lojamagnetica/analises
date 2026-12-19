-- Carteira viva sem contar a mesma compra duas vezes (pedido da Mila em 19/12/2026).
-- Cada compra lida dos relatórios (cliente + dia) fica registrada uma vez só. Se outro relatório traz a mesma compra,
-- a carteira não soma de novo: só acerta o valor quando o novo é maior (ex.: relatório da manhã × caixa do dia inteiro).
-- Vale daqui para frente; nada do que já está na carteira é apagado ou recalculado.
set lock_timeout = '8s';
create table if not exists public.loja_clientes_compras (
  cliente_id uuid not null references public.loja_clientes(id) on delete cascade,
  dia date not null,
  portal_id uuid not null references public.portais(id),
  valor numeric not null default 0,
  arquivo text not null,
  criado_em timestamptz not null default now(),
  primary key (cliente_id, dia)
);
create index if not exists loja_clientes_compras_portal on public.loja_clientes_compras (portal_id, dia);
alter table public.loja_clientes_compras enable row level security;
create policy loja_clientes_compras_ver on public.loja_clientes_compras for select to authenticated using (public.pode_ver(portal_id));
