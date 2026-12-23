-- G2c (23/12/2026), L9: o combinado que sai de uma reunião gravada fica ligado à reunião da agenda (vinculo_origem
-- 'reuniao', vinculo_id = reunioes.id), para a página Reuniões da loja mostrar os combinados de cada reunião lidos
-- da mesma linha. Vale para a aprovação na tela (lib/gravadas.ts) e para a liberação sozinha em 48h.
set lock_timeout = '8s';
do $$ declare d text; novo text; begin
  select pg_get_functiondef('public.liberar_em_48h()'::regprocedure) into d;
  if position('vinculo_origem' in d) > 0 then return; end if;
  novo := replace(d,
    $a$insert into public.loja_combinados (portal_id, texto, quem, prazo, impacta, origem, criado_por)
      select g.portal_id, trim(x->>'texto'), x->>'quem', nullif(x->>'prazo', '')::date,
             case when x->>'quem' = 'loja' then (x->>'impacta')::boolean end, 'reuniao', 'Liberada sozinha em 48h'$a$,
    $b$insert into public.loja_combinados (portal_id, texto, quem, prazo, impacta, origem, criado_por, vinculo_origem, vinculo_id)
      select g.portal_id, trim(x->>'texto'), x->>'quem', nullif(x->>'prazo', '')::date,
             case when x->>'quem' = 'loja' then (x->>'impacta')::boolean end, 'reuniao', 'Liberada sozinha em 48h',
             case when ra.id is not null then 'reuniao' end, ra.id::text$b$);
  novo := replace(novo,
    $a$from jsonb_array_elements(coalesce(g.combinados, '[]')) x where coalesce(trim(x->>'texto'), '') <> '';$a$,
    $b$from jsonb_array_elements(coalesce(g.combinados, '[]')) x
      left join lateral (select r.id from public.reunioes r where r.portal_id = g.portal_id
        and (r.data at time zone 'America/Recife')::date between coalesce(g.data, current_date) - 2 and coalesce(g.data, current_date) + 2
        order by r.data limit 1) ra on true
      where coalesce(trim(x->>'texto'), '') <> '';$b$);
  if novo = d then raise exception 'liberar_em_48h: trecho não encontrado'; end if;
  execute novo;
end $$;

-- Combinados antigos de reunião, sem a ligação: pela gravação aprovada que tem o mesmo texto e pela reunião da agenda
-- até 2 dias antes ou depois dela (uma vez só).
with g as (
  select gr.portal_id, gr.data, trim(x->>'texto') texto from reunioes_gravadas gr, jsonb_array_elements(coalesce(gr.combinados, '[]')) x
  where gr.status = 'aprovada' and gr.portal_id is not null and coalesce(trim(x->>'texto'), '') <> ''),
liga as (
  select distinct on (c.id) c.id cid, r.id rid from loja_combinados c join g on g.portal_id = c.portal_id and g.texto = c.texto
  join reunioes r on r.portal_id = c.portal_id and (r.data at time zone 'America/Recife')::date between g.data - 2 and g.data + 2
  where c.origem = 'reuniao' and c.vinculo_origem is null order by c.id, abs((r.data at time zone 'America/Recife')::date - g.data))
update loja_combinados c set vinculo_origem = 'reuniao', vinculo_id = liga.rid::text from liga where c.id = liga.cid;
