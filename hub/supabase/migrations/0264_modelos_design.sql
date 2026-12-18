-- Designs prontos tirados dos kits do Canva, fiéis ao Canva (cada kit com o seu estilo), por nicho.
-- O HTML do design fica na própria linha (fotos de exemplo e letras dentro). A loja escolhe no Montador,
-- troca textos e fotos e baixa a imagem. Nasce como rascunho: só a equipe vê até liberar.
create table if not exists public.modelos_design (
  id uuid primary key default gen_random_uuid(),
  segmento text not null,
  colecao text not null,
  nome text not null,
  grupo text not null default '',
  ordem int not null default 0,
  largura int not null default 1080,
  altura int not null default 1350,
  campos jsonb not null default '[]'::jsonb,
  html text not null,
  liberado boolean not null default false,
  criado_em timestamptz not null default now()
);
create unique index if not exists modelos_design_nome on public.modelos_design (colecao, nome);
create index if not exists modelos_design_seg on public.modelos_design (segmento, colecao, ordem);
alter table public.modelos_design enable row level security;
drop policy if exists design_equipe on public.modelos_design;
drop policy if exists design_ler on public.modelos_design;
create policy design_equipe on public.modelos_design for all using (public.is_equipe()) with check (public.is_equipe());
create policy design_ler on public.modelos_design for select to authenticated using (liberado or public.is_equipe());
