-- Plano de acompanhamento mentorados 2026 (Empresa › Plano de acompanhamento 2026). Só a equipe vê.
-- Uma linha por loja: a dor, o desejo nas palavras dela, a entrega que garante e os marcos até o fim do contrato.
-- marcos: [{ "id": text, "data": "AAAA-MM-DD" | null, "quando": text, "texto": text, "feito": bool }]
set lock_timeout = '8s';

create table if not exists public.acompanhamento_lojas (
  portal_id uuid primary key references public.portais(id) on delete cascade,
  dor text,
  desejo text,
  entrega text,
  marcos jsonb not null default '[]'::jsonb,
  obs text,
  updated_at timestamptz not null default now()
);
alter table public.acompanhamento_lojas enable row level security;
create policy acompanhamento_lojas_equipe on public.acompanhamento_lojas for all using (is_equipe()) with check (is_equipe());

-- O contexto do plano (resumo, dores e desejos de todas, o que o contrato promete, rotina, decisões pendentes).
create table if not exists public.acompanhamento_geral (
  id text primary key,
  conteudo jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.acompanhamento_geral enable row level security;
create policy acompanhamento_geral_equipe on public.acompanhamento_geral for all using (is_equipe()) with check (is_equipe());
