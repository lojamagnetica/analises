-- Diagnóstico, padrão novo (pedido da Mila em 18/12/2026): painel de base, geração por paradas sem clique de partida,
-- guia de reunião em 10 seções, conferências bloqueantes, liberação e jornada.
-- Tudo o que dispara sozinho (ler cada arquivo que chega, gerar a próxima parada, a jornada da liberação) fica atrás
-- de chaves em hub_config ('diagnostico_auto'), DESLIGADAS até a Mila ver e dar o ok:
--   {"ligado": false}        geração automática das paradas e jornada da liberação
--   {"ler_arquivos": false}  conferir cada arquivo que a loja manda na hora em que chega
set lock_timeout = '8s';

-- ───── O que a preparação guarda a mais ─────
alter table public.diagnostico_preparo
  add column if not exists guia jsonb,                                         -- o guia da reunião (10 seções)
  add column if not exists conferencia jsonb not null default '{}'::jsonb,      -- {parada: {em, bloqueios, semLastro, decisoes}}
  add column if not exists notas_conferir jsonb not null default '[]'::jsonb,   -- notas "para conferir" da equipe: [{id, texto, por, em, resolvida_em, decisao}]
  add column if not exists base jsonb,                                         -- o painel de base (último cálculo)
  add column if not exists base_completa_em timestamptz;                       -- quando a base ficou completa

-- ───── Cada arquivo conferido pelo conteúdo (Parte A) ─────
create table if not exists public.diagnostico_arquivos (
  arquivo text primary key,                     -- caminho no bucket relatorios (<portal>/<nome>)
  portal_id uuid not null references public.portais(id) on delete cascade,
  estado text not null default 'lendo' check (estado in ('lendo', 'lido', 'erro')),
  duplicado_de text,                            -- cópia de outro arquivo já enviado: nunca entra em soma
  insumo text,                                  -- vendas | vendas_produto | estoque | crediario | clientes | formulario | instagram | contrato | outro
  meses text[],                                 -- meses de vendas cobertos por completo (AAAA-MM)
  tem_produto boolean,
  campos_ok boolean,
  legivel boolean,
  cortado boolean,
  motivo text,
  resumo text,
  lido_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists diagnostico_arquivos_portal on public.diagnostico_arquivos (portal_id);
alter table public.diagnostico_arquivos enable row level security;
drop policy if exists diagnostico_arquivos_equipe on public.diagnostico_arquivos;
create policy diagnostico_arquivos_equipe on public.diagnostico_arquivos for all to authenticated using (public.is_equipe()) with check (public.is_equipe());

-- ───── A classificação da Claudia para cada insumo que falta (Parte A4) ─────
create table if not exists public.diagnostico_base (
  portal_id uuid not null references public.portais(id) on delete cascade,
  insumo text not null check (insumo in ('vendas', 'vendas_produto', 'estoque', 'crediario', 'clientes', 'formulario', 'transcricoes', 'instagram')),
  estado text check (estado in ('nao_tem', 'verificar')),   -- null = segue a leitura dos arquivos
  acao text check (acao in ('pedir', 'nao_tem', 'verificar')),
  alternativa text,                                          -- "não tem": a alternativa combinada
  pedido text,                                               -- o pedido exato para a loja
  nota text,
  por text,
  em timestamptz not null default now(),
  primary key (portal_id, insumo)
);
alter table public.diagnostico_base enable row level security;
drop policy if exists diagnostico_base_equipe on public.diagnostico_base;
create policy diagnostico_base_equipe on public.diagnostico_base for all to authenticated using (public.is_equipe()) with check (public.is_equipe());

-- ───── As chaves (desligadas) ─────
insert into public.hub_config (chave, valor) values ('diagnostico_auto', '{"ligado": false, "ler_arquivos": false, "conferencia": "observar"}'::jsonb)
on conflict (chave) do nothing;
create or replace function public.diagnostico_auto(chave text default 'ligado') returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (valor->>chave)::boolean from hub_config where hub_config.chave = 'diagnostico_auto'), false)
$$;

-- Chama uma função do Hub com a chave interna (a mesma do agente do Diagnóstico).
create or replace function public.diagnostico_chamar(fn text, corpo jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/' || fn,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select valor from chaves_internas where nome = 'anon'),
      'x-hub-interno', (select valor from chaves_internas where nome = 'diagnostico')),
    body := corpo, timeout_milliseconds := 10000);
end $$;
revoke execute on function public.diagnostico_chamar(text, jsonb) from public, anon, authenticated;

-- ───── A cada arquivo que chega na pasta da loja: conferir o conteúdo (chave ler_arquivos) ─────
create or replace function public.diagnostico_arquivo_recebido() returns trigger
language plpgsql security definer set search_path = public, storage as $$
declare p uuid;
begin
  if new.bucket_id = 'relatorios' and new.name ~ '^[0-9a-f-]{36}/[^/_][^/]*$' and new.name !~* '\.txt$'
     and public.diagnostico_auto('ler_arquivos') then
    p := split_part(new.name, '/', 1)::uuid;
    if exists (select 1 from portais where id = p) then
      insert into diagnostico_arquivos (arquivo, portal_id, estado) values (new.name, p, 'lendo')
      on conflict (arquivo) do update set estado = 'lendo';
      perform public.diagnostico_chamar('diagnostico-base', jsonb_build_object('arquivo', new.name));
    end if;
  end if;
  return new;
exception when others then
  raise warning 'diagnostico_arquivo_recebido: %', sqlerrm;
  return new;
end $$;
drop trigger if exists diagnostico_arquivo_recebido on storage.objects;
create trigger diagnostico_arquivo_recebido after insert on storage.objects for each row execute function public.diagnostico_arquivo_recebido();

-- Arquivo apagado: sai do painel; as cópias dele voltam a ser conferidas (uma delas vira o original).
create or replace function public.diagnostico_arquivo_apagado() returns trigger
language plpgsql security definer set search_path = public, storage as $$
declare r record;
begin
  if old.bucket_id = 'relatorios' and exists (select 1 from diagnostico_arquivos where arquivo = old.name) then
    delete from diagnostico_arquivos where arquivo = old.name;
    for r in select arquivo from diagnostico_arquivos where duplicado_de = old.name loop
      update diagnostico_arquivos set estado = 'lendo', duplicado_de = null where arquivo = r.arquivo;
      perform public.diagnostico_chamar('diagnostico-base', jsonb_build_object('arquivo', r.arquivo));
    end loop;
    perform public.diagnostico_chamar('diagnostico-base', jsonb_build_object('portal_id', split_part(old.name, '/', 1)));
  end if;
  return old;
exception when others then
  raise warning 'diagnostico_arquivo_apagado: %', sqlerrm;
  return old;
end $$;
drop trigger if exists diagnostico_arquivo_apagado on storage.objects;
create trigger diagnostico_arquivo_apagado after delete on storage.objects for each row execute function public.diagnostico_arquivo_apagado();

-- ───── Geração por paradas, sem clique de partida (Parte B, chave ligado) ─────
-- Base completa → Raio-X; Camilla escolheu → perguntas; respostas registradas → solução e guia.
create or replace function public.diagnostico_proxima() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  f text[] := coalesce(new.fila, '{}');
  velho record;
begin
  if not public.diagnostico_auto('ligado') then return new; end if;
  if tg_op = 'UPDATE' then velho := old; end if;
  -- Base completa pela primeira vez e ainda sem Raio-X.
  if new.base_completa_em is not null and (tg_op = 'INSERT' or velho.base_completa_em is null)
     and new.raiox is null and not ('raiox' = any (f)) then
    f := f || 'raiox'::text;
  end if;
  -- A Camilla escolheu (ou trocou) o gargalo e a alavanca: as perguntas do gargalo.
  -- (Perguntas já liberadas para a Claudia não são refeitas.)
  if tg_op = 'UPDATE' and new.escolha is not null and new.escolha is distinct from velho.escolha
     and not coalesce(new.perguntas_liberadas, false) and not ('perguntas' = any (f)) then
    f := f || 'perguntas'::text;
  end if;
  -- As respostas da loja foram registradas no Hub: solução e guia, a partir do Raio-X e dos ajustes dela.
  -- (Só a primeira vez: guia já feito não é regravado; para refazer, a Camilla pede com os ajustes.)
  if tg_op = 'UPDATE' and new.guia is null and coalesce(trim(new.respostas), '') <> ''
     and coalesce(trim(new.respostas), '') is distinct from coalesce(trim(velho.respostas), '') then
    if not ('solucao' = any (f)) then f := f || 'solucao'::text; end if;
    if not ('guia' = any (f)) then f := f || 'guia'::text; end if;
  end if;
  new.fila := f;
  return new;
end $$;
drop trigger if exists diagnostico_proxima on public.diagnostico_preparo;
create trigger diagnostico_proxima before insert or update on public.diagnostico_preparo
  for each row execute function public.diagnostico_proxima();

-- Com a geração automática ligada, o Raio-X sai da base completa (não mais do "mandou os dados").
create or replace function public.diagnostico_raiox_auto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.diagnostico_auto('ligado') then return new; end if;
  if new.dados_enviados_em is not null and (tg_op = 'INSERT' or old.dados_enviados_em is null) then
    insert into diagnostico_preparo (portal_id, fila) values (new.portal_id, '{raiox}')
    on conflict (portal_id) do update set fila = '{raiox}'
      where diagnostico_preparo.raiox is null and cardinality(diagnostico_preparo.fila) = 0;
  end if;
  return new;
end $$;

-- A fila (0241) agora também para no bloqueio da conferência e espera a Camilla decidir os números segurados.
create or replace function public.diagnostico_seguir() returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  prox text;
  inicio timestamptz;
begin
  for r in
    select portal_id, agente, escolha, fila, fila_em, fila_atual from diagnostico_preparo
    where cardinality(fila) > 0 or (fila_atual is not null and fila_em is not null)
  loop
    if r.agente->>'estado' = 'trabalhando' then continue; end if;
    if r.agente->>'estado' in ('erro', 'bloqueado') and r.fila_em is not null and (r.agente->>'inicio')::timestamptz >= r.fila_em then
      update diagnostico_preparo set fila = '{}', fila_atual = null, fila_em = null where portal_id = r.portal_id;
      continue;
    end if;
    -- Parada segurada (números sem fonte): a próxima só sai depois que a Camilla decidir cada número.
    if coalesce((r.agente->>'segurada')::int, 0) > 0 and r.fila_atual is not null and r.agente->>'parada' = r.fila_atual then continue; end if;
    inicio := nullif(r.agente->>'inicio', '')::timestamptz;
    if r.fila_em is not null and r.fila_atual is not null and (inicio is null or inicio < r.fila_em) then
      if r.fila_em > now() - interval '5 minutes' then continue; end if;
      prox := r.fila_atual;
      update diagnostico_preparo set fila_em = now() where portal_id = r.portal_id;
    else
      if cardinality(r.fila) = 0 then
        update diagnostico_preparo set fila_atual = null, fila_em = null where portal_id = r.portal_id;
        continue;
      end if;
      prox := r.fila[1];
      if prox not in ('raiox', 'mercado') and r.escolha is null then continue; end if;
      update diagnostico_preparo set fila = r.fila[2:], fila_atual = prox, fila_em = now() where portal_id = r.portal_id;
    end if;
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/diagnostico-agente',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select valor from chaves_internas where nome = 'anon'),
        'x-hub-interno', (select valor from chaves_internas where nome = 'diagnostico')),
      body := jsonb_build_object('portal_id', r.portal_id, 'parada', prox),
      timeout_milliseconds := 10000);
  end loop;
end $$;
revoke execute on function public.diagnostico_seguir() from public, anon, authenticated;

-- ───── Conferências que seguram a liberação (Parte D5) ─────
-- Quantos pontos ainda esperam a decisão da Camilla: números sem fonte do guia, bloqueios e notas "para conferir".
create or replace function public.diagnostico_pendentes(p uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((
    -- Conferência só observando (diagnostico_auto.conferencia <> 'bloquear'): não segura a liberação; as notas seguram sempre.
    select case when coalesce((conferencia->'guia'->>'observado')::boolean, false) then 0 else
             (select count(*) from jsonb_array_elements(coalesce(conferencia->'guia'->'semLastro', '[]'::jsonb)) e
               where not coalesce(conferencia->'guia'->'decisoes', '{}'::jsonb) ? (e->>'valor'))
           + jsonb_array_length(coalesce(conferencia->'guia'->'bloqueios', '[]'::jsonb)) end
         + (select count(*) from jsonb_array_elements(notas_conferir) n where n->>'resolvida_em' is null)
    from diagnostico_preparo where portal_id = p), 0)::int
$$;
grant execute on function public.diagnostico_pendentes(uuid) to authenticated;

create or replace function public.diagnostico_segura_liberacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.status = 'liberada' and old.status is distinct from 'liberada' and new.loja = '' then
    n := public.diagnostico_pendentes(new.portal_id);
    if n > 0 then
      raise exception 'Antes de liberar, a Camilla precisa decidir % ponto(s) para conferir na preparação do Diagnóstico desta loja.', n;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists diagnostico_segura_liberacao on public.loja_diagnostico;
create trigger diagnostico_segura_liberacao before update of status on public.loja_diagnostico
  for each row execute function public.diagnostico_segura_liberacao();

-- ───── Liberou → a jornada dispara sozinha (Parte E, chave ligado) ─────
create or replace function public.diagnostico_liberado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'liberada' and old.status is distinct from 'liberada' and new.loja = '' and public.diagnostico_auto('ligado') then
    perform public.diagnostico_chamar('diagnostico-base', jsonb_build_object('portal_id', new.portal_id, 'jornada', true));
    update diagnostico_preparo set fila = array_append(fila, 'plano')
      where portal_id = new.portal_id and plano is null and not ('plano' = any (fila));
  end if;
  return new;
exception when others then
  raise warning 'diagnostico_liberado: %', sqlerrm;
  return new;
end $$;
drop trigger if exists diagnostico_liberado on public.loja_diagnostico;
create trigger diagnostico_liberado after update of status on public.loja_diagnostico
  for each row execute function public.diagnostico_liberado();
