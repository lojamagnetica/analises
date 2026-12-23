-- Modelo certo por tarefa (regra 2), em piloto só na Pitanga (aprovado pela Camilla em 23/12/2026).
-- A chave hub_config "modelos_piloto" diz o modelo de cada análise nas lojas do piloto; "comparar" faz a primeira
-- chamada de cada análise rodar nos dois modelos (uma vez) e guardar as duas saídas para a comparação.
-- O id do portal do piloto é gravado direto no banco (dado de cliente não vai para o repositório).
set lock_timeout = '8s';

create table if not exists public.analise_comparacoes (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  portal_id uuid references public.portais(id) on delete set null,
  analise text not null, etapa text,
  modelo_atual text not null, modelo_novo text not null,
  saida_atual text, saida_nova text, erro_novo text,
  uso_atual jsonb, uso_novo jsonb,
  avaliacao text, avaliado_em timestamptz
);
create index if not exists analise_comparacoes_portal on public.analise_comparacoes (portal_id, analise);
alter table public.analise_comparacoes enable row level security;
drop policy if exists analise_comparacoes_ler on public.analise_comparacoes;
create policy analise_comparacoes_ler on public.analise_comparacoes for select using (public.is_equipe());

-- Exemplo do valor (aplicado com o id real do piloto):
-- insert into hub_config (chave, valor) values ('modelos_piloto', jsonb_build_object(
--   'portais', jsonb_build_array('<id do portal piloto>'), 'comparar', true,
--   'modelos', jsonb_build_object('caixa_do_dia','claude-haiku-5-5','pos_venda','claude-haiku-5-5',
--     'separar_caixa_por_loja','claude-haiku-5-5','leitura_semana_conferencia','claude-haiku-5-5','relatorio_ler','claude-sonnet-5-6')))
-- on conflict (chave) do update set valor = excluded.valor;

-- Custo das duas chamadas de cada comparação, pela tabela de preços (a RLS da tabela vale na view).
create or replace view public.analise_comparacoes_custo with (security_invoker = true) as
select c.*,
  (coalesce((c.uso_atual->>'input_tokens')::numeric,0) * pa.entrada + coalesce((c.uso_atual->>'output_tokens')::numeric,0) * pa.saida
   + coalesce((c.uso_atual->>'cache_read_input_tokens')::numeric,0) * pa.cache_leitura + coalesce((c.uso_atual->>'cache_creation_input_tokens')::numeric,0) * pa.cache_escrita) / 1e6 as custo_atual,
  (coalesce((c.uso_novo->>'input_tokens')::numeric,0) * pn.entrada + coalesce((c.uso_novo->>'output_tokens')::numeric,0) * pn.saida
   + coalesce((c.uso_novo->>'cache_read_input_tokens')::numeric,0) * pn.cache_leitura + coalesce((c.uso_novo->>'cache_creation_input_tokens')::numeric,0) * pn.cache_escrita) / 1e6 as custo_novo
from public.analise_comparacoes c
left join public.modelo_precos pa on pa.modelo = regexp_replace(c.modelo_atual, '-\d{8}$', '')
left join public.modelo_precos pn on pn.modelo = regexp_replace(c.modelo_novo, '-\d{8}$', '');
grant select on public.analise_comparacoes_custo to authenticated;
