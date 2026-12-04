-- Início da vendedora: o /vez passa a juntar os outros links dela. Pela chave do /vez (vez_quem), devolve
-- o link da missão da semana dela (loja_missao_pessoas) e o da medição de Vendas por canal em andamento na loja.
-- Só leitura; sem nada encontrado, devolve null em cada campo e o card não aparece.
set lock_timeout = '8s';

create or replace function public.vez_atalhos(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with q as (select * from public.vez_quem(p_token)),
  hoje as (select (now() at time zone 'America/Recife')::date d)
  select case when not exists (select 1 from q) then null else jsonb_build_object(
    'missao', (select x.token from public.loja_missao_pessoas x join public.loja_missoes m on m.id = x.missao_id, q, hoje
               where x.pessoa_id = q.id and m.semana between hoje.d - 6 and hoje.d
               order by m.semana desc limit 1),
    'canais', (select c.token from public.loja_canais_medicao c, q, hoje
               where c.portal_id = q.portal_id and c.ativa and hoje.d between c.inicio and c.fim
               order by c.inicio desc limit 1)
  ) end
$$;
revoke execute on function public.vez_atalhos(uuid) from public;
grant execute on function public.vez_atalhos(uuid) to anon, authenticated;
