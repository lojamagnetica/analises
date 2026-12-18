-- Páginas novas que ficam invisíveis em todas as lojas e só aparecem quando a equipe ativa loja a loja
-- (Equipe › portal › Páginas ativadas só nesta loja). Hoje: "vip" (Grupo VIP) e "live" (Live Shop).
set lock_timeout = '8s';
alter table public.portais add column if not exists menu_extra text[] not null default '{}';
