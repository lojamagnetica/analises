-- Plano Mensal (decisão da Camilla, 18/12/2026): o "Meu plano 2026" deixa de ser o bloco da jornada
-- e passa a viver no ciclo mensal da loja. Uma página por mês e por loja (loja_plano_mes, que já guarda a meta),
-- com os marcos e as tarefas do mês pelas 4 frentes (plano_mensal_itens).
-- O Plano de ação antigo (plano_itens) vira "Plano 2026 (histórico)": nada é apagado nem alterado.
-- Nada aparece para as lojas enquanto hub_config 'plano_mensal'.ligado = false (só as lojas de teste).

set lock_timeout = '8s';

-- ───── Itens do mês ─────
create table if not exists public.plano_mensal_itens (
  id          uuid primary key default gen_random_uuid(),
  portal_id   uuid not null references public.portais (id) on delete cascade,
  mes         text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  frente      text check (frente in ('estoque', 'pessoas', 'clientes', 'conteudo')),
  tipo        text not null default 'tarefa' check (tipo in ('marco', 'tarefa')),
  texto       text not null check (length(trim(texto)) > 0),
  responsavel text,
  prazo       date,
  ordem       int not null default 0,
  -- aberto → feito; no fechamento, o que ficou aberto vira "decidir" (decisão pendente, nunca cópia).
  -- A decisão leva a: reagendado (nasce um item novo no mês aberto), mudado (idem, com texto novo) ou encerrado.
  status      text not null default 'aberto' check (status in ('aberto', 'feito', 'decidir', 'reagendado', 'mudado', 'encerrado')),
  origem      text not null default 'manual' check (origem in ('manual', 'diagnostico', 'plano_2026', 'decisao')),
  -- Marcado "vindo do plano anterior" na migração de janeiro/2027.
  vindo_do_plano_anterior boolean not null default false,
  ref_plano_item uuid references public.plano_itens (id) on delete set null,
  -- Bloco da jornada de onde veio (1, 2, 3…), para decidir em lote ("encerrar tudo do bloco 1").
  bloco_2026  int,
  -- Item que nasceu de uma decisão: aponta para o de origem. Único: uma decisão gera no máximo um item.
  veio_de     uuid unique references public.plano_mensal_itens (id) on delete set null,
  decisao_obs text,
  decidido_por text,
  decidido_em timestamptz,
  feito_em    timestamptz,
  feito_por   text,
  criado_por  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists plano_mensal_itens_mes on public.plano_mensal_itens (portal_id, mes, ordem);
-- A migração traz cada tarefa do plano 2026 uma vez só.
create unique index if not exists plano_mensal_itens_ref on public.plano_mensal_itens (ref_plano_item) where ref_plano_item is not null;

alter table public.plano_mensal_itens enable row level security;
drop policy if exists pmi_ler on public.plano_mensal_itens;
create policy pmi_ler on public.plano_mensal_itens for select using (public.pode_ver(portal_id));
-- A equipe monta (inclui, edita e tira). A loja marca feito e pode incluir tarefa no mês aberto.
drop policy if exists pmi_criar on public.plano_mensal_itens;
create policy pmi_criar on public.plano_mensal_itens for insert with check (public.pode_ver(portal_id));
drop policy if exists pmi_mudar on public.plano_mensal_itens;
create policy pmi_mudar on public.plano_mensal_itens for update using (public.pode_ver(portal_id)) with check (public.pode_ver(portal_id));
drop policy if exists pmi_apagar on public.plano_mensal_itens;
create policy pmi_apagar on public.plano_mensal_itens for delete using (public.is_equipe() or (public.pode_ver(portal_id) and origem = 'manual'));

-- ───── Fechamento e liberação do mês (na própria página do mês) ─────
alter table public.loja_plano_mes add column if not exists fechado_em timestamptz;
alter table public.loja_plano_mes add column if not exists fechamento jsonb;
alter table public.loja_plano_mes add column if not exists plano_liberado_por text;
alter table public.loja_plano_mes add column if not exists plano_liberado_em timestamptz;

-- Mês fechado é somente leitura: só as funções abaixo (decidir) mexem nele.
create or replace function public.plano_mensal_trava() returns trigger language plpgsql as $$
declare v_mes text := coalesce(new.mes, old.mes); v_portal uuid := coalesce(new.portal_id, old.portal_id);
begin
  if coalesce(current_setting('plano_mensal.decidindo', true), '') = 'sim' then return coalesce(new, old); end if;
  if exists (select 1 from public.loja_plano_mes m where m.portal_id = v_portal and m.mes = v_mes and m.fechado_em is not null) then
    raise exception 'Este mês já fechou e fica somente leitura. Decida os itens pendentes no mês aberto.';
  end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return coalesce(new, old);
end $$;
drop trigger if exists plano_mensal_trava on public.plano_mensal_itens;
create trigger plano_mensal_trava before insert or update or delete on public.plano_mensal_itens
  for each row execute function public.plano_mensal_trava();

-- Mês aberto agora (fuso da loja).
create or replace function public.plano_mensal_mes_atual() returns text language sql stable as $$
  select to_char((now() at time zone 'America/Recife')::date, 'YYYY-MM');
$$;

-- Frente provável de um texto do plano antigo (a equipe confere na tela; sem palavra-chave fica sem frente).
create or replace function public.plano_mensal_frente(t text) returns text language sql immutable as $$
  select case
    when t ~* '(estoque|compra|giro|queima|liquida|vitrine|exposi|pe[cç]as paradas|curva|fornecedor|marca[s]? )' then 'estoque'
    when t ~* '(cliente|carteira|crm|p[oó]s-venda|credi[aá]rio|aniversari|vip|cobran|lista de transmiss|resgate)' then 'clientes'
    when t ~* '(equipe|time|vendedor|feedback|reuni[aã]o|papel|fun[cç][aã]o|contrat|treina|checklist|norma|premia|meta de cada|escala)' then 'pessoas'
    when t ~* '(instagram|post|conte[uú]do|stories|reels|perfil|feed|bio|destaque|campanha|carrossel|grava)' then 'conteudo'
    else null end;
$$;

-- Fecha o mês: resumo (feito × não feito) e o que ficou aberto vira decisão pendente. O resultado contra a meta
-- a tela calcula da mesma fonte do Resultado do mês (caixa + meta do loja_plano_mes), para não ter dois números.
create or replace function public.plano_mensal_fechar(p_portal uuid, p_mes text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not (public.is_equipe() or auth.uid() is null) then raise exception 'Só a equipe fecha o mês.'; end if;
  if p_mes >= public.plano_mensal_mes_atual() then raise exception 'Só fecha mês que já acabou.'; end if;
  if exists (select 1 from loja_plano_mes where portal_id = p_portal and mes = p_mes and fechado_em is not null) then
    return (select fechamento from loja_plano_mes where portal_id = p_portal and mes = p_mes);
  end if;
  perform set_config('plano_mensal.decidindo', 'sim', true);
  select jsonb_build_object(
    'feitos', count(*) filter (where status = 'feito'),
    'nao_feitos', count(*) filter (where status in ('aberto', 'decidir')),
    'encerrados', count(*) filter (where status = 'encerrado'),
    'total', count(*)) into r
  from plano_mensal_itens where portal_id = p_portal and mes = p_mes;
  update plano_mensal_itens set status = 'decidir' where portal_id = p_portal and mes = p_mes and status = 'aberto';
  insert into loja_plano_mes (portal_id, mes, dados, status, fechado_em, fechamento)
    values (p_portal, p_mes, '{}'::jsonb, 'rascunho', now(), r)
    on conflict (portal_id, mes) do update set fechado_em = now(), fechamento = r;
  perform set_config('plano_mensal.decidindo', '', true);
  return r;
end $$;

-- Decide um item pendente: reagendar (mesmo texto), mudar (texto novo) ou encerrar.
-- Item de mês fechado: nasce UM item novo no mês aberto (veio_de é único: nunca duplica).
-- Item pendente do próprio mês aberto (ex.: o que veio do plano 2026): vira tarefa ali mesmo.
create or replace function public.plano_mensal_decidir(p_item uuid, p_decisao text, p_texto text default null,
  p_prazo date default null, p_responsavel text default null, p_obs text default null, p_quem text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare i plano_mensal_itens; aberto text := public.plano_mensal_mes_atual(); novo uuid;
begin
  select * into i from plano_mensal_itens where id = p_item;
  if not found then raise exception 'Item não encontrado.'; end if;
  if not (public.pode_ver(i.portal_id) or auth.uid() is null) then raise exception 'Sem acesso a esta loja.'; end if;
  if i.status <> 'decidir' then raise exception 'Este item já foi decidido.'; end if;
  if p_decisao not in ('reagendar', 'mudar', 'encerrar') then raise exception 'Decisão inválida.'; end if;
  if p_decisao = 'mudar' and coalesce(trim(p_texto), '') = '' then raise exception 'Escreva como a tarefa fica.'; end if;
  perform set_config('plano_mensal.decidindo', 'sim', true);
  if p_decisao = 'encerrar' then
    update plano_mensal_itens set status = 'encerrado', decisao_obs = p_obs, decidido_por = p_quem, decidido_em = now() where id = p_item;
  elsif i.mes >= aberto then
    update plano_mensal_itens set status = 'aberto', texto = coalesce(nullif(trim(p_texto), ''), texto),
      prazo = coalesce(p_prazo, prazo), responsavel = coalesce(p_responsavel, responsavel),
      decisao_obs = p_obs, decidido_por = p_quem, decidido_em = now() where id = p_item;
    novo := p_item;
  else
    insert into plano_mensal_itens (portal_id, mes, frente, tipo, texto, responsavel, prazo, ordem, origem, veio_de, criado_por)
      values (i.portal_id, aberto, i.frente, i.tipo, coalesce(nullif(trim(p_texto), ''), i.texto), coalesce(p_responsavel, i.responsavel),
        p_prazo, i.ordem, 'decisao', i.id, p_quem) returning id into novo;
    update plano_mensal_itens set status = case when p_decisao = 'mudar' then 'mudado' else 'reagendado' end,
      decisao_obs = p_obs, decidido_por = p_quem, decidido_em = now() where id = p_item;
  end if;
  perform set_config('plano_mensal.decidindo', '', true);
  return novo;
end $$;

-- Checklist de "plano do mês montado" (liberação operacional da Claudia, padrão do Bloco 9).
create or replace function public.plano_mensal_checklist(p_portal uuid, p_mes text) returns jsonb
language sql stable security definer set search_path = public as $$
  with it as (select * from plano_mensal_itens where portal_id = p_portal and mes = p_mes and status in ('aberto', 'feito'))
  select jsonb_build_array(
    jsonb_build_object('chave', 'foco', 'texto', 'Foco vindo do Contrato de Foco',
      'ok', exists (select 1 from fichas where portal_id = p_portal and coalesce(foco_curto, resultado_n1) is not null)),
    jsonb_build_object('chave', 'meta', 'texto', 'Meta do mês no plano do mês',
      'ok', exists (select 1 from loja_plano_mes where portal_id = p_portal and mes = p_mes and (dados ? 'canais' or (dados->>'base') is not null))),
    jsonb_build_object('chave', 'frentes', 'texto', 'Pelo menos um marco ou tarefa em cada uma das 4 frentes',
      'ok', (select count(distinct frente) from it where frente is not null) = 4),
    jsonb_build_object('chave', 'donos', 'texto', 'Todo item com responsável e prazo',
      'ok', exists (select 1 from it) and not exists (select 1 from it where status = 'aberto' and (coalesce(responsavel, '') = '' or prazo is null))),
    jsonb_build_object('chave', 'sem_frente', 'texto', 'Nenhum item sem frente',
      'ok', not exists (select 1 from it where frente is null)),
    jsonb_build_object('chave', 'decisoes', 'texto', 'Nenhuma decisão pendente dos meses anteriores',
      'ok', not exists (select 1 from plano_mensal_itens where portal_id = p_portal and mes <= p_mes and status = 'decidir'))
  );
$$;

create or replace function public.plano_mensal_liberar(p_portal uuid, p_mes text, p_quem text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_equipe() then raise exception 'Só a equipe libera o plano do mês.'; end if;
  if exists (select 1 from jsonb_array_elements(public.plano_mensal_checklist(p_portal, p_mes)) c where not (c->>'ok')::boolean) then
    raise exception 'O checklist do plano do mês ainda não está completo.';
  end if;
  insert into loja_plano_mes (portal_id, mes, dados, status, plano_liberado_por, plano_liberado_em)
    values (p_portal, p_mes, '{}'::jsonb, 'rascunho', p_quem, now())
    on conflict (portal_id, mes) do update set plano_liberado_por = p_quem, plano_liberado_em = now();
end $$;

-- ───── Migração do plano 2026 ─────
-- Bloco da jornada em andamento numa data (mesma conta de hub/lib/periodo-plano.ts: começo no dia 1 = meses
-- do calendário; outro dia = blocos de 30 dias). Null quando a loja não tem data de início.
create or replace function public.plano_mensal_bloco(p_base date, p_dia date) returns int language sql immutable as $$
  select case when p_base is null then null
    when extract(day from p_base) = 1 then ((extract(year from p_dia) - extract(year from p_base)) * 12 + extract(month from p_dia) - extract(month from p_base))::int + 1
    else floor((p_dia - p_base) / 30.0)::int + 1 end;
$$;

-- Relatório (não grava nada): por loja, o bloco em andamento na virada, o que vem e o que fica no histórico.
create or replace function public.plano_mensal_relatorio(p_virada date default '2027-01-01')
returns table (portal_id uuid, loja text, inicio_plano date, meses_plano int, bloco int, situacao text,
  trazidos int, decisoes int, historico int, feitos int, meta_virada boolean, foco boolean)
language sql stable security definer set search_path = public as $$
  with p as (
    select po.id, po.loja, coalesce(po.plano_inicio, po.inicio) base,
      greatest(coalesce(po.plano_meses, 3), coalesce((select max(mes) from plano_itens i where i.portal_id = po.id), 0)) n
    from portais po where po.ativo),
  b as (select p.*, plano_mensal_bloco(p.base, p_virada) m from p)
  select b.id, b.loja, b.base, b.n, b.m,
    case when not exists (select 1 from plano_itens i where i.portal_id = b.id) then 'sem plano 2026'
      when b.base is null then 'sem data de início'
      when b.m > b.n then 'plano 2026 já terminou'
      else 'bloco ' || b.m || ' em andamento' end,
    (select count(*)::int from plano_itens i where i.portal_id = b.id and i.mes = b.m and not i.feito),
    (select count(*)::int from plano_itens i where i.portal_id = b.id and not i.feito and (b.m is null or i.mes <> b.m)),
    (select count(*)::int from plano_itens i where i.portal_id = b.id),
    (select count(*)::int from plano_itens i where i.portal_id = b.id and i.feito),
    exists (select 1 from loja_plano_mes l where l.portal_id = b.id and l.mes = to_char(p_virada, 'YYYY-MM')),
    exists (select 1 from fichas f where f.portal_id = b.id and coalesce(f.foco_curto, f.resultado_n1) is not null)
  from b where public.is_equipe() or auth.uid() is null order by b.loja;
$$;

-- Duas tarefas parecidas: o mesmo começo de texto (sem datas e números), com pelo menos 20 letras em comum.
create or replace function public.plano_mensal_parecidos(a text, b text) returns boolean language sql immutable as $$
  with n as (select left(trim(regexp_replace(lower(a), '[0-9/]+', '', 'g')), 60) x, left(trim(regexp_replace(lower(b), '[0-9/]+', '', 'g')), 60) y)
  select least(length(x), length(y)) >= 20 and (starts_with(x, left(y, least(length(x), length(y)))) ) from n;
$$;

-- Aplica a migração de uma loja (só depois da aprovação da Camilla). Idempotente: cada tarefa vem uma vez só.
-- Bloco em andamento: tarefas abertas chegam como tarefa ("vindo do plano anterior"), com o título do mês como marco.
-- Abertas de blocos anteriores (e de plano já terminado ou sem data): chegam como decisão pendente.
create or replace function public.plano_mensal_migrar(p_portal uuid, p_virada date default '2027-01-01') returns jsonb
language plpgsql security definer set search_path = public as $$
declare po portais; m int; mes_v text := to_char(p_virada, 'YYYY-MM'); titulo text; n_t int; n_d int; n_m int := 0;
begin
  if not (public.is_equipe() or auth.uid() is null) then raise exception 'Só a equipe migra.'; end if;
  select * into po from portais where id = p_portal;
  m := plano_mensal_bloco(coalesce(po.plano_inicio, po.inicio), p_virada);
  -- O título do bloco ("Correção: … · Impulsionador: …") vira os marcos do mês; a meta escrita entre parênteses
  -- sai do texto, porque a meta mora no plano do mês (loja_plano_mes).
  titulo := nullif(trim(regexp_replace(regexp_replace(coalesce(po.plano_titulos ->> (m::text), ''), '\s*\(meta [^)]*\)', '', 'gi'),
    '^(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s*·\s*', '', 'i')), '');
  if titulo is not null and not exists (select 1 from plano_mensal_itens where portal_id = p_portal and mes = mes_v and tipo = 'marco' and origem = 'plano_2026') then
    insert into plano_mensal_itens (portal_id, mes, frente, tipo, texto, ordem, origem, vindo_do_plano_anterior, criado_por)
      select p_portal, mes_v, plano_mensal_frente(t), 'marco', t, k, 'plano_2026', true, 'migração'
      from (select trim(x) t, k from unnest(string_to_array(titulo, ' · ')) with ordinality as u(x, k)) z where t <> '';
    get diagnostics n_m = row_count;
  end if;
  -- Decisão que repete uma tarefa que já veio do bloco atual (mesmo texto, sem as datas) chega com o aviso.
  insert into plano_mensal_itens (portal_id, mes, frente, tipo, texto, ordem, status, origem, vindo_do_plano_anterior, ref_plano_item, bloco_2026, decisao_obs, criado_por)
    select p_portal, mes_v, plano_mensal_frente(i.texto), 'tarefa', i.texto, i.ordem,
      case when i.mes = m then 'aberto' else 'decidir' end, 'plano_2026', true, i.id, i.mes,
      case when i.mes is distinct from m and exists (select 1 from plano_itens a where a.portal_id = p_portal and a.mes = m and not a.feito
        and plano_mensal_parecidos(a.texto, i.texto)) then 'Parece repetir uma tarefa que já veio para este mês' end,
      'migração'
    from plano_itens i where i.portal_id = p_portal and not i.feito
      and not exists (select 1 from plano_mensal_itens x where x.ref_plano_item = i.id)
    order by i.mes, i.ordem;
  select count(*) filter (where status = 'aberto'), count(*) filter (where status = 'decidir') into n_t, n_d
    from plano_mensal_itens where portal_id = p_portal and mes = mes_v and origem = 'plano_2026' and tipo = 'tarefa';
  return jsonb_build_object('bloco', m, 'marcos', n_m, 'tarefas', n_t, 'decisoes', n_d);
end $$;

-- Virada do mês (cron do dia 1): fecha o mês anterior de cada loja que já está no Plano Mensal.
-- Enquanto a chave estiver desligada, só as lojas de teste.
create or replace function public.plano_mensal_virar() returns int
language plpgsql security definer set search_path = public as $$
declare cfg jsonb; ant text := to_char(((now() at time zone 'America/Recife')::date - interval '1 month'), 'YYYY-MM'); r record; n int := 0;
begin
  if not (public.is_equipe() or auth.uid() is null) then raise exception 'Só a equipe vira o mês.'; end if;
  select valor into cfg from hub_config where chave = 'plano_mensal';
  for r in select distinct i.portal_id from plano_mensal_itens i
    where i.mes = ant and (coalesce((cfg->>'ligado')::boolean, false) or (cfg->'lojas_teste') ? i.portal_id::text)
      and not exists (select 1 from loja_plano_mes m where m.portal_id = i.portal_id and m.mes = ant and m.fechado_em is not null)
  loop perform plano_mensal_fechar(r.portal_id, ant); n := n + 1; end loop;
  return n;
end $$;
-- Agendar só quando a chave for ligada (com o ok da Mila):
-- select cron.schedule('plano-mensal-virar', '0 6 1 * *', 'select public.plano_mensal_virar()');  -- 03h de Recife

-- Chave geral: desligada. lojas_teste = portais que já veem o Plano Mensal antes da virada.
insert into public.hub_config (chave, valor) values ('plano_mensal', '{"ligado": false, "lojas_teste": ["00000000-0000-0000-0000-00000000beef"]}'::jsonb)
  on conflict (chave) do nothing;

-- auth.uid() nulo = SQL direto da equipe (MCP/cron). Por isso as funções não ficam abertas ao público nem ao anon.
revoke execute on function public.plano_mensal_fechar(uuid, text), public.plano_mensal_decidir(uuid, text, text, date, text, text, text),
  public.plano_mensal_checklist(uuid, text), public.plano_mensal_liberar(uuid, text, text),
  public.plano_mensal_relatorio(date), public.plano_mensal_migrar(uuid, date), public.plano_mensal_virar() from public, anon;
grant execute on function public.plano_mensal_fechar(uuid, text), public.plano_mensal_decidir(uuid, text, text, date, text, text, text),
  public.plano_mensal_checklist(uuid, text), public.plano_mensal_liberar(uuid, text, text),
  public.plano_mensal_relatorio(date), public.plano_mensal_migrar(uuid, date), public.plano_mensal_mes_atual() to authenticated;
