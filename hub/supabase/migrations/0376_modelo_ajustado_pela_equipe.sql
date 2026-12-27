-- A equipe ajusta o modelo do Montador na mesma tela da loja e só depois aprova (pedido da Camilla, 27/12/2026).
-- ajustes: textos, posições, tamanhos, camadas e cores salvos no modelo; fotos_modelo: as fotos de exemplo dele (data URL,
-- lidas só junto com o HTML). No carrossel, as fotos de cada tela ({id da peça: {campo: foto}}); os ajustes vão em textos.
-- Quem lê e quem grava continua nas políticas que as tabelas já têm (loja só lê o aprovado; aprovar é só da Camilla).
set lock_timeout='8s';
alter table public.modelos_design add column if not exists ajustes jsonb not null default '{}'::jsonb;
alter table public.modelos_design add column if not exists fotos_modelo jsonb not null default '{}'::jsonb;
alter table public.modelos_carrossel add column if not exists fotos jsonb not null default '{}'::jsonb;
