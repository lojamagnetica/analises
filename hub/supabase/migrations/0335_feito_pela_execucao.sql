-- G2b (22/12/2026), L7: a execução manda no "feito". Item do Plano do mês com posts ligados (loja_posts.plano_item_id)
-- fica feito sozinho quando todos os posts estão publicados e volta para aberto se um deles deixar de estar.
-- Feito à mão só vale para item sem post (ação na loja, vitrine). Post que não vai sair: a loja tira ou troca o post.
set lock_timeout = '8s';

create or replace function public.plano_item_pela_execucao(p_item uuid) returns void
language plpgsql security definer set search_path = public as $$
declare total int; publicados int;
begin
  if p_item is null then return; end if;
  select count(*), count(*) filter (where status = 'Publicado') into total, publicados from loja_posts where plano_item_id = p_item;
  if total = 0 then return; end if;
  if publicados = total then
    update plano_mensal_itens set status = 'feito', feito_em = coalesce(feito_em, now()) where id = p_item and status = 'aberto';
  else
    update plano_mensal_itens set status = 'aberto', feito_em = null where id = p_item and status = 'feito';
  end if;
end $$;

create or replace function public.post_muda_execucao() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.plano_item_pela_execucao(old.plano_item_id); end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.plano_item_id is distinct from old.plano_item_id) then
    perform public.plano_item_pela_execucao(new.plano_item_id); end if;
  return null;
end $$;
create or replace trigger loja_posts_execucao after insert or update of status, plano_item_id or delete on public.loja_posts
  for each row execute function public.post_muda_execucao();

-- Ninguém marca feito à mão um item que ainda tem post por publicar (status é verdade em todas as telas).
create or replace function public.plano_item_feito_confere() returns trigger language plpgsql security definer set search_path = public as $$
declare falta int;
begin
  if new.status = 'feito' and old.status is distinct from 'feito' then
    select count(*) into falta from loja_posts where plano_item_id = new.id and status is distinct from 'Publicado';
    if falta > 0 then raise exception 'Faltam % % para publicar: o item fica feito sozinho quando %.', falta,
      case when falta = 1 then 'post' else 'posts' end, case when falta = 1 then 'ele for publicado' else 'todos forem publicados' end; end if;
  end if;
  return new;
end $$;
create or replace trigger plano_itens_feito_confere before update of status on public.plano_mensal_itens
  for each row execute function public.plano_item_feito_confere();

-- Itens que já têm todos os posts publicados ficam feitos agora (uma vez).
select public.plano_item_pela_execucao(i.id) from plano_mensal_itens i where i.status in ('aberto', 'feito')
  and exists (select 1 from loja_posts p where p.plano_item_id = i.id);
