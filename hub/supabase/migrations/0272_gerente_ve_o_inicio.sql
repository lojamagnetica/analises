-- Link gerencial com o Início da loja: o gerente (perfis.gerente, com so_caixa) passa a ler o portal como a loja
-- (meta, placar, campanha, conteúdo e planejamento). As páginas que ele abre continuam limitadas no Hub (ACESSO_GERENTE).
-- O acesso só de envios e o de vendedora seguem sem pode_ver. Pedido da MILA, 16/12/2026.
set lock_timeout = '8s';
create or replace function public.pode_ver(p uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select public.is_equipe() or (p is not null and p = public.meu_portal()
    and (not public.so_caixa() or coalesce((select gerente from public.perfis where id = auth.uid()), false))
    and not coalesce((select acesso_pausado from public.portais where id = p), false))
$function$;
