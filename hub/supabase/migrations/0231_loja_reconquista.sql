-- Reconquista: a lista de clientes que a equipe tira da análise (ex.: quem comprou em dezembro do ano
-- passado e esfriou, sumiu ou não voltou). A equipe monta a lista; a dona confere cliente por cliente
-- e decide: o que ela sabe da cliente, quem fala com ela (uma vendedora, ela mesma ou ninguém) e o que fazer.
create table if not exists public.loja_reconquista (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id) on delete cascade,
  loja text,                                   -- portal com mais de uma loja: a loja da cliente
  lista text not null default '',              -- nome da lista ("Clientes de dezembro/2025")
  nome text not null,
  situacao text not null default '',           -- Esfriando · Sumida · Não voltou em 2026
  valor numeric,                               -- quanto comprou no período analisado
  ultima date,                                 -- última compra
  vendedora text not null default '',          -- quem atendeu por último (carteira)
  gosta text not null default '',              -- o que ela mais compra (a isca da mensagem)
  tamanho text not null default '',
  levou text not null default '',              -- peças que ela levou
  ordem int not null default 0,
  conferido boolean not null default false,    -- a dona já olhou esta cliente
  sabe text not null default '',               -- a dona: lembra dela? sabe o motivo?
  quem text not null default '',               -- quem fala com ela: nome da vendedora, "Eu" ou "Não falar"
  decisao text not null default '',            -- o que fazer
  atualizado_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists loja_reconquista_portal on public.loja_reconquista (portal_id, lista, ordem);
alter table public.loja_reconquista enable row level security;
drop policy if exists reconquista_equipe on public.loja_reconquista;
drop policy if exists reconquista_ler on public.loja_reconquista;
create policy reconquista_equipe on public.loja_reconquista for all using (public.is_equipe()) with check (public.is_equipe());
create policy reconquista_ler on public.loja_reconquista for select using (public.pode_ver(portal_id));

-- A loja grava só a decisão (conferido, o que sabe, quem fala, o que fazer); o resto vem da análise.
create or replace function public.reconquista_salvar(p_id uuid, p_conferido boolean, p_sabe text, p_quem text, p_decisao text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update loja_reconquista
     set conferido = coalesce(p_conferido, conferido), sabe = coalesce(p_sabe, sabe),
         quem = coalesce(p_quem, quem), decisao = coalesce(p_decisao, decisao), atualizado_em = now()
   where id = p_id and pode_ver(portal_id);
  if not found then raise exception 'Cliente não encontrada'; end if;
end $$;
grant execute on function public.reconquista_salvar(uuid, boolean, text, text, text) to authenticated;
