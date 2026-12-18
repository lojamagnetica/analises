-- Pedido da Camilla (14/12): a análise da semana sai com o que a loja mandou.
-- 1) Só o caixa trava: sai mesmo faltando até 1 dia de caixa (seg a sáb). Estoque e crediário viram opcionais:
--    se a loja mandou, o agente lê; se não, a análise sai e só pede o relatório no bloco de estoque.
-- 2) O aviso de domingo ("não recebemos os seus dados") vai só para quem ficou sem caixa (2 dias ou mais).
-- 3) Segunda às 6h o agente roda de novo para quem completou no domingo (repescagem), sem novo aviso às lojas.
-- 4) O lembrete de sábado cobra só o caixa; o estoque entra como "se tiver, mande".
set lock_timeout = '8s';

drop function if exists public.leitura_semana_domingo(boolean);

create or replace function public.leitura_semana_domingo(dry boolean default false, repescagem boolean default false)
 returns jsonb language plpgsql security definer
 set search_path to 'public', 'net', 'vault', 'storage'
as $function$
declare
  hoje date := (now() at time zone 'America/Recife')::date;
  -- A semana lida (segunda a sábado que passou). No domingo e na segunda é a mesma.
  seg date := hoje - ((extract(isodow from hoje)::int) - 1) - case when extract(isodow from hoje) = 7 then 0 else 7 end;
  r record; falta text[]; dias int; chave text; pessoas uuid[]; prontas text[] := '{}'; faltando text[] := '{}'; msg text; camilla uuid[]; aviso text; obs text;
begin
  select decrypted_secret into chave from vault.decrypted_secrets where name = 'aviso_chave';
  for r in select p.id, p.loja, ('gestao' = any (coalesce(p.menu_oculto, '{}'))) sem_gestao from portais p
            where p.ativo and p.tipo <> 'Curso'
              and (exists (select 1 from perfis f where f.portal_id = p.id and f.papel <> 'equipe')
                   or exists (select 1 from loja_caixa k where k.portal_id = p.id and k.dia >= hoje - 21)) loop
    -- Repescagem (segunda): só quem ainda não tem a análise desta semana.
    continue when repescagem and exists (select 1 from loja_leituras l where l.portal_id = r.id and l.semana = seg + 7);
    falta := '{}'; obs := null;
    if r.sem_gestao then
      if not exists (select 1 from loja_numeros_semana n where n.portal_id = r.id and n.semana = seg) then
        falta := falta || 'os números da semana'::text;
      end if;
    else
      select count(*) into dias from generate_series(seg, seg + 5, interval '1 day') d
       where dia_de_loja(d::date) and not exists (select 1 from loja_caixa c where c.portal_id = r.id and c.dia = d::date);
      if dias = 1 then obs := 'sem o caixa de 1 dia';
      elsif dias > 1 then falta := falta || ('o caixa de ' || dias || ' dias'); end if;
    end if;
    if coalesce(array_length(falta, 1), 0) = 0 then
      prontas := prontas || (r.loja || coalesce(' (' || obs || ')', ''));
      if not dry and chave is not null then
        perform net.http_post(
          url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/leitura-rascunho',
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', chave),
          body := jsonb_build_object('portal_id', r.id), timeout_milliseconds := 120000);
        -- Quem completou no domingo: o aviso de "não recebemos" sai do Início.
        if repescagem then
          update loja_combinados set status = 'substituido' where portal_id = r.id and origem = 'semana' and status = 'aberto';
        end if;
      end if;
    elsif not repescagem then
      msg := case when array_length(falta, 1) = 1 then falta[1]
                  else array_to_string(falta[1:array_length(falta, 1) - 1], ', ') || ' e ' || falta[array_length(falta, 1)] end;
      faltando := faltando || (r.loja || ': falta ' || msg);
      aviso := 'Infelizmente não recebemos os seus dados até sábado para a análise da semana (faltou ' || msg
        || '). Já comece a atualizar os dados desta semana para não perder o prazo de novo: '
        || case when r.sem_gestao then 'mande os números' else 'lance o caixa de todos os dias' end || ' até sábado.';
      if not dry and exists (select 1 from perfis f where f.portal_id = r.id and f.papel <> 'equipe') then
        update loja_combinados set status = 'substituido' where portal_id = r.id and origem = 'semana' and status = 'aberto';
        insert into loja_combinados (portal_id, texto, quem, prazo, impacta, origem, link, criado_por)
          values (r.id, aviso, 'loja', hoje + 6, false, 'semana', '/envios', 'Hub');
      end if;
      select array_agg(distinct f.id) into pessoas from perfis f
       where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id);
      if not dry and pessoas is not null then
        perform avisar_lojas(aviso, '/envios', pessoas);
      end if;
    end if;
  end loop;
  if not dry and (not repescagem or coalesce(array_length(prontas, 1), 0) > 0) then
    select array_agg(id) into camilla from perfis where papel = 'equipe' and aprova;
    insert into equipe_conversas (portal_id, tipo, texto, autor, autor_nome, para)
    select null, 'Pedido',
      case when repescagem then
        '📊 Análise da semana de ' || to_char(seg, 'DD/MM') || ' a ' || to_char(seg + 5, 'DD/MM') || ' (lojas que completaram no domingo)' || E'\n\n'
        || 'Montadas pelo agente agora (' || array_length(prontas, 1) || '), para você revisar e publicar: ' || array_to_string(prontas, ', ')
      else
        '📊 Análise da semana de ' || to_char(seg, 'DD/MM') || ' a ' || to_char(seg + 5, 'DD/MM') || E'\n\n'
        || 'Montadas pelo agente (' || coalesce(array_length(prontas, 1), 0) || '), para você revisar e publicar até segunda: '
        || coalesce(array_to_string(prontas, ', '), 'nenhuma') || E'\n\n'
        || 'Sem análise por falta de caixa (' || coalesce(array_length(faltando, 1), 0) || '; a loja já foi avisada no Hub do que faltou):' || E'\n• '
        || coalesce(array_to_string(faltando, E'\n• '), 'nenhuma')
      end,
      null, 'Assistente Magnética', c from unnest(camilla) c;
    perform avisar_equipe(camilla,
      case when repescagem then 'Análise da semana: mais ' || array_length(prontas, 1) || ' lojas prontas para revisar (completaram no domingo).'
      else 'Análise da semana: ' || coalesce(array_length(prontas, 1), 0) || ' lojas prontas para revisar e '
        || coalesce(array_length(faltando, 1), 0) || ' sem caixa. Detalhes nos seus lembretes.' end, '/equipe/conversas');
  end if;
  return jsonb_build_object('semana', seg, 'prontas', prontas, 'faltando', faltando);
end;
$function$;

create or replace function public.lembrete_fecha_semana(dry boolean default false)
 returns integer language plpgsql security definer
 set search_path to 'public', 'storage'
as $function$
declare
  hoje date := (now() at time zone 'America/Recife')::date;
  seg date := hoje - ((extract(isodow from hoje)::int) - 1);
  r record; pessoas uuid[]; enviados int := 0; dias int; erros int; falta text[]; msg text; extra text;
begin
  for r in select p.id, p.lojas, p.sem_relatorios from portais p
            where p.ativo and p.tipo <> 'Curso' and not (coalesce(p.menu_oculto, '{}') @> array['gestao']) loop
    falta := '{}'; extra := '';
    select count(*) into dias from generate_series(seg, hoje - 1, interval '1 day') d
     where dia_de_loja(d::date) and not exists (select 1 from loja_caixa c where c.portal_id = r.id and c.dia = d::date);
    if dias = 1 then falta := falta || 'o caixa de 1 dia'::text;
    elsif dias > 1 then falta := falta || ('o caixa de ' || dias || ' dias'); end if;
    select count(*) into erros from loja_caixa k where k.portal_id = r.id and k.dia between seg and hoje
       and caixa_com_problema(k, exists (select 1 from loja_equipe e where e.portal_id = r.id and e.ativo));
    if erros = 1 then falta := falta || 'corrigir 1 dia do caixa com número faltando ou que não bate'::text;
    elsif erros > 1 then falta := falta || ('corrigir ' || erros || ' dias do caixa com número faltando ou que não bate'); end if;
    continue when coalesce(array_length(falta, 1), 0) = 0;
    -- O estoque não trava a análise: só um convite, para quem tem relatório no sistema.
    if not r.sem_relatorios and not exists (select 1 from storage.objects o where o.bucket_id = 'relatorios' and split_part(o.name, '/', 1) = r.id::text
                      and split_part(o.name, '/', 2) = 'gestao' and split_part(o.name, '/', 4) = seg::text
                      and split_part(o.name, '/', 5) like 'estoque_linha\_\_%') then
      extra := ' Se tiver o relatório de estoque do sistema, mande também: a análise fica mais completa.';
    end if;
    select array_agg(distinct f.id) into pessoas from perfis f
     where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id);
    continue when pessoas is null;
    msg := 'Hoje é o último dia para mandar o caixa da semana. Falta: '
        || case when array_length(falta, 1) = 1 then falta[1]
                else array_to_string(falta[1:array_length(falta, 1) - 1], ', ') || ' e ' || falta[array_length(falta, 1)] end
        || '. Mandando hoje, a sua análise da semana chega na segunda. Sem isso, ela só vem na próxima semana.' || extra;
    if not dry then perform avisar_lojas(msg, '/envios', pessoas); end if;
    enviados := enviados + array_length(pessoas, 1);
  end loop;
  return enviados;
end;
$function$;

-- Segunda às 6h (Recife): repescagem de quem completou no domingo.
select cron.schedule('leitura-repescagem', '0 9 * * 1', 'select public.leitura_semana_domingo(false, true)');
