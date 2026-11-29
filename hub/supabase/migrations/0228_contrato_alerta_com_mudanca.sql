-- Modelo de contrato alterado: o alerta para a Camilla e a Claudia já diz o que mudou (as linhas novas)
-- e o link abre o histórico com essa alteração aberta.
set lock_timeout = '8s';
create or replace function public.contrato_modelo_mudou() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record; quem text; o_que text[] := '{}'; acao text; para uuid[]; v_id bigint; novas text;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  if tg_op = 'UPDATE' then
    if new.texto is not distinct from old.texto and new.titulo is not distinct from old.titulo and new.aprovado is not distinct from old.aprovado then
      return new;
    end if;
    if new.texto is distinct from old.texto then o_que := array_append(o_que, 'o texto'); end if;
    if new.titulo is distinct from old.titulo then o_que := array_append(o_que, 'o título'); end if;
    if new.aprovado is distinct from old.aprovado then o_que := array_append(o_que, case when new.aprovado then 'marcou como aprovado' else 'tirou a aprovação' end); end if;
    acao := 'alterou ' || array_to_string(o_que, ', ');
    -- As linhas que entraram ou mudaram no texto.
    if new.texto is distinct from old.texto then
      select string_agg(l, ' / ') into novas from unnest(string_to_array(coalesce(new.texto, ''), E'\n')) l
       where btrim(l) <> '' and not (l = any (string_to_array(coalesce(old.texto, ''), E'\n')));
      if novas is null then novas := 'tirou trechos do texto'; end if;
    end if;
  elsif tg_op = 'INSERT' then
    acao := 'criou o modelo';
  else
    acao := 'excluiu o modelo';
  end if;
  quem := coalesce((select nome from perfis where id = auth.uid()), 'Alguém direto no banco');
  insert into contrato_modelo_versoes (plano_id, titulo, texto, aprovado, acao, por_id, por_nome)
    values (r.plano_id, r.titulo, r.texto, r.aprovado, acao, auth.uid(), quem) returning id into v_id;
  begin
    select array_agg(id) into para from perfis where papel = 'equipe' and (aprova or monta);
    if para is not null then
      insert into novidades (tipo, texto, link, para) values ('contrato',
        left('📝 ' || quem || ' ' || acao || ' · ' || coalesce(r.titulo, r.plano_id) || coalesce(' · O que mudou: ' || novas, ''), 600),
        '/empresa/contratos?plano=' || r.plano_id || '&versao=' || v_id, para);
    end if;
  exception when others then
    raise warning 'contrato_modelo_mudou: %', sqlerrm;
  end;
  return r;
end $$;
