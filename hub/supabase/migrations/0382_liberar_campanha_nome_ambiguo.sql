-- Liberar campanha falhava com 'column reference "nome" is ambiguous': a variável e a coluna tinham o mesmo nome.
-- Só o "returning" mudou (loja_campanhas.nome) e a leitura do nome de quem libera; o checklist e as permissões são os mesmos.
set lock_timeout = '8s';

create or replace function public.liberar_operacional(p_tipo text, p_id text)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare falta jsonb; reg uuid; pid uuid; tit text; quem text;
begin
  if not public.pode_montar() then raise exception 'Só a equipe que monta libera.'; end if;
  falta := public.checklist_operacional(p_tipo, p_id);
  if jsonb_array_length(falta) > 0 then raise exception 'Checklist incompleto: %', falta; end if;
  select coalesce(nullif(p.nome, ''), p.email) into quem from perfis p where p.id = auth.uid();
  if p_tipo = 'placar' then
    update loja_ciclo set liberado = true, liberado_por = auth.uid(), liberado_em = now(), updated_at = now() where portal_id = p_id::uuid returning portal_id into pid;
    tit := 'Placar dos 90 dias';
  elsif p_tipo = 'campanha' then
    update loja_campanhas c set status = 'liberada', aprovada_em = current_date, liberado_por = auth.uid(), liberado_em = now(), updated_at = now()
      where c.id = p_id::uuid returning c.portal_id, c.nome into pid, tit;
  elsif p_tipo = 'reuniao_gestao' then
    update loja_reunioes set dados = coalesce(dados, '{}'::jsonb) || '{"validado": true}'::jsonb where id = p_id::uuid returning portal_id into pid;
    tit := 'Reunião de gestão';
  end if;
  if pid is null then raise exception 'Nada mudou no banco.'; end if;
  insert into liberacoes_registro (natureza, tipo, item_id, portal_id, titulo, checklist, liberado_por_nome)
    values ('operacional', p_tipo, p_id, pid, tit, '[]'::jsonb, quem) returning id into reg;
  return reg;
end $function$;
