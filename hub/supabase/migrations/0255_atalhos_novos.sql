-- A equipe marca à mão um atalho do Início como novidade para uma loja ({"/ciclo": "2026-12-12T07:45:00Z"}).
-- Fica laranja até a própria lojista abrir (loja_atalho_visto, 0254). Pedido da MILA, 12/12/2026.
set lock_timeout = '8s';
alter table public.portais add column if not exists atalhos_novos jsonb not null default '{}'::jsonb;
