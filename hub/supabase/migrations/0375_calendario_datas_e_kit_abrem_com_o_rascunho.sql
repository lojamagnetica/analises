-- Camilla, 27/12/2026: o Calendário de datas (13) e o Kit (14) abrem para as mentoradas junto com a liberação do rascunho.
-- O rascunho pode trazer `modulo.situacao = "liberado"`; sem isso, o cadeado continua como está. Nunca coloca cadeado.
set lock_timeout = '8s';
create or replace function public.cal_rascunho_liberar(p int[]) returns int[] language plpgsql security definer set search_path to 'public' as $$
declare r cal_rascunho; feitos int[] := '{}';
begin
  if not pode_aprovar() then raise exception 'Só a Camilla libera o rascunho.'; end if;
  for r in select * from cal_rascunho where modulo_id = any(p) and liberado_em is null order by modulo_id for update loop
    insert into cal_historico (modulo_id, dados, trocado_por) select r.modulo_id, jsonb_build_object(
      'modulo', (select to_jsonb(m) from cal_modulos m where m.id = r.modulo_id), 'conteudo', (select to_jsonb(c) from cal_conteudo c where c.modulo_id = r.modulo_id),
      'aulas', (select jsonb_agg(to_jsonb(a) order by a.ordem) from cal_aulas a where a.modulo_id = r.modulo_id and a.ativa),
      'opcoes', (select jsonb_agg(to_jsonb(o) order by o.letra) from cal_opcoes o where o.modulo_id = r.modulo_id)), auth.uid();
    update cal_modulos set titulo = coalesce(r.dados #>> '{modulo,titulo}', titulo), resumo = coalesce(r.dados #>> '{modulo,resumo}', resumo),
      situacao = case when r.dados #>> '{modulo,situacao}' = 'liberado' then 'liberado' else situacao end where id = r.modulo_id;
    insert into cal_conteudo (modulo_id, pdf_branco, pdf_exemplo, dados) values (r.modulo_id, r.dados ->> 'pdf_branco', r.dados ->> 'pdf_exemplo', coalesce(r.dados -> 'conteudo', '{}'))
      on conflict (modulo_id) do update set pdf_branco = excluded.pdf_branco, pdf_exemplo = excluded.pdf_exemplo, dados = excluded.dados;
    if r.dados ? 'aulas' then
      update cal_aulas set ativa = false where modulo_id = r.modulo_id;
      insert into cal_aulas (id, modulo_id, ordem, titulo, video_url, dados, ativa)
        select a ->> 'id', r.modulo_id, (a ->> 'ordem')::int, a ->> 'titulo', a ->> 'video_url', a -> 'dados', true from jsonb_array_elements(r.dados -> 'aulas') a
        on conflict (id) do update set ordem = excluded.ordem, titulo = excluded.titulo, video_url = excluded.video_url, dados = excluded.dados, ativa = true;
    end if;
    insert into cal_opcoes (modulo_id, letra, nome, dados)
      select r.modulo_id, o ->> 'letra', o ->> 'nome', o -> 'dados' from jsonb_array_elements(coalesce(r.dados -> 'opcoes', '[]')) o
      on conflict (modulo_id, letra) do update set nome = excluded.nome, dados = excluded.dados;
    update cal_rascunho set liberado_em = now(), liberado_por = auth.uid() where modulo_id = r.modulo_id;
    feitos := feitos || r.modulo_id;
  end loop;
  return feitos;
end $$;

update public.cal_rascunho set dados = jsonb_set(dados, '{modulo,situacao}', '"liberado"'), atualizado_em = now() where modulo_id in (13, 14) and liberado_em is null;
