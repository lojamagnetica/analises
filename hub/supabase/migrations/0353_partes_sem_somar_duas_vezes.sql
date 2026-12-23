-- Reler uma parte de relatório não soma de novo (23/12/2026): cada parte guarda a própria soma em loja_estoque_partes
-- e o inteiro é sempre a soma das partes; as linhas de produto de cada parte levam a parte, para serem trocadas ao reler.
set lock_timeout = '8s';

create table if not exists public.loja_estoque_partes (
  parte text primary key,
  inteiro text not null,
  custo numeric, venda numeric, pecas numeric, produtos int,
  lido_em timestamptz not null default now()
);
create index if not exists loja_estoque_partes_inteiro on public.loja_estoque_partes (inteiro);
alter table public.loja_estoque_partes enable row level security;
drop policy if exists loja_estoque_partes_equipe on public.loja_estoque_partes;
create policy loja_estoque_partes_equipe on public.loja_estoque_partes for select using (public.is_equipe());

alter table public.loja_estoque_posicao add column if not exists parte text;

drop function if exists public.estoque_parte_somar(uuid, text, date, text, numeric, numeric, numeric, int, text, numeric, numeric);
create or replace function public.estoque_parte_somar(p_portal uuid, p_loja text, p_data date, p_inteiro text, p_parte text, p_custo numeric, p_venda numeric,
  p_pecas numeric, p_produtos int, p_lido_por text, p_rodape_custo numeric, p_rodape_venda numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_inteiro));
  insert into loja_estoque_partes (parte, inteiro, custo, venda, pecas, produtos, lido_em)
  values (p_parte, p_inteiro, p_custo, p_venda, p_pecas, p_produtos, now())
  on conflict (parte) do update set custo = excluded.custo, venda = excluded.venda, pecas = excluded.pecas, produtos = excluded.produtos, lido_em = now();
  select id into v_id from loja_estoque_foto where arquivo = p_inteiro order by criado_em limit 1;
  if v_id is null then
    insert into loja_estoque_foto (portal_id, loja, data, arquivo, lido_por) values (p_portal, p_loja, p_data, p_inteiro, p_lido_por) returning id into v_id;
  end if;
  -- O inteiro é a soma das partes (reler uma parte troca a soma dela, não soma de novo).
  update loja_estoque_foto f set
    valor_custo = s.custo, valor_venda = s.venda, pecas = s.pecas, produtos = s.produtos, lido_por = p_lido_por,
    total_relatorio_custo = coalesce(p_rodape_custo, f.total_relatorio_custo),
    total_relatorio_venda = coalesce(p_rodape_venda, f.total_relatorio_venda)
  from (select sum(custo) custo, sum(venda) venda, sum(pecas) pecas, sum(produtos)::int produtos from loja_estoque_partes where inteiro = p_inteiro) s
  where f.id = v_id;
  -- As linhas de produto desta parte saem antes de entrarem de novo.
  delete from loja_estoque_posicao where foto_id = v_id and parte = p_parte;
  return v_id;
end $$;
revoke all on function public.estoque_parte_somar(uuid, text, date, text, text, numeric, numeric, numeric, int, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.estoque_parte_somar(uuid, text, date, text, text, numeric, numeric, numeric, int, text, numeric, numeric) to service_role;
