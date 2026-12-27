-- A legenda sobe junto com a peça do Montador (pedido da Camilla, 27/12/2026): cada modelo e cada carrossel guarda a
-- legenda sugerida, que a loja usa como está ou reescreve; ao salvar com data, vai para loja_posts.legenda.
-- Vazia = o Hub sugere a do objetivo do modelo (lib/legenda-modelo.ts). Quem lê e quem grava: as políticas que já existem.
set lock_timeout='8s';
alter table public.modelos_design add column if not exists legenda text not null default '';
alter table public.modelos_carrossel add column if not exists legenda text not null default '';
