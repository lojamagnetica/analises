-- Calendário magnético (Vendas): o ano da loja com um tipo de campanha por mês, a data, a ideia,
-- se é uma data forte (âncora) e o filtro da marca (4 perguntas). É da própria loja: ela edita e recomeça quando quiser.
set lock_timeout = '8s';

create table if not exists loja_calendario (
  portal_id uuid not null references portais(id) on delete cascade,
  ano int not null,
  meses jsonb not null default '[]'::jsonb,   -- 12 itens: { tipo, data, ideia, ancora, filtro: [bool x4] }
  datas jsonb not null default '[]'::jsonb,   -- "Minhas datas diferentes" (até 5)
  updated_at timestamptz not null default now(),
  primary key (portal_id, ano)
);
alter table loja_calendario enable row level security;
drop policy if exists calendario_ver on loja_calendario;
create policy calendario_ver on loja_calendario for select using (pode_ver(portal_id));
drop policy if exists calendario_criar on loja_calendario;
create policy calendario_criar on loja_calendario for insert with check (pode_ver(portal_id));
drop policy if exists calendario_mudar on loja_calendario;
create policy calendario_mudar on loja_calendario for update using (pode_ver(portal_id)) with check (pode_ver(portal_id));
grant select, insert, update on loja_calendario to authenticated;
