-- Leads e funil (pedido da Camilla, 20/12/2026): cidade, bairro/zona, segmento, crivo da Camilla, toques por lead,
-- mapa editável formulário do Respondi → funil e aviso de lead novo para a Camilla e a Claudia.
-- Os 151 leads que já existiam ficam sem crivo (a regra vale para os leads novos); o padrão "A validar" vale daqui para frente.
set lock_timeout = '8s';

-- 1. Campos novos
alter table public.leads add column if not exists cidade text;
alter table public.leads add column if not exists bairro_zona text;
alter table public.leads add column if not exists segmento text;
alter table public.leads add column if not exists crivo text;
alter table public.leads add column if not exists crivo_motivo text;
alter table public.leads add column if not exists crivo_em timestamptz;
do $$ begin
  alter table public.leads add constraint leads_segmento_ok check (segmento is null or segmento in
    ('Multimarca dona-gestora', 'Multimarca com gerentes', 'Marca/franquia', 'Grupo/rede', 'Decisora (pessoa)'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.leads add constraint leads_crivo_ok check (crivo is null or crivo in ('A validar', 'Aprovada', 'Vetada'));
exception when duplicate_object then null; end $$;
-- Só os leads criados daqui para frente nascem "A validar" (a coluna entrou vazia nos antigos).
alter table public.leads alter column crivo set default 'A validar';

-- Chave do Instagram para não duplicar lead (sem @, sem endereço, minúsculo).
create or replace function public.insta_chave(t text) returns text language sql immutable as $$
  select nullif(lower(regexp_replace(regexp_replace(trim(coalesce(t, '')), '^(https?://)?(www\.)?instagram\.com/', '', 'i'), '^@|[/?].*$', '', 'g')), '')
$$;

-- 2. Crivo: Novo só avança com o lead aprovado. Decidir o crivo conta como revisado.
create or replace function public.leads_crivo() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.etapa is distinct from old.etapa and old.etapa = 'Novo'
     and new.etapa in ('Conversando', 'Proposta', 'Fechou') and coalesce(new.crivo, 'Aprovada') <> 'Aprovada' then
    raise exception 'lead ainda não passou no crivo da Camilla';
  end if;
  if new.crivo is distinct from (case when tg_op = 'UPDATE' then old.crivo end) then
    new.crivo_em := case when new.crivo in ('Aprovada', 'Vetada') then now() end;
    if new.crivo in ('Aprovada', 'Vetada') and new.revisar_por is not null and new.revisado_em is null then new.revisado_em := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists leads_crivo on public.leads;
create trigger leads_crivo before insert or update of etapa, crivo on public.leads for each row execute function public.leads_crivo();

-- Visto/revisado fecha o aviso de lead novo: revisado fecha o da revisora; vetada fecha o de todas.
create or replace function public.leads_crivo_avisos() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.crivo = 'Vetada' and old.crivo is distinct from 'Vetada' then
    update public.equipe_lembretes set feito = true where lead_id = new.id and tipo = 'lead_novo' and not feito;
  elsif new.revisado_em is not null and old.revisado_em is null and new.revisar_por is not null then
    update public.equipe_lembretes el set feito = true from public.perfis p
    where el.lead_id = new.id and el.tipo = 'lead_novo' and not el.feito and p.id = el.responsavel
      and public.txt_simples(p.nome) like public.txt_simples(split_part(new.revisar_por, ' ', 1)) || '%';
  end if;
  return new;
end $$;
drop trigger if exists leads_crivo_avisos on public.leads;
create trigger leads_crivo_avisos after update of crivo, revisado_em on public.leads for each row execute function public.leads_crivo_avisos();

-- 3. Toques: cada contato com o lead (data, canal, resumo, próximo passo). O último toque com data alimenta o "Próximo contato".
create table if not exists public.leads_toques (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  data date not null default ((now() at time zone 'America/Recife')::date),
  canal text not null check (canal in ('DM Instagram', 'WhatsApp', 'Comentário', 'E-mail', 'Ligação')),
  resumo text,
  proximo_passo text,
  proximo_contato date,
  criado_por text,
  created_at timestamptz not null default now()
);
create index if not exists leads_toques_lead on public.leads_toques (lead_id, data desc);
alter table public.leads_toques enable row level security;
drop policy if exists leads_toques_equipe on public.leads_toques;
create policy leads_toques_equipe on public.leads_toques for all using (public.is_equipe()) with check (public.is_equipe());
grant select, insert, update, delete on public.leads_toques to authenticated;

create or replace function public.leads_toque_proximo() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.proximo_contato is not null then
    update public.leads set proximo_contato = new.proximo_contato, updated_at = now() where id = new.lead_id;
  end if;
  return new;
end $$;
drop trigger if exists leads_toque_proximo on public.leads_toques;
create trigger leads_toque_proximo after insert or update of proximo_contato on public.leads_toques for each row execute function public.leads_toque_proximo();

-- 4. Mapa formulário do Respondi → funil (editável na página de Leads).
create table if not exists public.respondi_formularios (
  form_id text primary key,
  funil text not null references public.respondi_funis (funil),
  nome text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.respondi_formularios enable row level security;
drop policy if exists respondi_formularios_equipe on public.respondi_formularios;
create policy respondi_formularios_equipe on public.respondi_formularios for all using (public.is_equipe()) with check (public.is_equipe());
grant select, insert, update, delete on public.respondi_formularios to authenticated;
insert into public.respondi_formularios (form_id, funil, nome) values
  ('5KUUbsp3', 'presencial', 'Formação 2027.1'),
  ('iJVq4TLh', 'mentoria_turma', 'Turma 2027')
on conflict (form_id) do nothing;

-- 5. Recebimento do Respondi com o mapa, o crivo e a conferência pelo Instagram.
create or replace function public.respondi_receber(p jsonb, p_funil text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare
  f public.respondi_funis%rowtype;
  resp jsonb := coalesce(p->'respondent', '{}'::jsonb);
  v_form_id text := coalesce(p#>>'{form,form_id}', p#>>'{form,id}');
  v_form_nome text := coalesce(p#>>'{form,form_name}', p#>>'{form,name}', 'Respondi');
  rid text := coalesce(resp->>'respondent_id', resp->>'id');
  quando timestamptz;
  pares jsonb := '[]'::jsonb;   -- [{q, a}]
  item jsonb; k text; v jsonb; tq text; ta text;
  nome text; zap text; insta text; fat text; func text; desafio text; motivo text; investe text; loja text; email text;
  extras jsonb := '{}'::jsonb; bruto jsonb := '{}'::jsonb;
  resposta_id uuid; lead public.leads%rowtype; novo boolean := false;
  temp text; prio text := 'normal'; dono uuid; dono_nome text; revisor uuid; revisor_nome text;
  tarefa text; link text; resultado text; hoje date := (now() at time zone 'America/Recife')::date;
  mapa public.respondi_formularios%rowtype; mapeado boolean := false; camilla uuid; camilla_nome text;
begin
  -- Formulário mapeado (Respondi → funil, editável na página de Leads): o funil vem do mapa, não do endereço.
  select * into mapa from public.respondi_formularios where form_id = v_form_id and ativo;
  if found then p_funil := mapa.funil; mapeado := true; end if;
  select * into f from public.respondi_funis where funil = p_funil;
  if not found then return jsonb_build_object('ok', false, 'erro', 'funil desconhecido'); end if;

  quando := public.respondi_data(resp->>'date');

  -- Respostas: raw_answers (título + resposta) ou answers (pergunta: resposta), onde vier.
  if jsonb_typeof(coalesce(resp->'raw_answers', p->'raw_answers')) = 'array' then
    for item in select * from jsonb_array_elements(coalesce(resp->'raw_answers', p->'raw_answers')) loop
      pares := pares || jsonb_build_array(jsonb_build_object('q', coalesce(item#>>'{question,question_title}', item->>'question_title', ''), 'a', item->'answer'));
    end loop;
  else
    for k, v in select * from jsonb_each(coalesce(resp->'answers', p->'answers', '{}'::jsonb)) loop
      pares := pares || jsonb_build_array(jsonb_build_object('q', k, 'a', v));
    end loop;
  end if;

  for item in select * from jsonb_array_elements(pares) loop
    tq := item->>'q';
    v := item->'a';
    ta := case jsonb_typeof(v)
      when 'string' then public.respondi_valor(v #>> '{}')
      when 'array' then (select string_agg(coalesce(x #>> '{}', ''), ', ') from jsonb_array_elements(v) x)
      when 'object' then (select string_agg(x.value #>> '{}', ' ') from jsonb_each(v) x where jsonb_typeof(x.value) in ('string', 'number'))
      when 'null' then null
      else v #>> '{}' end;
    ta := nullif(trim(coalesce(ta, '')), '');
    if ta is null then continue; end if;
    bruto := bruto || jsonb_build_object(tq, ta);
    k := public.txt_simples(tq);
    if zap is null and k ~ 'whats|telefone|celular|(^|\W)fone' then zap := public.zap_normal(ta);
    elsif insta is null and k ~ 'instagram|(^|\W)insta(\W|$)|@ da loja' then insta := lower(regexp_replace(regexp_replace(ta, '^https?://(www\.)?instagram\.com/', ''), '^@|[/?].*$', '', 'g'));
    elsif email is null and k ~ 'e-?mail' then email := ta;
    elsif investe is null and k ~ 'investir|investimento' then investe := ta;
    elsif fat is null and k ~ 'faturamento|fatura|receita' then fat := ta;
    elsif desafio is null and k ~ 'desafio|(^|\W)dor(\W|es|$)|dificuldade|maior problema' then desafio := ta;
    elsif func is null and k ~ 'funcionari|colaborador|quantas pessoas|tamanho da equipe|equipe' then func := ta;
    elsif loja is null and k ~ 'nome da (sua )?(loja|marca|empresa)|qual (e )?(a )?(sua )?(loja|marca|empresa)' then loja := ta;
    elsif nome is null and k ~ '(^|\W)nome|como (voce )?(se chama|prefere ser chamad)' then nome := ta;
    elsif motivo is null and k ~ 'por que|motivo|objetivo|o que (voce )?(espera|busca|quer)' then motivo := ta;
    else extras := extras || jsonb_build_object(tq, ta);
    end if;
  end loop;
  if email is not null then extras := extras || jsonb_build_object('E-mail', email); end if;
  if investe is not null then extras := extras || jsonb_build_object('Consigo investir', investe); end if;
  if loja is not null then extras := extras || jsonb_build_object('Loja', loja); end if;

  -- Guarda a resposta (aparece nas Iscas). A mesma resposta reenviada pelo Respondi não entra duas vezes.
  insert into public.iscas_respostas (isca, chave, respondido_em, nome, whatsapp, instagram, funcionarios, faturamento, desafio, motivo, extras, bruto, funil, via)
  values (v_form_nome, 'respondi:' || coalesce(rid, md5(p::text)), quando, nome, zap, nullif(insta, ''), func, fat, desafio, motivo, extras, bruto, p_funil, 'webhook')
  on conflict (isca, chave) do nothing
  returning id into resposta_id;
  if resposta_id is null then return jsonb_build_object('ok', true, 'resultado', 'já recebida'); end if;

  update public.respondi_funis set recebidas = recebidas + 1, ultima_em = now(),
    form_id = coalesce(form_id, v_form_id), form_nome = v_form_nome
  where funil = p_funil;

  if not f.ativo and not mapeado then
    update public.iscas_respostas set resultado = 'Funil desligado: guardada sem lead' where id = resposta_id;
    return jsonb_build_object('ok', true, 'resultado', 'guardada (funil desligado)');
  end if;

  -- Temperatura e prioridade
  if p_funil = 'consultoria' then temp := public.temperatura_faixa(fat); end if;
  if p_funil = 'lista_fundadora' and public.txt_simples(investe) ~ '^\s*(sim|s\M|consigo|yes)' then prio := 'alta'; end if;
  if temp = 'quente' then prio := 'alta'; end if;

  select id, nome into dono, dono_nome from public.perfis where papel = 'equipe' and public.txt_simples(nome) like public.txt_simples(f.dono) || '%' order by nome limit 1;
  if f.revisa is not null then
    select id, nome into revisor, revisor_nome from public.perfis where papel = 'equipe' and public.txt_simples(nome) like public.txt_simples(f.revisa) || '%' order by nome limit 1;
  end if;

  -- Já é lead? Confere pelo WhatsApp.
  if zap is not null then
    select * into lead from public.leads where public.zap_chave(whatsapp) = public.zap_chave(zap) order by created_at limit 1;
  end if;
  -- Sem WhatsApp igual: confere pelo Instagram.
  if lead.id is null and nullif(insta, '') is not null then
    select * into lead from public.leads where public.insta_chave(instagram) = public.insta_chave(insta) order by created_at limit 1;
  end if;

  -- Formulário mapeado: lead novo entra "A validar" no crivo da Camilla; lead que já existe só ganha a resposta nas notas.
  if mapeado then
    select id, nome into camilla, camilla_nome from public.perfis where papel = 'equipe' and public.txt_simples(nome) like 'camilla%' order by nome limit 1;
    if lead.id is null then
      insert into public.leads (nome, loja, whatsapp, instagram, origem, etapa, responsavel, proximo_contato, obs, criado_por, funil, temperatura, prioridade, revisar_por, resposta_id, crivo)
      values (coalesce(nome, 'Sem nome (Respondi)'), loja, zap, nullif(insta, ''), 'Respondi', 'Novo', dono_nome, null,
        concat_ws(E'\n', 'Respondeu "' || v_form_nome || '" em ' || to_char(quando at time zone 'America/Recife', 'DD/MM HH24:MI') || '.',
          case when fat is not null then 'Faturamento: ' || fat end, case when investe is not null then 'Consigo investir: ' || investe end,
          case when desafio is not null then 'Desafio: ' || desafio end),
        'Respondi', p_funil, temp, prio, camilla_nome, resposta_id, 'A validar')
      returning * into lead;
      novo := true;
      link := '/equipe/comercial/leads?lead=' || lead.id;
      tarefa := 'Lead novo para o crivo · ' || coalesce(nullif(regexp_replace(f.rotulo, '\s*\(.*\)$', ''), ''), p_funil) || ': ' || lead.nome || coalesce(' (' || lead.loja || ')', '');
      -- Aparece no Meu dia da Camilla e da Claudia, cada uma marca o seu "visto".
      if camilla is not null then
        insert into public.equipe_lembretes (texto, quando, responsavel, criado_por, link, tipo, lead_id) values (tarefa, hoje, camilla, 'Respondi', link, 'lead_novo', lead.id);
      end if;
      if dono is not null and dono is distinct from camilla then
        insert into public.equipe_lembretes (texto, quando, responsavel, criado_por, link, tipo, lead_id) values (tarefa, hoje, dono, 'Respondi', link, 'lead_novo', lead.id);
      end if;
    else
      update public.leads set
        obs = concat_ws(E'\n', obs, 'Respondeu "' || v_form_nome || '" em ' || to_char(quando at time zone 'America/Recife', 'DD/MM HH24:MI') || '.'
          || case when fat is not null then ' Faturamento: ' || fat || '.' else '' end || case when investe is not null then ' Consigo investir: ' || investe || '.' else '' end
          || case when desafio is not null then ' Desafio: ' || desafio || '.' else '' end),
        updated_at = now()
      where id = lead.id returning * into lead;
    end if;
    update public.iscas_respostas set lead_id = lead.id, resultado = case when novo then 'Lead novo' else 'Já era lead: atualizado' end where id = resposta_id;
    return jsonb_build_object('ok', true, 'resultado', case when novo then 'lead novo' else 'já era lead: resposta nas notas' end, 'lead_id', lead.id, 'funil', p_funil);
  end if;

  if lead.id is null then
    insert into public.leads (nome, loja, whatsapp, instagram, origem, etapa, responsavel, proximo_contato, obs, criado_por, funil, temperatura, prioridade, revisar_por, resposta_id)
    values (coalesce(nome, 'Sem nome (Respondi)'), loja, zap, nullif(insta, ''), f.rotulo, 'Novo', dono_nome,
      case when temp = 'frio' then null else hoje end,
      concat_ws(E'\n', 'Respondeu "' || v_form_nome || '" em ' || to_char(quando at time zone 'America/Recife', 'DD/MM HH24:MI') || '.',
        case when fat is not null then 'Faturamento: ' || fat end, case when investe is not null then 'Consigo investir: ' || investe end,
        case when desafio is not null then 'Desafio: ' || desafio end),
      'Respondi', p_funil, temp, prio, revisor_nome, resposta_id)
    returning * into lead;
    novo := true;
  else
    update public.leads set
      obs = concat_ws(E'\n', obs, 'Respondeu "' || v_form_nome || '" em ' || to_char(quando at time zone 'America/Recife', 'DD/MM HH24:MI') || '.'
        || case when fat is not null then ' Faturamento: ' || fat || '.' else '' end || case when investe is not null then ' Consigo investir: ' || investe || '.' else '' end),
      funil = coalesce(funil, p_funil),
      temperatura = case when temp is null then temperatura when temperatura = 'quente' or (temperatura = 'morno' and temp = 'frio') then temperatura else temp end,
      prioridade = case when prio = 'alta' then 'alta' else coalesce(prioridade, prio) end,
      revisar_por = coalesce(revisor_nome, revisar_por),
      revisado_em = case when revisor_nome is not null then null else revisado_em end,
      etapa = case when etapa = 'Perdido' then 'Novo' else etapa end,
      etapa_em = case when etapa = 'Perdido' then now() else etapa_em end,
      responsavel = coalesce(responsavel, dono_nome),
      proximo_contato = case when temp = 'frio' then proximo_contato else least(coalesce(proximo_contato, hoje), hoje) end,
      updated_at = now()
    where id = lead.id returning * into lead;
  end if;
  update public.iscas_respostas set lead_id = lead.id, resultado = case when novo then 'Lead novo' else 'Já era lead: atualizado' end where id = resposta_id;

  link := '/equipe/comercial/leads?lead=' || lead.id;

  -- Inscrição da Formação Presencial entra na lista de inscritos do evento.
  if p_funil = 'presencial' then
    insert into public.formacao_inscritos (lead_id, nome, whatsapp) values (lead.id, lead.nome, zap) on conflict do nothing;
  end if;

  -- Tarefa de contato (consultoria fria = nutrição, sem tarefa urgente).
  tarefa := case p_funil
    when 'lista_fundadora' then case when prio = 'alta' then '🔥 Prioridade alta · Lista Fundadora: chamar ' || lead.nome || ' primeiro (respondeu que consegue investir)'
                                     else 'Lista Fundadora: chamar ' || lead.nome end
    when 'presencial' then 'Formação Presencial (Recife): confirmar a vaga e o pagamento de ' || lead.nome
    when 'consultoria' then case temp when 'quente' then '🔥 Consultoria QUENTE: chamar ' || lead.nome || ' (' || coalesce(fat, 'faturamento não informado') || ')'
                                      when 'morno' then 'Consultoria morna: chamar ' || lead.nome || ' (' || coalesce(fat, '') || ')' end
    when 'palestras' then 'Palestra/workshop para marca: primeiro contato com ' || lead.nome || coalesce(' (' || loja || ')', '') || '. A proposta final passa pela Camilla'
    when 'direct' then 'Palavra-chave do direct: chamar ' || lead.nome
    when 'evento_online' then 'Evento online: confirmar a presença de ' || lead.nome
    when 'mentoria_turma' then 'Turma nova da Mentoria: chamar ' || lead.nome || coalesce(' (' || fat || ')', '')
    else 'Isca "' || v_form_nome || '": chamar ' || lead.nome end;
  -- Já tem tarefa aberta para esse lead com a mesma dona: não cria outra.
  if tarefa is not null and dono is not null and not exists (select 1 from public.equipe_lembretes el where el.link = ('/equipe/comercial/leads?lead=' || lead.id) and el.responsavel = dono and not el.feito) then
    insert into public.equipe_lembretes (texto, quando, responsavel, criado_por, link, tipo, lead_id) values (tarefa, hoje, dono, 'Respondi', link, 'lead_novo', lead.id);
  end if;

  -- Aplicação quente aparece na hora para a Camilla revisar.
  if p_funil = 'consultoria' and temp = 'quente' and revisor is not null then
    insert into public.equipe_lembretes (texto, quando, responsavel, criado_por, link, tipo, lead_id)
    values ('🔥 Aplicação QUENTE da consultoria para revisar: ' || lead.nome || ' (' || coalesce(fat, '') || ')', hoje, revisor, 'Respondi', link, 'lead_novo', lead.id);
  end if;

  -- Proposta B2B (palestra/workshop para marca) aparece também para a Camilla, que fecha a proposta.
  if p_funil = 'palestras' and revisor is not null and revisor is distinct from dono then
    insert into public.equipe_lembretes (texto, quando, responsavel, criado_por, link, tipo, lead_id)
    values ('🤝 Proposta B2B (palestra/workshop): ' || lead.nome || coalesce(' · ' || loja, '') || '. A Claudia faz o primeiro contato; a proposta final é sua', hoje, revisor, 'Respondi', link, 'lead_novo', lead.id);
  end if;

  resultado := case when novo then 'lead novo' else 'já era lead: atualizado' end;
  return jsonb_build_object('ok', true, 'resultado', resultado, 'lead_id', lead.id, 'temperatura', temp, 'prioridade', prio);
end $$;

revoke all on function public.respondi_receber(jsonb, text) from public, anon, authenticated;
grant execute on function public.respondi_receber(jsonb, text) to service_role;

-- 6. Aviso no celular: a Camilla (todo lead do Respondi) e a Claudia (lead novo da Formação 2027.1 e da Turma nova), com nome, loja e funil.
create or replace function public.respondi_lead_avisar() returns trigger
language plpgsql security definer set search_path = public as $$
declare rot text; camilla uuid; claudia uuid; v_loja text; texto text;
begin
  if new.via = 'webhook' and new.lead_id is not null and old.lead_id is null and coalesce(new.funil, '') <> 'historico' then
    select rotulo into rot from public.respondi_funis where funil = new.funil;
    select loja into v_loja from public.leads where id = new.lead_id;
    select id into camilla from public.perfis where papel = 'equipe' and nome ilike 'Camilla%' limit 1;
    select id into claudia from public.perfis where papel = 'equipe' and nome ilike 'Claudia%' limit 1;
    texto := case when new.resultado = 'Lead novo' then '🧲 Lead novo' else '🧲 Lead respondeu de novo' end
      || ' · ' || coalesce(rot, new.isca) || ': ' || coalesce(new.nome, 'sem nome')
      || coalesce(' · ' || v_loja, '') || coalesce(' (' || new.faturamento || ')', '');
    if camilla is not null then
      perform public.avisar_equipe(array[camilla], texto, '/equipe/comercial/leads/?lead=' || new.lead_id);
    end if;
    if claudia is not null and new.resultado = 'Lead novo' and new.funil in ('presencial', 'mentoria_turma') then
      perform public.avisar_equipe(array[claudia], texto, '/equipe/comercial/leads/?lead=' || new.lead_id);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.respondi_lead_avisar() from public, anon, authenticated;

-- 7. Limpeza da base (20/12/2026): leads de teste ficam como vetados, nada é apagado.
update public.leads set crivo = 'Vetada', crivo_motivo = 'limpeza da base 20/12/2026',
  obs = concat_ws(E'\n', obs, 'limpeza da base 20/12/2026'), updated_at = now()
where id in ('f356f03c-33bf-4027-999f-d52ef0767aee', '33ef4401-623c-4a4a-8a7b-00bfd32c3b6b', '0315603d-8952-4517-9207-b920aafd86f5');
