-- Liberações: o padrão (dez/2026). SÓ ESTRUTURA: nenhum estado é gravado aqui e nada muda na tela de nenhuma loja.
-- Uma porteira, três naturezas: assinatura (só a Camilla, fluxos próprios), operacional (a Claudia libera por checklist
-- conferido pelo Hub; a Camilla vê depois e pode recolher) e rotina (nasce pronta, nada a liberar).
-- O "Liberar tudo" (portal_entrada.livre) continua valendo até a Camilla aprovar o relatório de estados das 27 lojas.
set lock_timeout = '8s';

-- 1) Estado de cada área por loja (fica vazia até a aprovação do relatório).
create table if not exists public.loja_area_estado (
  portal_id uuid not null references public.portais(id) on delete cascade,
  area text not null,
  estado text not null check (estado in ('nao_montada', 'em_montagem', 'liberada', 'nao_se_aplica')),
  -- Por que está assim (uso real, montagem, fonte).
  evidencia text,
  -- O que falta e de quem: a falta da equipe não aparece para a loja; a da loja vira cartão com o passo exato.
  falta text,
  falta_de text check (falta_de in ('equipe', 'loja')),
  passo_loja text,
  atualizado_por uuid default auth.uid(),
  atualizado_em timestamptz not null default now(),
  primary key (portal_id, area)
);
alter table public.loja_area_estado enable row level security;
drop policy if exists area_estado_equipe_ler on public.loja_area_estado;
create policy area_estado_equipe_ler on public.loja_area_estado for select to authenticated using (public.is_equipe() or public.pode_ver(portal_id));
drop policy if exists area_estado_montar on public.loja_area_estado;
create policy area_estado_montar on public.loja_area_estado for all to authenticated using (public.pode_montar()) with check (public.pode_montar());

-- 2) Registro de toda liberação operacional (o quê, em qual loja, quando, por quem) e do recolhimento.
create table if not exists public.liberacoes_registro (
  id uuid primary key default gen_random_uuid(),
  natureza text not null default 'operacional' check (natureza in ('assinatura', 'operacional')),
  tipo text not null check (tipo in ('placar', 'campanha', 'reuniao_gestao', 'pagina', 'area')),
  item_id text not null,
  portal_id uuid references public.portais(id) on delete cascade,
  titulo text,
  checklist jsonb not null default '[]'::jsonb,
  liberado_por uuid default auth.uid(),
  liberado_por_nome text,
  liberado_em timestamptz not null default now(),
  recolhido_por uuid,
  recolhido_em timestamptz,
  motivo_recolher text
);
create index if not exists liberacoes_registro_quando on public.liberacoes_registro (liberado_em desc);
alter table public.liberacoes_registro enable row level security;
drop policy if exists liberacoes_ler on public.liberacoes_registro;
create policy liberacoes_ler on public.liberacoes_registro for select to authenticated using (public.is_equipe());
-- Escrita só pelas funções abaixo (security definer).

-- 3) Placar: o que o checklist confere e quem liberou.
alter table public.loja_ciclo
  add column if not exists numero_semana jsonb not null default '{}'::jsonb,   -- {nome, meta, unidade, valores: {"AAAA-MM-DD" (segunda): número}}
  add column if not exists metas_vendedora jsonb not null default '[]'::jsonb, -- [{pessoa, meta}]
  add column if not exists responsavel text,
  add column if not exists liberado_por uuid,
  add column if not exists liberado_em timestamptz;

-- 4) Campanha: quem liberou.
alter table public.loja_campanhas
  add column if not exists liberado_por uuid,
  add column if not exists liberado_em timestamptz;

-- 5) Checklist conferido pelo Hub: devolve a lista do que falta (vazia = pode liberar).
create or replace function public.checklist_operacional(p_tipo text, p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  falta text[] := '{}';
  c record; k record; r record;
  semanas_passadas int; seg date; sem_equipe boolean; texto text; ult int; npost int := 0; tposts text;
begin
  if not public.is_equipe() then raise exception 'Só a equipe confere o checklist.'; end if;
  if p_tipo = 'placar' then
    select * into c from loja_ciclo where portal_id = p_id::uuid;
    if not found then return jsonb_build_array('O Placar ainda não foi criado.'); end if;
    select coalesce(p.sem_equipe, false) into sem_equipe from portais p where p.id = c.portal_id;
    if c.inicio is null or coalesce(c.semanas, 0) < 1 then falta := array_append(falta, ('Início e número de semanas do ciclo.')::text); end if;
    if coalesce(nullif(trim(c.numero_semana->>'nome'), ''), '') = '' or coalesce(c.numero_semana->>'meta', '') = '' then
      falta := array_append(falta, ('O número da semana (qual número se acompanha e a meta).')::text); end if;
    if c.inicio is not null and coalesce(nullif(trim(c.numero_semana->>'nome'), ''), '') <> '' then
      semanas_passadas := least(coalesce(c.semanas, 0), greatest(0, ((current_date - c.inicio) / 7)));
      for i in 0 .. semanas_passadas - 1 loop
        seg := c.inicio + i * 7;
        if coalesce(c.numero_semana->'valores'->>seg::text, '') = '' then
          falta := array_append(falta, (format('Número da semana %s (%s) preenchido.', i + 1, to_char(seg, 'DD/MM')))::text); end if;
      end loop;
    end if;
    if not sem_equipe and jsonb_array_length(coalesce(c.metas_vendedora, '[]'::jsonb)) = 0 then falta := array_append(falta, ('Metas por vendedora.')::text); end if;
    if coalesce(trim(c.responsavel), '') = '' then falta := array_append(falta, ('Responsável definido.')::text); end if;
    if jsonb_array_length(coalesce(c.marcos, '[]'::jsonb)) = 0 then falta := array_append(falta, ('Datas-marco do ciclo.')::text); end if;
  elsif p_tipo = 'campanha' then
    select * into c from loja_campanhas where id = p_id::uuid;
    if not found then return jsonb_build_array('Campanha não encontrada.'); end if;
    if coalesce(trim(c.nome), '') = '' then falta := array_append(falta, ('Nome da campanha.')::text); end if;
    if c.inicio is null or c.fim is null then falta := array_append(falta, ('Datas de início e fim.')::text);
    elsif c.fim < c.inicio then falta := array_append(falta, ('A data de fim vem antes do início.')::text); end if;
    -- Texto sem nenhum [colchete] por preencher (link em markdown [texto](endereço) não conta).
    -- Os posts da campanha ficam em loja_posts (do início ao fim): o texto deles entra na conferência.
    -- (só o texto dos posts com o nome da campanha no tema; a pauta comum da loja no mesmo período fica fora).
    select count(*), string_agg(concat_ws(' ', lp.tema, lp.fazer, lp.roteiro), ' ') filter (where lp.tema ilike '%' || c.nome || '%') into npost, tposts
      from loja_posts lp where lp.portal_id = c.portal_id and c.inicio is not null and lp.data between c.inicio and coalesce(c.fim, c.inicio);
    texto := concat_ws(' ', c.nome, c.chamada, c.antes::text, c.dias::text, c.plano::text, tposts);
    -- [seu nome], [nome da cliente] e parecidos a vendedora completa na hora de mandar: não são falta de montagem.
    for k in select distinct m[1] as t from regexp_matches(texto, '(\[[^\]\[\n"]{1,60}\])(?!\()', 'g') as m
      where lower(m[1]) not in ('[seu nome]', '[nome]', '[nome da cliente]', '[nome dela]', '[horário de hoje]') loop
      falta := array_append(falta, (format('Preencher %s no texto.', k.t))::text);
    end loop;
    -- Passos completos: as semanas têm o foco e há posts nos dias (campanha montada) ou o plano (Planejador).
    if coalesce(c.planejada, false) then
      if c.plano is null or c.plano = '{}'::jsonb or c.plano = '[]'::jsonb then falta := array_append(falta, ('O plano da campanha (passos do Planejador).')::text); end if;
    else
      select coalesce(max((regexp_match(key, '^semana-(\d+)$'))[1]::int), 0) into ult from jsonb_object_keys(coalesce(c.dias, '{}'::jsonb)) key;
      if ult = 0 then falta := array_append(falta, ('O foco de cada semana (semana 1 em diante).')::text); end if;
      for i in 1 .. ult loop
        if coalesce(trim(c.dias->('semana-' || i)->>'destaque'), '') = '' then falta := array_append(falta, (format('O foco da semana %s.', i))::text); end if;
      end loop;
      if npost = 0 and not exists (select 1 from jsonb_each(coalesce(c.dias, '{}'::jsonb)) d where d.key ~ '^\d{4}-' and jsonb_array_length(coalesce(d.value->'itens', '[]'::jsonb)) > 0) then
        falta := array_append(falta, ('Os posts dos dias da campanha.')::text); end if;
    end if;
  elsif p_tipo = 'reuniao_gestao' then
    select * into r from loja_reunioes where id = p_id::uuid;
    if not found then return jsonb_build_array('Reunião não encontrada.'); end if;
    if r.data is null then falta := array_append(falta, ('Data da reunião.')::text); end if;
    if coalesce(r.dados->'campos', '{}'::jsonb) in ('{}'::jsonb, '[]'::jsonb, 'null'::jsonb) then falta := array_append(falta, ('O registro da reunião (campos preenchidos).')::text); end if;
  else
    raise exception 'Tipo sem checklist: %', p_tipo;
  end if;
  return to_jsonb(falta);
end $$;

-- 6) A Claudia (ou a Camilla) libera o operacional: só com o checklist completo. Fica registrado.
create or replace function public.liberar_operacional(p_tipo text, p_id text)
returns uuid language plpgsql security definer set search_path = public as $$
declare falta jsonb; reg uuid; pid uuid; tit text; nome text;
begin
  if not public.pode_montar() then raise exception 'Só a equipe que monta libera.'; end if;
  falta := public.checklist_operacional(p_tipo, p_id);
  if jsonb_array_length(falta) > 0 then raise exception 'Checklist incompleto: %', falta; end if;
  select coalesce(nullif(p.nome, ''), p.email) into nome from perfis p where p.id = auth.uid();
  if p_tipo = 'placar' then
    update loja_ciclo set liberado = true, liberado_por = auth.uid(), liberado_em = now(), updated_at = now() where portal_id = p_id::uuid returning portal_id into pid;
    tit := 'Placar dos 90 dias';
  elsif p_tipo = 'campanha' then
    update loja_campanhas set status = 'liberada', aprovada_em = current_date, liberado_por = auth.uid(), liberado_em = now(), updated_at = now()
      where id = p_id::uuid returning portal_id, nome into pid, tit;
  elsif p_tipo = 'reuniao_gestao' then
    update loja_reunioes set dados = coalesce(dados, '{}'::jsonb) || '{"validado": true}'::jsonb where id = p_id::uuid returning portal_id into pid;
    tit := 'Reunião de gestão';
  end if;
  if pid is null then raise exception 'Nada mudou no banco.'; end if;
  insert into liberacoes_registro (natureza, tipo, item_id, portal_id, titulo, checklist, liberado_por_nome)
    values ('operacional', p_tipo, p_id, pid, tit, '[]'::jsonb, nome) returning id into reg;
  return reg;
end $$;

-- 7) A Camilla recolhe com um toque: volta para rascunho (nenhum texto é apagado).
create or replace function public.recolher_liberacao(p_registro uuid, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare l liberacoes_registro; n int;
begin
  if not public.pode_aprovar() then raise exception 'Só a Camilla recolhe.'; end if;
  select * into l from liberacoes_registro where id = p_registro;
  if not found then raise exception 'Liberação não encontrada.'; end if;
  if l.recolhido_em is not null then raise exception 'Já foi recolhida.'; end if;
  if l.tipo = 'placar' then update loja_ciclo set liberado = false, updated_at = now() where portal_id = l.item_id::uuid;
  elsif l.tipo = 'campanha' then update loja_campanhas set status = 'rascunho', updated_at = now() where id = l.item_id::uuid;
  elsif l.tipo = 'reuniao_gestao' then update loja_reunioes set dados = coalesce(dados, '{}'::jsonb) || '{"validado": false}'::jsonb where id = l.item_id::uuid;
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nada mudou no banco.'; end if;
  update liberacoes_registro set recolhido_por = auth.uid(), recolhido_em = now(), motivo_recolher = p_motivo where id = p_registro;
end $$;

grant execute on function public.checklist_operacional(text, text) to authenticated;
grant execute on function public.liberar_operacional(text, text) to authenticated;
grant execute on function public.recolher_liberacao(uuid, text) to authenticated;

-- 8) Liberar uma área (trilha de montagem): só com a fonte da área fora de "sem fonte" no mapa registrado.
--    A tela confere também a fonte deduzida (lib/fontes); o banco confere o que foi registrado. Fica no registro e a Camilla pode recolher.
create or replace function public.liberar_area(p_portal uuid, p_area text)
returns uuid language plpgsql security definer set search_path = public as $$
declare reg uuid; nome text; frentes text[]; n int;
begin
  if not public.pode_montar() then raise exception 'Só a equipe que monta libera.'; end if;
  frentes := case p_area when 'gestao' then array['vendas'] when 'estoque' then array['estoque'] when 'clientes' then array['clientes'] else array[]::text[] end;
  if exists (select 1 from loja_fontes f where f.portal_id = p_portal and f.frente = any(frentes) and f.estado = 'sem_fonte') then
    raise exception 'A fonte desta área está "sem fonte" no mapa da loja: ative a fonte antes de liberar.';
  end if;
  update loja_area_estado set estado = 'liberada', falta = null, falta_de = null, passo_loja = null, atualizado_por = auth.uid(), atualizado_em = now()
    where portal_id = p_portal and area = p_area and estado in ('nao_montada', 'em_montagem');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nada mudou: a área não está em montagem.'; end if;
  select coalesce(nullif(p.nome, ''), p.email) into nome from perfis p where p.id = auth.uid();
  insert into liberacoes_registro (natureza, tipo, item_id, portal_id, titulo, liberado_por_nome)
    values ('operacional', 'area', p_area, p_portal, 'Área: ' || p_area, nome) returning id into reg;
  return reg;
end $$;
grant execute on function public.liberar_area(uuid, text) to authenticated;

-- Recolher uma área volta para "em montagem" (falta da equipe: a loja deixa de ver).
create or replace function public.recolher_liberacao(p_registro uuid, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare l liberacoes_registro; n int;
begin
  if not public.pode_aprovar() then raise exception 'Só a Camilla recolhe.'; end if;
  select * into l from liberacoes_registro where id = p_registro;
  if not found then raise exception 'Liberação não encontrada.'; end if;
  if l.recolhido_em is not null then raise exception 'Já foi recolhida.'; end if;
  if l.tipo = 'placar' then update loja_ciclo set liberado = false, updated_at = now() where portal_id = l.item_id::uuid;
  elsif l.tipo = 'campanha' then update loja_campanhas set status = 'rascunho', updated_at = now() where id = l.item_id::uuid;
  elsif l.tipo = 'reuniao_gestao' then update loja_reunioes set dados = coalesce(dados, '{}'::jsonb) || '{"validado": false}'::jsonb where id = l.item_id::uuid;
  elsif l.tipo = 'area' then update loja_area_estado set estado = 'em_montagem', falta = coalesce(p_motivo, 'Recolhida pela Camilla'), falta_de = 'equipe', atualizado_por = auth.uid(), atualizado_em = now()
    where portal_id = l.portal_id and area = l.item_id;
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nada mudou no banco.'; end if;
  update liberacoes_registro set recolhido_por = auth.uid(), recolhido_em = now(), motivo_recolher = p_motivo where id = p_registro;
end $$;
