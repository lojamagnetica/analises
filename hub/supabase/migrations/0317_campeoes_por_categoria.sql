-- REGRA UNIVERSAL: campeões / mais vendidos agregam por CATEGORIA do cadastro do produto, nunca por item, código ou SKU.
-- A categoria vem do relatório do sistema da loja (coluna Categoria, Grupo, Departamento, Seção), lida junto com o
-- produto (vendas do caixa e lista de estoque). Nunca é deduzida pelo nome. Venda sem categoria pega a do mesmo produto
-- na lista de estoque (pelo código, ou pelo nome exato do cadastro); sem nenhuma, fica em "sem categoria" (fora do ranking).
alter table public.loja_itens_vendidos add column if not exists categoria text;
alter table public.loja_estoque_posicao add column if not exists categoria text;

-- Fonte única do ranking (Início, Envios, Leitura, Diagnóstico): ordena por peças; desempate pelo valor.
-- p_loja '' = as lojas juntas (somam as categorias).
create or replace function public.campeoes_por_categoria(p_portal uuid, p_de date, p_ate date, p_loja text default '')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  so_caixa boolean; r jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.pode_ver(p_portal) then return null; end if;
  -- O caixa (arquivo ou tela do Fechamento) é a fonte; outro relatório de produtos só conta quando não há caixa no período.
  select exists (select 1 from loja_itens_vendidos i where i.portal_id = p_portal and i.dia between p_de and p_ate
    and (i.arquivo like '%/caixa_%' or i.arquivo like 'tela:%') and (p_loja = '' or i.loja = p_loja or i.loja is null)) into so_caixa;
  with cad as (
    -- O cadastro: a lista de estoque mais recente de cada loja (código ou nome exato → categoria).
    select distinct on (coalesce(nullif(p.codigo, ''), lower(trim(p.produto)))) coalesce(nullif(p.codigo, ''), lower(trim(p.produto))) chave,
      lower(trim(p.produto)) nome, nullif(p.codigo, '') codigo, p.categoria
    from loja_estoque_posicao p join loja_estoque_foto f on f.id = p.foto_id
    where p.portal_id = p_portal and nullif(trim(p.categoria), '') is not null and (p_loja = '' or f.loja = p_loja or f.loja is null)
    order by coalesce(nullif(p.codigo, ''), lower(trim(p.produto))), f.data desc
  ), v as (
    select coalesce(nullif(trim(i.categoria), ''),
        (select c.categoria from cad c where c.codigo is not null and c.codigo = nullif(i.codigo, '') limit 1),
        (select c.categoria from cad c where c.nome = lower(trim(i.produto)) limit 1)) categoria,
      coalesce(i.quantidade, 0) q, coalesce(i.valor, 0) val
    from loja_itens_vendidos i
    where i.portal_id = p_portal and i.dia between p_de and p_ate and (p_loja = '' or i.loja = p_loja or i.loja is null)
      and (not so_caixa or i.arquivo like '%/caixa_%' or i.arquivo like 'tela:%')
  ), g as (
    select initcap(lower(trim(categoria))) categoria, sum(q) pecas, sum(val) valor from v where categoria is not null group by 1
  )
  select jsonb_build_object(
    'categorias', coalesce((select jsonb_agg(jsonb_build_object('categoria', categoria, 'pecas', pecas, 'valor', round(valor, 2)) order by pecas desc, valor desc) from g), '[]'::jsonb),
    'sem_categoria', (select jsonb_build_object('pecas', coalesce(sum(q), 0), 'valor', round(coalesce(sum(val), 0), 2)) from v where categoria is null),
    'pecas_total', (select coalesce(sum(q), 0) from v)) into r;
  return r;
end $$;
revoke all on function public.campeoes_por_categoria(uuid, date, date, text) from public, anon;
grant execute on function public.campeoes_por_categoria(uuid, date, date, text) to authenticated, service_role;
