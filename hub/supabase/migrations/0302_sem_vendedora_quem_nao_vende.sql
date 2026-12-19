-- Venda sem vendedora (B1): nome do relatório que é de alguém do time que não vende (marketing, caixa, financeiro, estoque)
-- não vira pendência. Pedido da MILA (19/12/2026): a "Beatriz" do caixa é a Bia do marketing.
-- Casa pelo primeiro nome igual, ou pelo apelido curto (até 4 letras) com a mesma inicial (Bia = Beatriz).
set lock_timeout = '8s';
create or replace function public.caixa_sem_vendedora(p_portal uuid, p_de date, p_ate date) returns table (
  caixa_id uuid, dia date, loja text, situacao text, valor numeric, nomes text[])
language sql stable security definer set search_path = public as $$
  with c as (
    select c.* from loja_caixa c join portais p on p.id = c.portal_id
    where c.portal_id = p_portal and c.dia between p_de and p_ate and coalesce(c.faturamento, 0) > 0
      and not coalesce(p.sem_equipe, false) and public.pode_ver(p_portal)
  ),
  nao_vende as (
    select translate(lower(split_part(btrim(e.nome), ' ', 1)), 'áàâãéêíóôõúç', 'aaaaeeiooouc') primeiro from loja_equipe e
    where e.portal_id = p_portal and coalesce(e.ativo, true)
      and coalesce(e.funcao, '') ~* '(mkt|marketing|caixa|financ|estoque|administra|conte[úu]do|social)'
      and coalesce(e.funcao, '') !~* 'vend'
  )
  select c.id, c.dia, coalesce(c.loja, ''), 'sem_vendedora', c.faturamento, '{}'::text[]
  from c where jsonb_array_length(coalesce(c.vendedoras, '[]'::jsonb)) = 0
  union all
  select c.id, c.dia, coalesce(c.loja, ''), 'sem_identificar',
    sum(coalesce((v->>'faturamento')::numeric, 0)), array_agg(distinct coalesce(nullif(v->>'nome', ''), 'Outras vendas'))
  from c, jsonb_array_elements(coalesce(c.vendedoras, '[]'::jsonb)) v
  where coalesce(v->>'pessoa_id', '') = '' and coalesce((v->>'faturamento')::numeric, 0) > 0
    and lower(coalesce(v->>'nome', '')) !~ '(dona|propriet|s[óo]ci|online|site|instagram|delivery|e-?commerce)'
    and not exists (select 1 from nao_vende n, lateral (select translate(lower(split_part(btrim(coalesce(v->>'nome', '')), ' ', 1)), 'áàâãéêíóôõúç', 'aaaaeeiooouc') nome) x
      where x.nome <> '' and (x.nome = n.primeiro or (length(n.primeiro) <= 4 and left(x.nome, 1) = left(n.primeiro, 1))))
  group by c.id, c.dia, c.loja
  order by 2, 3
$$;
revoke all on function public.caixa_sem_vendedora(uuid, date, date) from public, anon;
grant execute on function public.caixa_sem_vendedora(uuid, date, date) to authenticated;
