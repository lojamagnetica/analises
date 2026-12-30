-- Diagnóstico de estoque › Marcas e categorias (pedido da Camilla, 27/12/2026): a análise de venda, estoque, giro e
-- cobertura por marca e categoria ganha a própria parte, sem trocar as análises já liberadas (estoque, linhas, fornecedores).
-- Nasce rascunho: a loja só lê depois de liberada (política gestao_ler, sem mudança).
set lock_timeout='8s';
alter table public.loja_gestao drop constraint if exists loja_gestao_area_check;
alter table public.loja_gestao add constraint loja_gestao_area_check check (area in ('estoque', 'compras', 'linhas', 'fornecedores', 'marcas'));
