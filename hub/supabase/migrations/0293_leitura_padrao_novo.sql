-- Leitura da semana: padrão novo (pedido da Camilla, 18/12/2026).
-- Parte A: regra nova do agente (metodo.leitura_agente; a de 28/10 fica guardada em leitura_agente_backup_20261028).
-- Parte B: alertas de quinta/sexta/sábado, portão do caixa no domingo, AVISO no lugar da Leitura, conferência bloqueante
-- (retida com o motivo), janela de veto (publica segunda às 8h; enquanto leitura_processo.auto_publicar = false, a Camilla libera
-- pela tela de resumo), perguntas de fechamento com resposta da loja.
set lock_timeout = '8s';

alter table public.loja_leituras
  add column if not exists tipo text not null default 'leitura' check (tipo in ('leitura', 'aviso')),
  add column if not exists falta text[],                         -- aviso: a lista do que faltou
  add column if not exists perguntas jsonb not null default '[]'::jsonb,  -- [{p, r}] perguntas de fechamento e a resposta da loja
  add column if not exists retida text,                          -- motivo da exceção (conferência); null = passou
  add column if not exists conferencia jsonb,                    -- o resultado da conferência
  add column if not exists publicar_em timestamptz,              -- janela de veto: quando publica sozinha
  add column if not exists vetada boolean not null default false,
  add column if not exists vetada_motivo text;

-- Os testes do agente (rodar uma semana passada sem mexer na loja).
create table if not exists public.leitura_testes (id uuid primary key default gen_random_uuid(), portal_id uuid references public.portais(id), semana date, regra text, resultado jsonb, criado_em timestamptz not null default now());
alter table public.leitura_testes enable row level security;
create policy leitura_testes_equipe on public.leitura_testes for select to authenticated using (public.is_equipe());

-- O processo: publicar sozinha na segunda (janela de veto). Desligado até a Camilla aprovar.
insert into public.metodo (chave, dados, updated_at) values ('leitura_processo', '{"auto_publicar": false, "hora_publicar": "08:00"}'::jsonb, now())
on conflict (chave) do nothing;

-- ───── O que falta para a Leitura de uma loja numa semana (caixa e relatórios do mapa de fontes) ─────
create or replace function public.leitura_faltas(p uuid, seg date, ate date)
returns jsonb language plpgsql stable security definer set search_path = public, storage as $$
declare r record; dias date[]; rel text[] := '{}'; caixa text; itens text[] := '{}'; f text;
begin
  select pp.id, ('gestao' = any (coalesce(pp.menu_oculto, '{}'))) sem_gestao, pp.sem_relatorios into r from portais pp where pp.id = p;
  if r.sem_gestao then
    if not exists (select 1 from loja_numeros_semana n where n.portal_id = p and n.semana = seg) then
      return jsonb_build_object('caixa_completo', false, 'itens', array['os números da semana'], 'caixa_dias', '{}'::date[]);
    end if;
    return jsonb_build_object('caixa_completo', true, 'itens', '{}'::text[], 'caixa_dias', '{}'::date[]);
  end if;
  select coalesce(array_agg(d::date order by d), '{}') into dias from generate_series(seg, ate, interval '1 day') d
   where dia_de_loja(d::date) and not exists (select 1 from loja_caixa c where c.portal_id = p and c.dia = d::date);
  if coalesce(array_length(dias, 1), 0) > 0 then
    caixa := 'o caixa de ' || case when array_length(dias, 1) = 1 then '1 dia' else array_length(dias, 1) || ' dias' end || ' da semana ('
      || (select string_agg(to_char(x, 'DD/MM'), ', ') from unnest(dias) x) || ')';
    itens := itens || caixa;
  end if;
  if not coalesce(r.sem_relatorios, false) then
    foreach f in array array['estoque_linha', 'crediario_semana'] loop
      -- Só o que o mapa de fontes diz que a loja tem (sem mapa: espera os dois).
      continue when exists (select 1 from loja_fontes lf where lf.portal_id = p
        and lf.frente = case f when 'estoque_linha' then 'estoque' else 'crediario' end and lf.estado in ('manual', 'sem_fonte', 'nao_se_aplica'));
      if not exists (select 1 from storage.objects o where o.bucket_id = 'relatorios' and split_part(o.name, '/', 1) = p::text
                      and split_part(o.name, '/', 2) = 'gestao' and split_part(o.name, '/', 4) = seg::text
                      and split_part(o.name, '/', 5) like f || '\_\_%') then
        itens := itens || case f when 'estoque_linha' then 'o relatório de estoque' else 'o relatório de crediário' end;
      end if;
    end loop;
  end if;
  return jsonb_build_object('caixa_completo', coalesce(array_length(dias, 1), 0) = 0, 'itens', itens, 'caixa_dias', dias);
end $$;
revoke all on function public.leitura_faltas(uuid, date, date) from public, anon;

create or replace function public.lista_pt(x text[]) returns text language sql immutable as $$
  select case coalesce(array_length(x, 1), 0) when 0 then '' when 1 then x[1]
    else array_to_string(x[1:array_length(x, 1) - 1], '; ') || ' e ' || x[array_length(x, 1)] end
$$;

-- ───── B1. Alertas preventivos: quinta, sexta e sábado (push + o card do caixa no Início, que mostra a falta ao vivo) ─────
create or replace function public.leitura_alertas(dry boolean default false)
returns jsonb language plpgsql security definer set search_path = public, storage as $$
declare
  hoje date := (now() at time zone 'America/Recife')::date;
  dow int := extract(isodow from hoje)::int;
  seg date := hoje - (dow - 1);
  r record; fx jsonb; itens text[]; pessoas uuid[]; msg text; saida jsonb := '[]'::jsonb;
begin
  if dow not in (4, 5, 6) then return saida; end if;
  for r in select p.id, p.loja from portais p where p.ativo and p.tipo <> 'Curso'
            and exists (select 1 from perfis f where f.portal_id = p.id and f.papel <> 'equipe') loop
    -- Até ontem (no sábado, o próprio sábado também conta: é o prazo).
    fx := leitura_faltas(r.id, seg, case when dow = 6 then hoje else hoje - 1 end);
    itens := array(select jsonb_array_elements_text(fx->'itens'));
    continue when coalesce(array_length(itens, 1), 0) = 0;
    msg := case dow
      when 4 then 'Lembrete da sua Leitura da semana: ainda falta ' || lista_pt(itens) || '. Mandando até sábado, a sua Leitura sai na segunda.'
      when 5 then 'Faltam 2 dias para fechar a semana: ainda falta ' || lista_pt(itens) || '. Sem o caixa completo até sábado, não tem Leitura na segunda.'
      else 'Hoje é o último dia: ainda falta ' || lista_pt(itens) || '. Sem o caixa completo até hoje, a sua Leitura da semana não sai na segunda.' end;
    saida := saida || jsonb_build_object('loja', r.loja, 'msg', msg);
    select array_agg(distinct f.id) into pessoas from perfis f
     where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id);
    if not dry and pessoas is not null then perform avisar_lojas(msg, '/envios', pessoas); end if;
  end loop;
  return saida;
end $$;
revoke all on function public.leitura_alertas(boolean) from public, anon;

-- ───── B2/B3. Domingo: portão do caixa. Caixa completo: o agente gera (e a conferência decide). Sem caixa: o AVISO no lugar. ─────
-- (nome novo: a função antiga leitura_semana_domingo fica intacta; o agendamento de domingo passa a chamar esta.)
-- p_hoje: só para ensaio (dry) de uma semana passada.
create or replace function public.leitura_domingo_portao(dry boolean default false, p_hoje date default null)
returns jsonb language plpgsql security definer set search_path = public, net, vault, storage as $$
declare
  hoje date := coalesce(p_hoje, (now() at time zone 'America/Recife')::date);
  seg date := hoje - ((extract(isodow from hoje)::int) - 1) - case when extract(isodow from hoje) = 7 then 0 else 7 end;
  v_semana date := seg + 7;
  r record; fx jsonb; itens text[]; chave text; prontas text[] := '{}'; avisos text[] := '{}'; camilla uuid[]; v_texto text;
begin
  select decrypted_secret into chave from vault.decrypted_secrets where name = 'aviso_chave';
  for r in select p.id, p.loja from portais p
            where p.ativo and p.tipo <> 'Curso'
              and (exists (select 1 from perfis f where f.portal_id = p.id and f.papel <> 'equipe')
                   or exists (select 1 from loja_caixa k where k.portal_id = p.id and k.dia >= hoje - 21)) loop
    -- Não mexe na Leitura que a equipe já publicou.
    continue when exists (select 1 from loja_leituras l where l.portal_id = r.id and l.semana = v_semana and l.publicada);
    fx := leitura_faltas(r.id, seg, seg + 5);
    itens := array(select jsonb_array_elements_text(fx->'itens'));
    if (fx->>'caixa_completo')::boolean then
      -- Relatório faltando não bloqueia: a Leitura sai com as frases de falta.
      prontas := prontas || r.loja;
      -- Marca já como exceção: se o agente não terminar (tempo, erro), a Leitura fica retida e nunca chega à loja assim.
      -- Quando o agente termina, ele grava o texto e o resultado da conferência por cima.
      if not dry then
        insert into loja_leituras (portal_id, semana, tipo, texto, acoes, perguntas, autor_nome, publicada, pronta, retida, publicar_em, vetada, updated_at)
        values (r.id, v_semana, 'leitura', '', '[]', '[]', '', false, true, 'Não terminado: o agente ainda não terminou esta Leitura (ou não conseguiu). Monte de novo ou escreva à mão antes de liberar.',
          (v_semana::timestamp + time '08:00') at time zone 'America/Recife', false, now())
        on conflict (portal_id, semana) do update set tipo = 'leitura', falta = null, pronta = true, vetada = false,
          retida = excluded.retida, publicar_em = excluded.publicar_em, updated_at = now();
      end if;
      if not dry and chave is not null then
        perform net.http_post(
          url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/leitura-rascunho',
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', chave),
          body := jsonb_build_object('portal_id', r.id), timeout_milliseconds := 120000);
      end if;
    else
      avisos := avisos || (r.loja || ': falta ' || lista_pt(itens));
      v_texto := 'Infelizmente, não recebemos ' || lista_pt(itens) || '. Sem esses números, a gente não consegue ler a sua loja. '
        || 'A Leitura é a direção de gestão mais completa que você recebe: é nela que lemos seus números e te dizemos exatamente o que fazer na semana. '
        || 'Capricha nos envios esta semana — a gente quer te acompanhar da melhor forma.';
      if not dry then
        insert into loja_leituras (portal_id, semana, tipo, falta, texto, acoes, perguntas, rascunho, autor_nome, publicada, pronta, retida, conferencia, publicar_em, vetada, updated_at)
        values (r.id, v_semana, 'aviso', itens, v_texto, '[]', '[]', null, 'Camilla', false, false, null, null, (v_semana::timestamp + time '08:00') at time zone 'America/Recife', false, now())
        on conflict (portal_id, semana) do update set tipo = 'aviso', falta = excluded.falta, texto = excluded.texto, acoes = '[]', perguntas = '[]',
          rascunho = null, retida = null, conferencia = null, publicar_em = excluded.publicar_em, vetada = false, pronta = false, updated_at = now();
      end if;
    end if;
  end loop;
  if not dry then
    select array_agg(id) into camilla from perfis where papel = 'equipe' and aprova;
    insert into equipe_conversas (portal_id, tipo, texto, autor, autor_nome, para)
    select null, 'Pedido',
      '📊 Leituras da semana de ' || to_char(seg, 'DD/MM') || ' a ' || to_char(seg + 5, 'DD/MM') || E'\n\n'
      || 'Caixa completo, o agente está gerando (' || coalesce(array_length(prontas, 1), 0) || '): ' || coalesce(array_to_string(prontas, ', '), 'nenhuma') || E'\n\n'
      || 'Sem caixa completo, o AVISO entra no lugar da Leitura (' || coalesce(array_length(avisos, 1), 0) || E'):\n• ' || coalesce(array_to_string(avisos, E'\n• '), 'nenhuma') || E'\n\n'
      || 'Tudo numa tela só, com as exceções destacadas: Leituras da semana › Resumo da semana.',
      null, 'Assistente Magnética', c from unnest(camilla) c;
    perform avisar_equipe(camilla, 'Leituras da semana: ' || coalesce(array_length(prontas, 1), 0) || ' gerando e '
      || coalesce(array_length(avisos, 1), 0) || ' com aviso por falta de caixa. Revise no resumo da semana.', '/equipe/leituras');
  end if;
  return jsonb_build_object('semana', v_semana, 'prontas', prontas, 'avisos', avisos);
end $$;

-- ───── B5. Publicar: a Camilla libera pela tela (ids) ou, com auto_publicar ligado, o agendamento publica segunda às 8h. ─────
-- Nunca publica: retida (conferência), vetada, rascunho que o agente não terminou, Leitura sem texto.
create or replace function public.leitura_publicar(ids uuid[] default null)
returns int language plpgsql security definer set search_path = public as $$
declare l record; n int := 0; auto boolean;
begin
  if ids is null then
    -- Agendamento: só com a janela automática ligada.
    if auth.uid() is not null then raise exception 'Escolha as Leituras para liberar.'; end if;
    select coalesce((dados->>'auto_publicar')::boolean, false) into auto from metodo where chave = 'leitura_processo';
    if not coalesce(auto, false) then return 0; end if;
  elsif auth.uid() is not null and not (public.is_equipe() and public.pode_aprovar()) then
    raise exception 'Só a Camilla libera a Leitura.';
  end if;
  for l in select * from loja_leituras x
            where not x.publicada and not x.vetada and x.retida is null and coalesce(trim(x.texto), '') <> ''
              and (x.tipo = 'aviso' or coalesce((x.rascunho->>'agente')::boolean, false))
              and (case when ids is null then x.publicar_em is not null and x.publicar_em <= now() else x.id = any (ids) end) loop
    update loja_leituras set publicada = true, pronta = false, publicada_em = now(), autor_nome = coalesce(nullif(autor_nome, ''), 'Camilla'), updated_at = now() where id = l.id;
    if l.tipo = 'leitura' and l.rascunho is not null then
      insert into leitura_exemplos (portal_id, semana, rascunho, final)
      values (l.portal_id, l.semana, l.rascunho - 'numeros', jsonb_build_object('texto', l.texto, 'acoes', (select coalesce(jsonb_agg(a->>'t'), '[]') from jsonb_array_elements(l.acoes) a)));
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.leitura_publicar(uuid[]) from public, anon;
grant execute on function public.leitura_publicar(uuid[]) to authenticated;

-- Veto: a Leitura não sai; o par rascunho → veto vira aprendizado do agente.
create or replace function public.leitura_vetar(p_id uuid, motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare l record;
begin
  if not (public.is_equipe() and public.pode_aprovar()) then raise exception 'Só a Camilla veta a Leitura.'; end if;
  update loja_leituras set vetada = true, vetada_motivo = nullif(trim(motivo), ''), pronta = false, updated_at = now() where id = p_id and not publicada returning * into l;
  if l.id is null then raise exception 'A Leitura já foi publicada: use "Voltar para rascunho".'; end if;
  if l.rascunho is not null then
    insert into leitura_exemplos (portal_id, semana, rascunho, final) values (l.portal_id, l.semana, l.rascunho - 'numeros', jsonb_build_object('vetada', true, 'motivo', coalesce(motivo, '')));
  end if;
end $$;
revoke all on function public.leitura_vetar(uuid, text) from public, anon;
grant execute on function public.leitura_vetar(uuid, text) to authenticated;

-- A loja responde as perguntas de fechamento na Leitura publicada.
create or replace function public.leitura_responder(p_id uuid, p_idx int, p_resposta text)
returns void language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select portal_id into pid from loja_leituras where id = p_id and publicada;
  if pid is null or not public.pode_ver(pid) then raise exception 'Leitura não encontrada.'; end if;
  update loja_leituras set perguntas = jsonb_set(perguntas, array[p_idx::text, 'r'], to_jsonb(left(coalesce(p_resposta, ''), 2000)))
   where id = p_id and p_idx >= 0 and p_idx < jsonb_array_length(perguntas);
  if not found then raise exception 'Pergunta não encontrada.'; end if;
end $$;
revoke all on function public.leitura_responder(uuid, int, text) from public, anon;
grant execute on function public.leitura_responder(uuid, int, text) to authenticated;

-- O aviso também avisa a loja e fica no histórico ("O que você recebeu"), com o que faltou.
create or replace function public.trg_aviso_leitura() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.publicada and (tg_op = 'INSERT' or not coalesce(old.publicada, false)) then
    if new.tipo = 'aviso' then
      perform avisar_portal(new.portal_id, 'leitura', 'Sua Leitura da semana não foi realizada: faltou ' || lista_pt(new.falta) || '. Abra o portal para ver.', '/leitura');
    else
      perform avisar_portal(new.portal_id, 'leitura', 'A leitura da sua semana saiu. Abra o portal para ver.', '/leitura');
    end if;
  end if;
  return new;
end $$;

create or replace function public.pos_da_analise() returns trigger language plpgsql security definer set search_path = public as $$
declare loja text; dono text; dia date := (now() at time zone 'America/Recife')::date + 1; cs uuid;
begin
  if not new.publicada or (tg_op = 'UPDATE' and old.publicada) or new.tipo = 'aviso' then return new; end if;
  if extract(isodow from dia) = 7 then dia := dia + 1; end if;
  select p.loja, split_part(coalesce(p.responsavel, ''), ' ', 1) into loja, dono from portais p where p.id = new.portal_id;
  for cs in select id from perfis where papel = 'equipe' and monta and not aprova and conversas_equipe loop
    if not exists (select 1 from equipe_lembretes l where l.portal_id = new.portal_id and l.responsavel = cs and l.quando = dia and l.texto like '%pós da análise%') then
      insert into equipe_lembretes (portal_id, texto, quando, responsavel, feito, criado_por) values (new.portal_id,
        loja || ' · pós da análise da semana: abra a análise publicada, olhe os stories de ontem e o que a loja postou, e mande para '
        || coalesce(nullif(dono, ''), 'a lojista') || ' uma mensagem ligando 1 ponto da análise ao que você viu: o que já está indo bem e o que dá para ajustar hoje. '
        || 'Comece com "Aqui é a Claudia, da Loja Magnética. Li a análise da semana que a Camilla te mandou…" e termine com duas opções que levam ao próximo passo.',
        dia, cs, false, 'Hub');
    end if;
  end loop;
  return new;
end $$;

-- "O que você recebeu": o aviso fica registrado com a data e a lista do que faltou.
create or replace function public.entrega_gatilho()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  case tg_table_name
    when 'consultoria_materiais' then
      perform entrega_registrar(new.portal_id, 'Material', new.titulo, '/consultoria/materiais/ver?id=' || new.id, coalesce(new.liberado_em::timestamptz, now()), 'material', new.id::text, coalesce(new.liberado, false));
    when 'consultoria_entregas' then
      perform entrega_registrar(new.portal_id, 'Entrega da consultoria', new.entrega, new.material_url, now(), 'consultoria', new.id::text, new.status = 'Entregue');
    when 'loja_diagnostico' then
      perform entrega_registrar(new.portal_id, 'Diagnóstico', 'Diagnóstico' || case when coalesce(new.loja, '') <> '' then ' · ' || new.loja else '' end, '/painel', coalesce(new.liberada_em::timestamptz, now()), 'diagnostico', new.portal_id || '|' || coalesce(new.loja, ''), new.status = 'liberada');
    when 'loja_gestao' then
      perform entrega_registrar(new.portal_id, 'Gestão estratégica',
        (case new.area when 'estoque' then 'Estoque' when 'compras' then 'Compras' when 'linhas' then 'Linhas' when 'fornecedores' then 'Fornecedores' else initcap(new.area) end)
        || case when coalesce(new.loja, '') <> '' then ' · ' || new.loja else '' end,
        '/estoque', coalesce(new.liberada_em::timestamptz, now()), 'gestao', new.portal_id || '|' || new.area || '|' || coalesce(new.loja, ''), new.status = 'liberada');
    when 'loja_analise_perfil' then
      perform entrega_registrar(new.portal_id, 'Análise do Instagram', 'Análise do perfil do Instagram', '/conteudo', coalesce(new.liberada_em::timestamptz, now()), 'perfil', new.portal_id::text, new.status = 'liberada');
    when 'loja_analise_extra' then
      perform entrega_registrar(new.portal_id, 'Análise do Instagram', 'Análise do Instagram · ' || coalesce(new.instagram, ''), '/conteudo', coalesce(new.liberada_em::timestamptz, now()), 'perfil_extra', new.id::text, new.status = 'liberada');
    when 'loja_leituras' then
      perform entrega_registrar(new.portal_id, 'Leitura da semana',
        case when new.tipo = 'aviso'
          then 'Leitura da semana de ' || to_char(new.semana, 'DD/MM') || ' não realizada: faltou ' || lista_pt(new.falta)
          else 'Leitura da semana de ' || to_char(new.semana, 'DD/MM') end,
        '/leitura', coalesce(new.publicada_em::timestamptz, now()), 'leitura', new.id::text, coalesce(new.publicada, false));
    when 'loja_historia' then
      perform entrega_registrar(new.portal_id, 'Nossa história', 'Nossa história (storytelling da loja)', '/nossa-historia', now(), 'historia', new.id::text, coalesce(new.narrativa_aprovada, false));
    when 'loja_planner' then
      perform entrega_registrar(new.portal_id, 'Planner de gestão', 'Planner de gestão' || case when coalesce(new.loja, '') <> '' then ' · ' || new.loja else '' end, '/consultoria/planner', now(), 'planner', new.portal_id || '|' || coalesce(new.loja, ''), coalesce(new.liberado, false));
    when 'loja_plano_mes' then
      perform entrega_registrar(new.portal_id, 'Plano do mês', 'Retorno da Camilla no plano de ' || to_char(to_date(new.mes, 'YYYY-MM'), 'MM/YYYY'), '/planeje', coalesce(new.retorno_em::timestamptz, now()), 'plano', new.portal_id || '|' || new.mes, new.status = 'ok');
    when 'reunioes' then
      perform entrega_registrar(new.portal_id, 'Resumo da reunião', coalesce(nullif(new.titulo, ''), 'Reunião') || ' · ' || to_char(new.data at time zone 'America/Recife', 'DD/MM'), '/reunioes', new.data, 'reuniao', new.id::text, coalesce(new.ata, '') <> '');
    else null;
  end case;
  return new;
exception when others then
  return new;
end $function$;

-- Agendamentos: alertas quinta, sexta e sábado às 10h (e sábado 16h, o último chamado); publicação segunda às 8h (só com auto_publicar ligado).
select cron.alter_job((select jobid from cron.job where jobname = 'fecha-semana-manha'), schedule := '0 13 * * 4-6', command := 'select public.leitura_alertas()');
select cron.alter_job((select jobid from cron.job where jobname = 'fecha-semana-tarde'), command := 'select public.leitura_alertas()');
select cron.schedule('leitura-publicar-segunda', '0 11 * * 1', 'select public.leitura_publicar()');
select cron.alter_job((select jobid from cron.job where jobname = 'leitura-rascunhos'), command := 'select public.leitura_domingo_portao()');
revoke all on function public.leitura_domingo_portao(boolean, date) from public, anon, authenticated;
