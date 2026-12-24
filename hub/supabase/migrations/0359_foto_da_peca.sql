-- Foto da peça tratada na subida (manequim invisível): a original fica guardada, a tratada entra no card só depois
-- que a loja aprova. Arquivos no balde privado "relatorios", em <portal_id>/pecas/<id>/.
-- A cor do fundo vem da marca da loja (loja_marca_kit.identidade.fundo_produto; sem ela, o creme #FEFAF1).
set lock_timeout = '8s';

create table if not exists public.loja_fotos_peca (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id) on delete cascade,
  nome text not null,
  original text not null,
  tratada text,
  escolha text not null default 'pendente' check (escolha in ('pendente', 'tratada', 'original')),
  fundo text,
  diferencas jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists loja_fotos_peca_portal on public.loja_fotos_peca (portal_id, created_at desc);
alter table public.loja_fotos_peca enable row level security;
do $$ begin
  create policy loja_fotos_peca_tudo on public.loja_fotos_peca for all using (public.pode_ver(portal_id)) with check (public.pode_ver(portal_id));
exception when duplicate_object then null; end $$;

-- Cada imagem gerada custa: uma linha por geração (limite do dia por loja e conta do gasto). Só a função grava.
create table if not exists public.loja_fotos_peca_uso (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id) on delete cascade,
  foto_id uuid references public.loja_fotos_peca(id) on delete set null,
  modelo text not null,
  created_at timestamptz not null default now()
);
create index if not exists loja_fotos_peca_uso_dia on public.loja_fotos_peca_uso (portal_id, created_at desc);
alter table public.loja_fotos_peca_uso enable row level security;
do $$ begin
  create policy loja_fotos_peca_uso_equipe on public.loja_fotos_peca_uso for select using (public.is_equipe());
exception when duplicate_object then null; end $$;
