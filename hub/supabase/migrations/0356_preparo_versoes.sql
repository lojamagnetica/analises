-- Atualizar a preparação do Diagnóstico com a base nova (decisão da Camilla, 23/12/2026; função preparo-atualizar).
-- Cada rodada guarda a parte antes e depois, o estado (simulada, recusada, gravada, erro), o motivo da recusa,
-- os números que ficaram sem fonte e o resumo calculado por código. Nada se apaga; a preparação segue em rascunho.
set lock_timeout = '8s';

create table if not exists public.diagnostico_preparo_versoes (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id),
  parte text not null,
  criado_em timestamptz not null default now(),
  motivo text,
  estado text not null,
  antes jsonb,
  depois jsonb,
  recusa jsonb,
  sem_fonte jsonb,
  resumo jsonb
);
create index if not exists diagnostico_preparo_versoes_portal on public.diagnostico_preparo_versoes (portal_id, criado_em desc);
alter table public.diagnostico_preparo_versoes enable row level security;
drop policy if exists "equipe lê as versões da preparação" on public.diagnostico_preparo_versoes;
create policy "equipe lê as versões da preparação" on public.diagnostico_preparo_versoes for select using (public.is_equipe());
