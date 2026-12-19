-- Aviso de lead novo dentro do Hub: a tarefa de contato que nasce do Respondi vem marcada como "lead novo"
-- (equipe_lembretes.tipo = 'lead_novo', com lead_id) e fica em destaque no Meu dia da responsável, com contador
-- de não lidos até o primeiro contato. Aplicação quente da consultoria e proposta B2B (palestras) destacam também
-- para a Camilla. O primeiro contato fecha todos os avisos do lead: o botão "Primeiro contato feito" no Meu dia
-- ou o lead sair da etapa Novo no funil.
set lock_timeout = '8s';

alter table public.equipe_lembretes add column if not exists tipo text;
alter table public.equipe_lembretes add column if not exists lead_id uuid references public.leads (id) on delete cascade;
create index if not exists equipe_lembretes_lead_novo on public.equipe_lembretes (responsavel) where tipo = 'lead_novo' and not feito;

-- Avisos que já estavam abertos, criados pelo Respondi, viram "lead novo".
update public.equipe_lembretes set tipo = 'lead_novo',
  lead_id = substring(link from 'lead=([0-9a-f-]{36})')::uuid
where criado_por = 'Respondi' and not feito and tipo is null and link ~ 'lead=[0-9a-f-]{36}'
  and exists (select 1 from public.leads l where l.id = substring(link from 'lead=([0-9a-f-]{36})')::uuid);

-- O lead saiu da etapa Novo (primeiro contato): fecha os avisos de lead novo dele, de todas as responsáveis.
create or replace function public.lead_novo_fechar() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.etapa is distinct from old.etapa and new.etapa <> 'Novo' then
    update public.equipe_lembretes set feito = true where lead_id = new.id and tipo = 'lead_novo' and not feito;
  end if;
  return new;
end $$;
drop trigger if exists lead_novo_fechar on public.leads;
create trigger lead_novo_fechar after update of etapa on public.leads for each row execute function public.lead_novo_fechar();

-- Recebimento do Respondi com o aviso de lead novo.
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
