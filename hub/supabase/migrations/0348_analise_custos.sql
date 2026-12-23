-- Custo medido por análise (regra 5, 23/12/2026): cada chamada de IA registra loja, análise, modelo e tokens.
-- O custo estimado é calculado aqui, pela tabela de preços (US$ por milhão de tokens), para o preço ficar num lugar só.
set lock_timeout = '8s';

create table if not exists public.modelo_precos (
  modelo text primary key,
  entrada numeric not null, saida numeric not null, cache_leitura numeric not null, cache_escrita numeric not null,
  desconto_lote numeric not null default 0.5,
  fonte text, atualizado_em timestamptz not null default now()
);
alter table public.modelo_precos enable row level security;
drop policy if exists modelo_precos_equipe on public.modelo_precos;
create policy modelo_precos_equipe on public.modelo_precos for all using (public.is_equipe()) with check (public.is_equipe());

-- Preço de tabela da Anthropic (API direta), US$ por milhão de tokens; escrita de cache = 1,25 × entrada.
insert into public.modelo_precos (modelo, entrada, saida, cache_leitura, cache_escrita, fonte) values
  ('claude-opus-5-5', 4, 20, 0.20, 5, 'tabela Anthropic, 10/12/2026'),
  ('claude-opus-5-6', 4, 20, 0.20, 5, 'tabela Anthropic, 10/12/2026'),
  ('claude-sonnet-5-5', 2, 10, 0.10, 2.5, 'tabela Anthropic, 10/12/2026'),
  ('claude-sonnet-5-6', 2, 10, 0.10, 2.5, 'tabela Anthropic, 10/12/2026'),
  ('claude-haiku-5-5', 0.10, 0.50, 0.01, 0.125, 'tabela Anthropic, 10/12/2026 (até 100 mil tokens)'),
  ('claude-opus-4-8', 5, 25, 0.50, 6.25, 'tabela Anthropic, 10/12/2026')
on conflict (modelo) do nothing;

create table if not exists public.analise_custos (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  portal_id uuid references public.portais(id) on delete set null,
  analise text not null, etapa text, modelo text not null,
  entrada bigint not null default 0, saida bigint not null default 0,
  cache_leitura bigint not null default 0, cache_escrita bigint not null default 0,
  lote boolean not null default false,
  custo_usd numeric,
  detalhe jsonb not null default '{}'
);
create index if not exists analise_custos_quando on public.analise_custos (criado_em desc);
create index if not exists analise_custos_portal on public.analise_custos (portal_id, criado_em desc);
alter table public.analise_custos enable row level security;
drop policy if exists analise_custos_ler on public.analise_custos;
create policy analise_custos_ler on public.analise_custos for select using (public.is_equipe());

-- O custo é calculado na gravação, com o preço do modelo (sem preço cadastrado, fica vazio e a tela avisa).
create or replace function public.analise_custo_calcular() returns trigger language plpgsql security definer set search_path = public as $$
declare p public.modelo_precos;
begin
  select * into p from public.modelo_precos where modelo = regexp_replace(new.modelo, '-\d{8}$', '');
  if found then
    new.custo_usd := ((new.entrada * p.entrada + new.saida * p.saida + new.cache_leitura * p.cache_leitura + new.cache_escrita * p.cache_escrita) / 1e6)
      * (case when new.lote then p.desconto_lote else 1 end);
  end if;
  return new;
end $$;
drop trigger if exists analise_custo_calcular on public.analise_custos;
create trigger analise_custo_calcular before insert on public.analise_custos for each row execute function public.analise_custo_calcular();
