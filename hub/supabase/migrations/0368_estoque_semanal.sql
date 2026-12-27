-- Verificação semanal do estoque (segunda, 6h de Recife) e a fila que ela usa, aprovadas pela Camilla em 27/12/2026.
-- Só o que mudou: relatório que chegou desde a última rodada é lido por código, um por vez; o Diagnóstico do estoque só é
-- refeito onde o resumo calculado mudou (relatório novo ou vendas novas). Mesmo conteúdo já lido (hash) é ignorado.
-- Falhou: registra e para naquela loja; nada tenta de novo sozinho. O teto é conferido antes de cada chamada de IA.
set lock_timeout = '8s';

create table if not exists public.estoque_rodadas (
  rodada text primary key, so_novas boolean not null default false,
  comecou timestamptz not null default now(), terminou timestamptz, resumo jsonb
);
create table if not exists public.estoque_rodada_itens (
  id bigint generated always as identity primary key,
  rodada text not null references public.estoque_rodadas(rodada),
  portal_id uuid not null references public.portais(id) on delete cascade,
  etapa text not null check (etapa in ('ler', 'conferir', 'diagnosticar')),
  arquivo text, extracao_id uuid references public.estoque_extracoes(id) on delete cascade,
  status text not null default 'esperando' check (status in ('esperando', 'andando', 'feito', 'parou')),
  motivo text, comecou timestamptz, terminou timestamptz
);
create unique index if not exists estoque_rodada_itens_um on public.estoque_rodada_itens (rodada, etapa, coalesce(arquivo, extracao_id::text));
alter table public.estoque_rodadas enable row level security;
alter table public.estoque_rodada_itens enable row level security;
drop policy if exists estoque_rodadas_equipe on public.estoque_rodadas;
create policy estoque_rodadas_equipe on public.estoque_rodadas for select to authenticated using (public.is_equipe());
drop policy if exists estoque_rodada_itens_equipe on public.estoque_rodada_itens;
create policy estoque_rodada_itens_equipe on public.estoque_rodada_itens for select to authenticated using (public.is_equipe());
revoke all on public.estoque_rodadas, public.estoque_rodada_itens from anon;
revoke insert, update, delete, truncate on public.estoque_rodadas, public.estoque_rodada_itens from authenticated;

-- PDF cortado em partes é um relatório só: a extração fica no nome sem "_parteNN.pdf".
create or replace function public.estoque_arquivo_base(p text) returns text
language sql immutable set search_path = public as $$ select regexp_replace(p, '_parte\d+\.pdf$', '', 'i') $$;

create or replace function public.estoque_chamar(p_funcao text, p_corpo jsonb) returns void
language plpgsql security definer set search_path = public, net, vault as $$
declare chave text;
begin
  select decrypted_secret into chave from vault.decrypted_secrets where name = 'aviso_chave';
  if chave is null then raise exception 'sem a chave de aviso'; end if;
  perform net.http_post(url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/' || p_funcao,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', chave), body := p_corpo, timeout_milliseconds := 60000);
end $$;

-- Começa a rodada da semana: a lista do que chegou desde a anterior. Rodar duas vezes no mesmo dia não repete nada.
create or replace function public.estoque_semanal_iniciar() returns text
language plpgsql security definer set search_path = public, storage as $$
declare cfg jsonb; r text := 'semana-' || to_char(now() at time zone 'America/Recife', 'YYYY-MM-DD'); desde timestamptz;
begin
  select valor into cfg from hub_config where chave = 'estoque_regra_unica';
  if not coalesce((cfg->>'semanal')::boolean, false) then return 'desligada'; end if;
  insert into estoque_rodadas (rodada) values (r) on conflict do nothing;
  if not found then return 'já começou'; end if;
  desde := coalesce((cfg->>'semanal_desde')::timestamptz, now() - interval '7 days');
  insert into estoque_rodada_itens (rodada, portal_id, etapa, arquivo)
  select r, p.id, 'ler', o.name
  from storage.objects o join portais p on p.id::text = split_part(o.name, '/', 1) and p.ativo
  where o.bucket_id = 'relatorios' and o.created_at > desde
    and (o.name ~ '/gestao/.+/estoque_linha__' or o.name ~ '^[^/]+/\d{13}-estoque__')
    and o.name !~ '__lista(_parte\d+)?\.' and (o.name !~* '_parte\d+\.pdf$' or o.name ~* '_parte0*1\.pdf$')
    and estoque_regra_vale(p.id)
    and not exists (select 1 from estoque_extracoes e where e.arquivo = estoque_arquivo_base(o.name))
  order by o.created_at;
  update hub_config set valor = valor || jsonb_build_object('semanal_desde', now()) where chave = 'estoque_regra_unica';
  return r;
end $$;

-- Um passo por minuto, uma coisa por vez: ler tudo, depois ver o que mudou, depois o Diagnóstico.
create or replace function public.estoque_rodada_andar() returns text
language plpgsql security definer set search_path = public as $$
declare rd estoque_rodadas; i estoque_rodada_itens; x estoque_extracoes; novo jsonb; k int; lista text; equipe uuid[]; gasto numeric; txt text;
begin
  select * into rd from estoque_rodadas where terminou is null order by comecou limit 1;
  if rd.rodada is null then return null; end if;
  if not pg_try_advisory_xact_lock(hashtext('estoque_rodada_andar')) then return 'ocupada'; end if;

  -- O que está andando: terminou, espera ou parou no meio.
  select * into i from estoque_rodada_itens where rodada = rd.rodada and status = 'andando' order by id limit 1;
  if i.id is not null then
    if i.etapa = 'ler' then
      select * into x from estoque_extracoes where arquivo = estoque_arquivo_base(i.arquivo);
      if x.id is null then
        if i.comecou > now() - interval '3 minutes' then return 'lendo'; end if;
        update estoque_rodada_itens set status = 'parou', terminou = now(), motivo = 'a leitura não respondeu' where id = i.id;
      elsif x.status = 'lendo' then
        if x.atualizado_em > now() - interval '5 minutes' then return 'lendo'; end if;
        update estoque_extracoes set status = 'parcial', vigente = false, estado = null, motivo = 'a leitura parou no meio (limite do servidor)' where id = x.id;
        update estoque_rodada_itens set status = 'parou', terminou = now(), extracao_id = x.id, motivo = 'a leitura parou no meio (limite do servidor)' where id = i.id;
      else
        update estoque_rodada_itens set status = case when x.status in ('parcial', 'nao_lida') then 'parou' else 'feito' end, terminou = now(), extracao_id = x.id, motivo = coalesce(x.motivo, x.status) where id = i.id;
      end if;
    else
      select * into x from estoque_extracoes where id = i.extracao_id;
      if x.analise_status = 'teto' then
        -- Teto: para a rodada inteira e avisa.
        update estoque_rodada_itens set status = 'parou', terminou = now(), motivo = x.analise_motivo where rodada = rd.rodada and etapa = 'diagnosticar' and status in ('andando', 'esperando');
      elsif x.analise_em > i.comecou and x.analise_status in ('conferida', 'com_aviso', 'falhou') then
        update estoque_rodada_itens set status = case when x.analise_status = 'falhou' then 'parou' else 'feito' end, terminou = now(), motivo = coalesce(x.analise_motivo, x.analise_status) where id = i.id;
      elsif i.comecou > now() - interval '8 minutes' then return 'diagnosticando';
      else
        update estoque_extracoes set analise_status = 'falhou', analise_motivo = 'o Diagnóstico não respondeu' where id = x.id;
        update estoque_rodada_itens set status = 'parou', terminou = now(), motivo = 'o Diagnóstico não respondeu' where id = i.id;
      end if;
    end if;
  end if;

  -- 1) Leitura do próximo arquivo.
  select * into i from estoque_rodada_itens where rodada = rd.rodada and etapa = 'ler' and status = 'esperando' order by id limit 1;
  if i.id is not null then
    update estoque_rodada_itens set status = 'andando', comecou = now() where id = i.id;
    perform estoque_chamar('estoque-extrair', jsonb_build_object('caminho', i.arquivo, 'rodada', rd.rodada));
    return 'ler';
  end if;

  -- 2) O que mudou: leitura nova, ou o resumo refeito com as vendas novas ficou diferente. É conta do banco, sem IA.
  insert into estoque_rodada_itens (rodada, portal_id, etapa, extracao_id)
    select rd.rodada, e.portal_id, 'conferir', e.id from estoque_extracoes e join portais p on p.id = e.portal_id and p.ativo
    where e.vigente and e.resumo is not null and estoque_regra_vale(e.portal_id) and (not rd.so_novas or e.rodada = rd.rodada)
      and not exists (select 1 from estoque_rodada_itens z where z.rodada = rd.rodada and z.etapa = 'conferir')
    on conflict do nothing;
  for k in 1..3 loop
    select * into i from estoque_rodada_itens where rodada = rd.rodada and etapa = 'conferir' and status = 'esperando' order by id limit 1;
    exit when i.id is null;
    select * into x from estoque_extracoes where id = i.extracao_id;
    novo := case when x.analise_status is null then x.resumo else estoque_resumir(x.id) end;
    if x.analise_status is null or x.analise_status = 'teto' or (novo is distinct from x.resumo) then
      insert into estoque_rodada_itens (rodada, portal_id, etapa, extracao_id) values (rd.rodada, x.portal_id, 'diagnosticar', x.id) on conflict do nothing;
      update estoque_rodada_itens set status = 'feito', terminou = now(), motivo = case when x.analise_status is null then 'leitura nova' else 'mudou' end where id = i.id;
    else
      update estoque_rodada_itens set status = 'feito', terminou = now(), motivo = 'sem mudança' where id = i.id;
    end if;
  end loop;
  if exists (select 1 from estoque_rodada_itens where rodada = rd.rodada and etapa = 'conferir' and status = 'esperando') then return 'conferindo'; end if;

  -- 3) O próximo Diagnóstico (a função confere o teto antes de chamar a IA).
  select * into i from estoque_rodada_itens where rodada = rd.rodada and etapa = 'diagnosticar' and status = 'esperando' order by id limit 1;
  if i.id is not null then
    update estoque_rodada_itens set status = 'andando', comecou = now() where id = i.id;
    perform estoque_chamar('estoque-diagnosticar', jsonb_build_object('id', i.extracao_id, 'rodada', rd.rodada));
    return 'diagnosticar';
  end if;

  -- Acabou: fecha e conta para a equipe (nunca para a loja).
  gasto := round(estoque_gasto_rodada(rd.rodada), 2);
  select string_agg(p.loja || ': ' || t.motivo, '; ' order by p.loja) into lista from estoque_rodada_itens t join portais p on p.id = t.portal_id where t.rodada = rd.rodada and t.status = 'parou';
  update estoque_rodadas set terminou = now(), resumo = jsonb_build_object('gasto', gasto,
    'lidos', (select count(*) from estoque_rodada_itens where rodada = rd.rodada and etapa = 'ler' and status = 'feito'),
    'diagnosticos', (select count(*) from estoque_rodada_itens where rodada = rd.rodada and etapa = 'diagnosticar' and status = 'feito'),
    'parou', (select count(*) from estoque_rodada_itens where rodada = rd.rodada and status = 'parou')) where rodada = rd.rodada returning * into rd;
  if rd.rodada like 'semana-%' then
    txt := 'Estoque da semana: ' || (rd.resumo->>'lidos') || ' relatório(s) lido(s), ' || (rd.resumo->>'diagnosticos') || ' Diagnóstico(s) refeito(s), US$ ' || replace(to_char(gasto, 'FM990.00'), '.', ',') || '.'
      || coalesce(' Pararam: ' || lista, '');
    select array_agg(id) into equipe from perfis where papel = 'equipe' and aprova;
    perform avisar_equipe(equipe, left(txt, 480), '/empresa/custos');
  end if;
  return 'terminou';
end $$;
revoke all on function public.estoque_chamar(text, jsonb), public.estoque_semanal_iniciar(), public.estoque_rodada_andar() from public, anon, authenticated;

-- A leitura nova só entra em texto que vai para a loja (Leitura da semana, Diagnóstico) depois da ativação ("na_loja").
create or replace function public.estoque_unico(p_portal uuid, p_loja text default '') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or coalesce(is_equipe(), false)) or not estoque_regra_vale(p_portal) then return null; end if;
  select jsonb_build_object('vigentes', coalesce(jsonb_agg(to_jsonb(e) - 'estado' - 'hash' order by e.loja, e.custo desc nulls last) filter (where e.vigente), '[]'),
    'outras', coalesce(jsonb_agg(jsonb_build_object('nome', e.nome, 'loja', e.loja, 'data', e.data, 'status', e.status, 'motivo', e.motivo, 'unidade_leitura', e.unidade_leitura, 'unidades_total', e.unidades_total, 'unidades_lidas', e.unidades_lidas) order by e.data desc) filter (where not e.vigente and e.status in ('lendo','parcial','segurada','nao_lida')), '[]'),
    'na_loja', coalesce((select (valor->>'na_loja')::boolean from hub_config where chave = 'estoque_regra_unica'), false))
    into r from estoque_extracoes e where e.portal_id = p_portal and (coalesce(p_loja, '') = '' or e.loja in ('', p_loja));
  return r;
end $$;
revoke all on function public.estoque_unico(uuid, text) from public, anon;
grant execute on function public.estoque_unico(uuid, text) to authenticated, service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('estoque-semanal', '0 9 * * 1', 'select public.estoque_semanal_iniciar()');
    perform cron.schedule('estoque-rodada', '* * * * *', 'select public.estoque_rodada_andar()');
  end if;
end $$;
notify pgrst, 'reload schema';
