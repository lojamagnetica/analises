-- Análise de Instagram vira tarefa (interligação dos dados, item 5).
-- Quando a Camilla libera a análise (status passa a 'liberada'), cada correção vira um combinado da loja
-- (quem = loja, rotina, prazo até o fim da semana seguinte), que aparece no Plano/Meu dia e no Conteúdo da semana.
-- Antes da liberação nada é criado: a assinatura da Camilla continua sendo a porteira. Liberar de novo não duplica.
set lock_timeout = '8s';
create or replace function public.analise_vira_tarefa() returns trigger language plpgsql security definer set search_path = public as $$
declare c jsonb; i int := 0; prazo date;
begin
  if new.status = 'liberada' and coalesce(old.status, '') <> 'liberada' then
    -- Até o domingo da semana seguinte.
    prazo := (now() at time zone 'America/Recife')::date + (14 - extract(isodow from (now() at time zone 'America/Recife'))::int);
    for c in select * from jsonb_array_elements(coalesce(new.dados->'correcoes', '[]'::jsonb)) loop
      i := i + 1;
      if coalesce(trim(c->>'titulo'), '') = '' then continue; end if;
      if exists (select 1 from public.loja_combinados where portal_id = new.portal_id and vinculo_origem = 'analise_perfil' and texto = left('Instagram: ' || trim(c->>'titulo'), 300)) then continue; end if;
      insert into public.loja_combinados (portal_id, texto, quem, prazo, status, origem, criado_por, link, impacta, vinculo_origem, vinculo_id)
      values (new.portal_id, left('Instagram: ' || trim(c->>'titulo'), 300), 'loja',
        case when c->>'prazo' = 'Fazer agora' then (now() at time zone 'America/Recife')::date + 3 else prazo end,
        'aberto', 'analise', 'Análise do perfil', '/conteudo', false, 'analise_perfil', new.portal_id::text || ':' || i);
    end loop;
  end if;
  return new;
end $$;
create trigger analise_vira_tarefa after update of status on public.loja_analise_perfil
  for each row execute function public.analise_vira_tarefa();
