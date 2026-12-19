-- Recebimento do Respondi (webhook nativo, sem Zapier): cada resposta vira lead na etapa Novo,
-- com o funil de origem, sem duplicar quem já é lead (conferência pelo WhatsApp) e com a tarefa de contato
-- criada para quem é dono do produto. Estrutura comercial: só Camilla e Claudia (sócias).
-- O endereço é a função "respondi" (sem login) com ?f=<funil>&k=<chave>. A chave fica em respondi_chave (só a equipe lê;
-- hub_config é aberto para leitura, por isso a chave não fica lá).
-- Cada funil só cria lead e tarefa quando está ligado (respondi_funis.ativo). Desligado, a resposta fica guardada
-- nas iscas, sem lead nem tarefa, para não perder nada.
set lock_timeout = '8s';

-- 1) Funis (um por formulário do Respondi)
create table if not exists public.respondi_funis (
  funil      text primary key,
  rotulo     text not null,
  dono       text not null default 'Claudia',   -- primeiro nome de quem recebe a tarefa de contato
  revisa     text,                              -- quem revisa (consultoria: aplicação; palestras: proposta final)
  ativo      boolean not null default false,
  form_id    text,                              -- preenchido sozinho na primeira resposta
  form_nome  text,
  ultima_em  timestamptz,
  recebidas  int not null default 0
);
alter table public.respondi_funis enable row level security;
create policy respondi_funis_equipe on public.respondi_funis for all using (public.is_equipe()) with check (public.is_equipe());
grant select, insert, update, delete on public.respondi_funis to authenticated;

insert into public.respondi_funis (funil, rotulo, dono, revisa, ativo) values
  ('lista_fundadora', 'Lista Fundadora da Formação', 'Claudia', null, true),
  ('presencial', 'Formação Gerencial Presencial (Recife)', 'Claudia', null, false),
  ('consultoria', 'Aplicação da Consultoria', 'Claudia', 'Camilla', false),
  ('palestras', 'Palestras e Workshops para marcas', 'Claudia', 'Camilla', false),
  ('direct', 'Palavra-chave do direct', 'Claudia', null, false),
  ('isca', 'Isca', 'Claudia', null, false)
on conflict (funil) do nothing;

-- 2) Colunas novas
alter table public.leads add column if not exists funil text;
alter table public.leads add column if not exists temperatura text check (temperatura in ('quente', 'morno', 'frio'));
alter table public.leads add column if not exists prioridade text check (prioridade in ('alta', 'normal'));
alter table public.leads add column if not exists revisar_por text;
alter table public.leads add column if not exists revisado_em timestamptz;
alter table public.leads add column if not exists resposta_id uuid;
create index if not exists leads_funil on public.leads (funil);

alter table public.iscas_respostas add column if not exists funil text;
alter table public.iscas_respostas add column if not exists lead_id uuid references public.leads (id) on delete set null;
alter table public.iscas_respostas add column if not exists via text not null default 'csv';
alter table public.iscas_respostas add column if not exists resultado text;

-- 3) Inscritos da Formação Gerencial Presencial
create table if not exists public.formacao_inscritos (
  id          uuid primary key default gen_random_uuid(),
  evento      text not null default 'Formação Gerencial Presencial · Recife',
  lead_id     uuid references public.leads (id) on delete set null,
  nome        text not null,
  whatsapp    text,
  status      text not null default 'Aguardando confirmação' check (status in ('Aguardando confirmação', 'Vaga confirmada', 'Pago', 'Cancelada')),
  obs         text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists formacao_inscritos_unico on public.formacao_inscritos (evento, lead_id);
alter table public.formacao_inscritos enable row level security;
create policy formacao_inscritos_equipe on public.formacao_inscritos for all using (public.is_equipe()) with check (public.is_equipe());
grant select, insert, update, delete on public.formacao_inscritos to authenticated;

-- 4) Chave do endereço (gerada uma vez; só a equipe lê, anon não)
create table if not exists public.respondi_chave (id int primary key default 1 check (id = 1), chave text not null);
alter table public.respondi_chave enable row level security;
create policy respondi_chave_equipe on public.respondi_chave for select using (public.is_equipe());
grant select on public.respondi_chave to authenticated;
revoke all on public.respondi_chave from anon;
insert into public.respondi_chave (id, chave) values (1, encode(extensions.gen_random_bytes(18), 'hex')) on conflict (id) do nothing;
-- (uma primeira versão gravou a chave em hub_config; foi sobrescrita)
update public.hub_config set valor = to_jsonb('movida para respondi_chave'::text) where chave = 'respondi_webhook_chave';

-- 5) Ajudantes
create or replace function public.txt_simples(t text) returns text language sql immutable as $$
  select lower(translate(coalesce(t, ''), 'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'aaaaaaaaaaeeeeeeeeiiiiiiiioooooooooouuuuuuuuccnn'))
$$;

/** Só os dígitos, com 55 na frente quando vem com DDD e sem país. */
create or replace function public.zap_normal(t text) returns text language sql immutable as $$
  select case when d = '' then null when length(d) in (10, 11) then '55' || d else d end
  from (select ltrim(regexp_replace(coalesce(t, ''), '\D', '', 'g'), '0') d) x
$$;

/** Mesma pessoa pelo WhatsApp: DDD + os 8 últimos dígitos (ignora o 55, o 0 do começo e o 9 a mais). */
create or replace function public.zap_chave(t text) returns text language sql immutable as $$
  select case when length(y) in (10, 11) then left(y, 2) || right(y, 8) else null end
  from (select case when length(z) >= 12 and z like '55%' then substr(z, 3) else z end y
        from (select ltrim(regexp_replace(coalesce(t, ''), '\D', '', 'g'), '0') z) a) b
$$;

/** Data do Respondi: sem fuso no texto, vale o horário de Recife. */
create or replace function public.respondi_data(t text) returns timestamptz language plpgsql stable as $$
begin
  if t is null or trim(t) = '' then return now(); end if;
  if t ~ '(Z|[+-]\d{2}:?\d{2})$' then return t::timestamptz; end if;
  return (t::timestamp) at time zone 'America/Recife';
exception when others then return now();
end $$;

/** O Respondi manda múltipla escolha como texto '["opção"]': vira só "opção". */
create or replace function public.respondi_valor(t text) returns text language plpgsql immutable as $$
begin
  if t ~ '^\s*\[.*\]\s*$' then
    return (select string_agg(x, ', ') from jsonb_array_elements_text(t::jsonb) x);
  end if;
  return t;
exception when others then return t;
end $$;

/** Faixa de faturamento da aplicação da consultoria → temperatura. */
create or replace function public.temperatura_faixa(t text) returns text language plpgsql immutable as $$
declare s text := public.txt_simples(t); n numeric;
begin
  if s = '' or s ~ 'prefiro|nao (quero|informar|sei)' then return 'frio'; end if;
  s := regexp_replace(s, '(\d)\.(\d{3})', '\1\2', 'g');
  n := nullif(substring(s from '(\d+)'), '')::numeric;
  if n is null then return 'frio'; end if;
  if n >= 1000 then n := n / 1000; end if;            -- "150.000" vira 150 (mil)
  if s ~ '(acima|mais) de' then n := n + 0.5; end if;
  if s ~ '(^|\W)(ate|abaixo|menos)' then n := n - 0.5; end if;
  if n >= 150 then return 'quente'; end if;
  if n >= 50 then return 'morno'; end if;
  return 'frio';
end $$;

-- 6) O recebimento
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
begin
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

  if not f.ativo then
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
    insert into public.equipe_lembretes (texto, quando, responsavel, criado_por, link) values (tarefa, hoje, dono, 'Respondi', link);
  end if;

  -- Aplicação quente aparece na hora para a Camilla revisar.
  if p_funil = 'consultoria' and temp = 'quente' and revisor is not null then
    insert into public.equipe_lembretes (texto, quando, responsavel, criado_por, link)
    values ('🔥 Aplicação QUENTE da consultoria para revisar: ' || lead.nome || ' (' || coalesce(fat, '') || ')', hoje, revisor, 'Respondi', link);
  end if;

  resultado := case when novo then 'lead novo' else 'já era lead: atualizado' end;
  return jsonb_build_object('ok', true, 'resultado', resultado, 'lead_id', lead.id, 'temperatura', temp, 'prioridade', prio);
end $$;
revoke all on function public.respondi_receber(jsonb, text) from public, anon, authenticated;
grant execute on function public.respondi_receber(jsonb, text) to service_role;
grant select on public.respondi_chave to service_role;

-- 7) Histórico: as respostas antigas do Respondi entram como funil 'historico' (guardadas, sem lead nem tarefa).
--    Importadas em 19/12/2026 (693 respostas) e limpas com respondi_valor().
insert into public.respondi_funis (funil, rotulo, dono, ativo) values ('historico', 'Histórico importado do Respondi (sem lead)', 'Claudia', false) on conflict do nothing;
update public.iscas_respostas set
  faturamento = public.respondi_valor(faturamento), funcionarios = public.respondi_valor(funcionarios), desafio = public.respondi_valor(desafio),
  motivo = public.respondi_valor(motivo), nome = public.respondi_valor(nome),
  extras = (select coalesce(jsonb_object_agg(k, public.respondi_valor(v)), '{}'::jsonb) from jsonb_each_text(extras) e(k, v)),
  bruto = (select coalesce(jsonb_object_agg(k, public.respondi_valor(v)), '{}'::jsonb) from jsonb_each_text(bruto) e(k, v))
where funil = 'historico';

-- 8) Funis de janeiro (desligados até a Mila ligar): evento online e turma nova da mentoria.
insert into public.respondi_funis (funil, rotulo, dono, revisa, ativo) values
  ('evento_online', 'Evento online (janeiro)', 'Claudia', null, false),
  ('mentoria_turma', 'Turma nova da Mentoria (janeiro)', 'Claudia', 'Camilla', false)
on conflict do nothing;
