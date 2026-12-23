-- G2c (23/12/2026), L8: o Link da Bio público usa a marca da loja (kit, fonte única: cores dos papéis e logo
-- principal) e a "Ação do mês" é a Campanha do mês em foco (status único: liberada, do preparo ou do início, o que vier
-- primeiro, até o fim; a da loja inteira primeiro). A foto do perfil continua da própria Bio.
set lock_timeout = '8s';
create or replace function public.bio_publica(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'slug', b.slug, 'perfil', b.perfil, 'blocos', b.blocos, 'aparencia', b.aparencia,
    'marca', (select jsonb_build_object('cores', k.identidade->'cores', 'logo', k.identidade->>'logo_img')
              from public.loja_marca_kit k where k.portal_id = b.portal_id and k.identidade is not null),
    'acao', (
      select jsonb_build_object('titulo', c.nome, 'resumo', nullif(c.chamada, ''), 'oferta', null, 'fim', c.fim)
      from public.loja_campanhas c
      where c.portal_id = b.portal_id and c.status = 'liberada'
        and (now() at time zone 'America/Recife')::date between least(c.preparo_desde, c.inicio) and c.fim
      order by (c.loja is null or c.loja = '') desc, c.inicio limit 1))
  from public.bio_paginas b
  where b.slug = lower(trim(p_slug)) and b.publicada
$$;
revoke execute on function public.bio_publica(text) from public;
grant execute on function public.bio_publica(text) to anon, authenticated;
