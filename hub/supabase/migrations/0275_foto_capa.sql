-- Foto da loja no topo do Início, na Leitura da semana e no cabeçalho da vendedora (pele 2026).
-- A foto fica no bucket público "marcas", na pasta da loja; o caminho fica em portais.foto_capa.
-- Sem foto, o Hub mostra a seda bordô da marca (nunca foto de banco).
set lock_timeout = '8s';
alter table public.portais add column if not exists foto_capa text;

-- A loja (ou a equipe) troca a foto: só um caminho da pasta da própria loja.
create or replace function public.portal_foto_capa(p uuid, p_foto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.pode_ver(p) then raise exception 'Sem permissão.'; end if;
  if coalesce(p_foto, '') <> '' and split_part(p_foto, '/', 1) <> p::text then raise exception 'Foto fora da pasta da loja.'; end if;
  update portais set foto_capa = nullif(p_foto, '') where id = p;
end $$;
revoke all on function public.portal_foto_capa(uuid, text) from public, anon;
grant execute on function public.portal_foto_capa(uuid, text) to authenticated;

-- O link da vendedora (sem login) mostra a foto da loja no cabeçalho.
create or replace function public.vez_capa(p_token uuid) returns text
language sql stable security definer set search_path = public as $$
  select p.foto_capa from public.vez_quem(p_token) q join public.portais p on p.id = q.portal_id
$$;
revoke all on function public.vez_capa(uuid) from public;
grant execute on function public.vez_capa(uuid) to anon, authenticated;
