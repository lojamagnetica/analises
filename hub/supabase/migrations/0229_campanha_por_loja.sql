-- Portal com mais de uma loja (ex.: feminina e masculina): cada loja tem a sua campanha e os seus posts.
-- loja vazia = das lojas juntas (as peças de collab aparecem nas duas).
alter table public.loja_campanhas add column if not exists loja text;
alter table public.loja_posts add column if not exists loja text;
create index if not exists loja_posts_portal_loja on public.loja_posts (portal_id, loja);
