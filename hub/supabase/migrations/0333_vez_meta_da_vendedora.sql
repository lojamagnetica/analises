-- G2b (22/12/2026): a meta de cada vendedora tem fonte única. O aplicativo da Lista da vez deixa de dividir a meta da
-- loja no banco com outra regra: recebe só o necessário do plano (canais, ajustes, base e crescimento) e o time ativo
-- (id, loja e função, sem nomes) e faz a mesma conta das telas (metasDasVendedoras em lib/metas-vendedoras.ts).
set lock_timeout = '8s';
do $$ declare d text; novo text; begin
  select pg_get_functiondef('public.vez_painel(uuid)'::regprocedure) into d;
  if position('''meta_plano''' in d) > 0 then return; end if;
  novo := replace(d,
    $a$'plano', jsonb_build_object('meta_loja', meta,$a$,
    $b$'meta_plano', jsonb_build_object('canais', coalesce(plano->'canais', '[]'::jsonb), 'metas', coalesce(plano->'metas', '{}'::jsonb),
      'base', plano->'base', 'crescimento', plano->'crescimento'),
    'time', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'loja', e.loja, 'funcao', e.funcao))
      from public.loja_equipe e where e.portal_id = q.portal_id and coalesce(e.ativo, true)), '[]'::jsonb),
    'plano', jsonb_build_object('meta_loja', meta,$b$);
  if novo = d then raise exception 'vez_painel: trecho do plano não encontrado'; end if;
  execute novo;
end $$;
