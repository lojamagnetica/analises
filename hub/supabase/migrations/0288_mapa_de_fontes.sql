-- Interligação dos dados (Etapa 0): o MAPA DE FONTES de cada loja (pedido da Camilla em 18/12/2026).
-- Cada frente alimentada por relatório declara de onde vem o número naquela loja:
--   automatico   = o relatório flui e alimenta a frente
--   parcial      = falta o relatório próprio, mas há fonte alternativa (alternativa diz qual)
--   manual       = não há relatório; a loja dá UM número por semana num campo guiado (loja_manual_semana)
--   sem_fonte    = a frente mostra o caminho de ativação ("falta X"), nunca zero falso
--   nao_se_aplica = a frente some (ex.: loja que não vende a prazo não tem crediário)
-- A equipe registra o mapa na ativação; o Hub espera e cobra só o que está nele.
set lock_timeout = '8s';
create table if not exists public.loja_fontes (
  portal_id uuid not null references public.portais(id),
  frente text not null check (frente in ('vendas', 'produtos', 'estoque', 'crediario', 'clientes')),
  estado text not null check (estado in ('automatico', 'parcial', 'manual', 'sem_fonte', 'nao_se_aplica')),
  alternativa text,            -- a fonte alternativa (parcial) ou o que falta (sem fonte)
  sistema text,                -- o sistema da loja, quando houver
  atualizado_por text,
  atualizado_em timestamptz not null default now(),
  primary key (portal_id, frente)
);
alter table public.loja_fontes enable row level security;
create policy loja_fontes_ver on public.loja_fontes for select to authenticated using (public.pode_ver(portal_id));
create policy loja_fontes_equipe on public.loja_fontes for all to authenticated using (public.is_equipe()) with check (public.is_equipe());

-- O número manual da semana (frente em "manual"): um número só, marcado como manual. Semana = segunda-feira.
create table if not exists public.loja_manual_semana (
  portal_id uuid not null references public.portais(id),
  frente text not null check (frente in ('vendas', 'produtos', 'estoque', 'crediario', 'clientes')),
  semana date not null,
  valor numeric not null,
  por text,
  em timestamptz not null default now(),
  primary key (portal_id, frente, semana)
);
alter table public.loja_manual_semana enable row level security;
create policy loja_manual_semana_portal on public.loja_manual_semana for all to authenticated using (public.pode_ver(portal_id)) with check (public.pode_ver(portal_id));

-- 19/12/2026: medida do crediário do Contrato de Foco por loja (onde o Foco mede diferente do padrão, vale o Foco).
-- hub_config 'crediario_medida_foco' = { portal_id: 'recebido_do_vendido' }; sem registro = regra de 5% do Fechamento.
-- insert into hub_config (chave, valor) values ('crediario_medida_foco', '{"<portal_id>":"recebido_do_vendido"}')
--   on conflict (chave) do update set valor = hub_config.valor || excluded.valor;
