-- Área Campanhas (piloto na Luciana Joias, pedido da MILA em 16/12/2026):
-- atalho "Campanhas" no Início e, dentro de cada campanha, os materiais dela (tag, cartão, página da bio, carrosséis).
-- materiais: [{id, titulo, texto?, tipo?, link?, arquivo? (balde relatorios, <portal>/campanha/<id>/...), capa?, botao?}]
alter table public.loja_campanhas add column if not exists materiais jsonb not null default '[]'::jsonb;
alter table public.portais add column if not exists area_campanhas boolean not null default false;
