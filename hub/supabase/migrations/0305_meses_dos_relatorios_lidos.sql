-- Painel de base: os meses que cada relatório de vendas por produto cobre, tirados das vendas que ele gravou
-- (loja_itens_vendidos) ou das compras de cliente que ele trouxe (loja_clientes_compras), e não da pasta onde foi guardado. Um "vendas do ano" guardado na pasta de dezembro cobre o ano inteiro.
-- Também registra a tabela leitura_testes, que estava na 0293 mas não tinha sido criada no banco.
set lock_timeout = '8s';

-- Primeira versão (só os itens vendidos); ficou no banco, sem uso.
create or replace function public.meses_dos_relatorios(p uuid)
returns table (arquivo text, meses text[]) language sql stable security definer set search_path = public as $$
  select i.arquivo, array_agg(distinct to_char(i.dia, 'YYYY-MM') order by to_char(i.dia, 'YYYY-MM'))
  from loja_itens_vendidos i where i.portal_id = p and i.arquivo is not null group by i.arquivo
$$;
revoke all on function public.meses_dos_relatorios(uuid) from public, anon, authenticated;

-- A que o painel usa: itens vendidos (relatório com produto) e compras de cliente (relatório de vendas com a cliente).
create or replace function public.meses_por_relatorio(p uuid)
returns table (arquivo text, fonte text, meses text[]) language sql stable security definer set search_path = public as $$
  select i.arquivo, 'itens', array_agg(distinct to_char(i.dia, 'YYYY-MM') order by to_char(i.dia, 'YYYY-MM'))
  from loja_itens_vendidos i where i.portal_id = p and i.arquivo is not null group by i.arquivo
  union all
  select c.arquivo, 'compras', array_agg(distinct to_char(c.dia, 'YYYY-MM') order by to_char(c.dia, 'YYYY-MM'))
  from loja_clientes_compras c where c.portal_id = p and c.arquivo is not null group by c.arquivo
$$;
revoke all on function public.meses_por_relatorio(uuid) from public, anon, authenticated;

create table if not exists public.leitura_testes (id uuid primary key default gen_random_uuid(), portal_id uuid references public.portais(id), semana date, regra text, resultado jsonb, criado_em timestamptz not null default now());
alter table public.leitura_testes enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'leitura_testes' and policyname = 'leitura_testes_equipe') then
    create policy leitura_testes_equipe on public.leitura_testes for select to authenticated using (public.is_equipe());
  end if;
end $$;
