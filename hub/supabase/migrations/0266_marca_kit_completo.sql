-- Kit de marca completo da loja (Nossa marca › Kit da marca): várias logos, paleta, fontes, manual em PDF, fotos e outros.
-- Os arquivos ficam no balde privado "relatorios", em <portal_id>/marca/... (a loja e a equipe veem pelo pode_ver).
-- O Kit do Montador (loja_montadores, coleção "Kit da marca") continua como está; dá para mandar uma logo daqui para lá.
set lock_timeout = '8s';
create table if not exists public.loja_marca_arquivos (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id) on delete cascade,
  tipo text not null check (tipo in ('logo', 'fonte', 'manual', 'foto', 'outro')),
  nome text not null,
  arquivo text not null,
  tamanho bigint,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists loja_marca_arquivos_portal on public.loja_marca_arquivos (portal_id, tipo, ordem);
alter table public.loja_marca_arquivos enable row level security;
drop policy if exists loja_marca_arquivos_tudo on public.loja_marca_arquivos;
create policy loja_marca_arquivos_tudo on public.loja_marca_arquivos for all
  using (public.pode_ver(portal_id)) with check (public.pode_ver(portal_id));

-- Paleta (nome + código de cada cor), fontes (nome + onde usa) e observações do kit: uma linha por loja.
create table if not exists public.loja_marca_kit (
  portal_id uuid primary key references public.portais(id) on delete cascade,
  cores jsonb not null default '[]'::jsonb,
  fontes jsonb not null default '[]'::jsonb,
  observacoes text,
  updated_at timestamptz not null default now()
);
alter table public.loja_marca_kit enable row level security;
drop policy if exists loja_marca_kit_tudo on public.loja_marca_kit;
create policy loja_marca_kit_tudo on public.loja_marca_kit for all
  using (public.pode_ver(portal_id)) with check (public.pode_ver(portal_id));
