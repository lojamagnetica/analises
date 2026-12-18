-- Lista dos relatórios enviados (arquivos na raiz da pasta de cada loja) numa consulta só.
-- Antes a tela abria uma listagem do Storage por loja (15+ ao mesmo tempo), que levava 3 a 10 s cada
-- e às vezes estourava o tempo: "Minhas lojas" e a Central ficavam em "Carregando…".
create or replace function public.relatorios_por_loja(ids uuid[])
returns table (portal_id uuid, nome text)
language sql stable security definer set search_path = public, storage as $$
  select public.portal_do_arquivo(o.name), split_part(o.name, '/', 2)
  from storage.objects o
  where o.bucket_id = 'relatorios'
    and split_part(o.name, '/', 1) = any (select x::text from unnest(ids) x)
    and split_part(o.name, '/', 3) = ''
    and public.pode_ver(public.portal_do_arquivo(o.name))
$$;
revoke all on function public.relatorios_por_loja(uuid[]) from public, anon;
grant execute on function public.relatorios_por_loja(uuid[]) to authenticated;
