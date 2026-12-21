-- Ação de clientes com LINK ÚNICO (ex.: Drop de Verão): um link público por ação, sem login e sem prazo,
-- que abre só esta ação (lista, missão, mensagens e andamento). A lista fica num lugar só (loja_acao_clientes)
-- e o link, o portal da loja e a equipe leem dela.
set lock_timeout = '8s';

create table if not exists public.loja_acao_link (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id),
  loja text,
  nome text not null,
  slug text not null,
  token text not null unique,
  missao text,
  mensagens jsonb not null default '[]'::jsonb,
  criterio text,
  fora_quem_comprou_desde date,
  inicio date,
  fim date,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.loja_acao_clientes (
  id uuid primary key default gen_random_uuid(),
  acao_id uuid not null references public.loja_acao_link(id),
  portal_id uuid not null references public.portais(id),
  cliente_id uuid not null references public.loja_clientes(id),
  ordem integer not null default 0,
  contatada_em timestamptz,
  contatada_por text,
  opcao integer,
  respondeu_em timestamptz,
  obs text,
  created_at timestamptz not null default now(),
  unique (acao_id, cliente_id)
);

alter table public.loja_acao_link enable row level security;
alter table public.loja_acao_clientes enable row level security;
do $$ begin
  create policy acao_link_ver on public.loja_acao_link for all using (public.pode_ver(portal_id)) with check (public.pode_ver(portal_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy acao_clientes_ver on public.loja_acao_clientes for all using (public.pode_ver(portal_id)) with check (public.pode_ver(portal_id));
exception when duplicate_object then null; end $$;

-- O link abre a ação: só ela, com as clientes que valem agora (com WhatsApp e sem compra desde a data de corte).
create or replace function public.acao_link_abrir(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nome', a.nome, 'loja', coalesce(a.loja, p.loja), 'missao', a.missao, 'mensagens', a.mensagens, 'criterio', a.criterio, 'inicio', a.inicio, 'fim', a.fim,
    'clientes', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'nome', c.nome, 'whatsapp', c.whatsapp, 'contatada_em', x.contatada_em,
        'contatada_por', x.contatada_por, 'opcao', x.opcao, 'respondeu_em', x.respondeu_em) order by x.ordem, c.nome)
      from public.loja_acao_clientes x join public.loja_clientes c on c.id = x.cliente_id
      where x.acao_id = a.id and coalesce(c.whatsapp, '') <> ''
        and (a.fora_quem_comprou_desde is null or (
          coalesce(c.ultima_compra, '1900-01-01'::date) < a.fora_quem_comprou_desde
          and not exists (select 1 from public.loja_clientes_compras k where k.cliente_id = c.id and k.dia >= a.fora_quem_comprou_desde)))
    ), '[]'::jsonb))
  from public.loja_acao_link a join public.portais p on p.id = a.portal_id
  where a.ativo and length(coalesce(p_token, '')) >= 40 and a.token = p_token
$$;

-- Marca no link: contatada (com a opção de mensagem e quem mandou) ou respondeu. Desmarcar volta a nulo.
create or replace function public.acao_link_marcar(p_token text, p_item uuid, p_campo text, p_sim boolean, p_opcao integer default null, p_quem text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if p_campo not in ('contatada', 'respondeu') then return null; end if;
  update public.loja_acao_clientes x set
    contatada_em = case when p_campo = 'contatada' then (case when p_sim then coalesce(x.contatada_em, now()) end) else x.contatada_em end,
    contatada_por = case when p_campo = 'contatada' then (case when p_sim then nullif(left(coalesce(p_quem, ''), 60), '') end) else x.contatada_por end,
    opcao = case when p_campo = 'contatada' then (case when p_sim then p_opcao end) else x.opcao end,
    respondeu_em = case when p_campo = 'respondeu' then (case when p_sim then coalesce(x.respondeu_em, now()) end) else x.respondeu_em end
  from public.loja_acao_link a
  where x.id = p_item and a.id = x.acao_id and a.ativo and length(coalesce(p_token, '')) >= 40 and a.token = p_token
  returning jsonb_build_object('id', x.id, 'contatada_em', x.contatada_em, 'contatada_por', x.contatada_por, 'opcao', x.opcao, 'respondeu_em', x.respondeu_em) into r;
  return r;
end $$;

-- Cliente que está numa ação com link em andamento: as vendedoras não mandam mensagem para ela nesses dias.
create or replace function public.cliente_em_acao(p_cliente uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.loja_acao_clientes x join public.loja_acao_link a on a.id = x.acao_id
    where x.cliente_id = p_cliente and a.ativo and current_date between coalesce(a.inicio, current_date) and coalesce(a.fim, current_date))
$$;
grant execute on function public.cliente_em_acao(uuid) to authenticated;

revoke execute on function public.acao_link_abrir(text) from public;
revoke execute on function public.acao_link_marcar(text, uuid, text, boolean, integer, text) from public;
grant execute on function public.acao_link_abrir(text) to anon, authenticated;
grant execute on function public.acao_link_marcar(text, uuid, text, boolean, integer, text) to anon, authenticated;

-- Drop de Verão da Pitanga (no portal da Val). A lista entra pela página Ações com link (portal da loja).
insert into public.loja_acao_link (portal_id, nome, slug, token, missao, mensagens, criterio, fora_quem_comprou_desde, inicio, fim)
select '50b4ea2c-8aeb-4bf3-8146-38d0e49e5670', 'Drop de Verão', 'drop-de-verao-pitanga',
  replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  'Mande uma das duas mensagens pelo WhatsApp da loja, com o nome da cliente, e marque "Enviei". Quando ela responder, marque "Respondeu" e convide para vir montar os looks de verão na loja.',
  jsonb_build_array(
    'Oie, {nome}, tudo bem? Hoje é oficialmente o lançamento do Drop de Verão Pitanga ☀️: a sofisticação do linho com o frescor da linha beachwear, numa coleção linda. Corre pra cá pra montarmos seus looks maravilhosos de verão!',
    'Oi, {nome}, vamos dar o start nesse verão? Aqui na Pitanga começamos hoje, oficialmente, nosso Drop de Verão: o melhor do linho + beachwear. Lembrei de você ☺️ Vem que te ajudamos com suas escolhas ☀️⛱️'),
  'Clientes que compraram linho ou biquíni de novembro/2025 a janeiro/2026, com WhatsApp no cadastro, fora quem já comprou em dezembro/2026.',
  '2026-12-01', '2026-12-21', '2026-12-31'
where not exists (select 1 from public.loja_acao_link where slug = 'drop-de-verao-pitanga');

-- A lista pode vir pronta de fora (ex.: separada do ERP): cada linha guarda o nome e o WhatsApp como vieram;
-- a ligação com o cadastro (cliente_id) é feita pelo WhatsApp quando a cliente existe e serve para tirá-la das listas das vendedoras.
alter table public.loja_acao_clientes add column if not exists nome text, add column if not exists whatsapp text;
alter table public.loja_acao_clientes alter column cliente_id drop not null;
create or replace function public.acao_link_abrir(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nome', a.nome, 'loja', coalesce(a.loja, p.loja), 'missao', a.missao, 'mensagens', a.mensagens, 'criterio', a.criterio, 'inicio', a.inicio, 'fim', a.fim,
    'clientes', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'nome', coalesce(x.nome, c.nome), 'whatsapp', coalesce(x.whatsapp, c.whatsapp), 'contatada_em', x.contatada_em,
        'contatada_por', x.contatada_por, 'opcao', x.opcao, 'respondeu_em', x.respondeu_em) order by x.ordem, coalesce(x.nome, c.nome))
      from public.loja_acao_clientes x left join public.loja_clientes c on c.id = x.cliente_id
      where x.acao_id = a.id and coalesce(x.whatsapp, c.whatsapp, '') <> ''
        and (a.fora_quem_comprou_desde is null or c.id is null or (
          coalesce(c.ultima_compra, '1900-01-01'::date) < a.fora_quem_comprou_desde
          and not exists (select 1 from public.loja_clientes_compras k where k.cliente_id = c.id and k.dia >= a.fora_quem_comprou_desde)))
    ), '[]'::jsonb))
  from public.loja_acao_link a join public.portais p on p.id = a.portal_id
  where a.ativo and length(coalesce(p_token, '')) >= 40 and a.token = p_token
$$;
-- A lista do Drop de Verão veio filtrada pela Camilla a partir do ERP (189 clientes, carregadas direto no banco): vale como chegou.
update public.loja_acao_link set fora_quem_comprou_desde = null where slug = 'drop-de-verao-pitanga';
