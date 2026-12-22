-- G2b, decisão 3 (conferida em 22/12/2026): post "das lojas juntas" num dia em que duas campanhas da mesma data valem
-- (uma por loja) fica na campanha da PRIMEIRA loja do portal (portais.lojas[1]). A ligação feita antes foi acertada à
-- mão uma vez, pela mesma regra, no portal conferido.
set lock_timeout = '8s';
create or replace function public.post_liga_campanha() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.campanha_id is not null and new.data is not null and not exists (
       select 1 from loja_campanhas c where c.id = new.campanha_id and new.data between least(c.preparo_desde, c.inicio) and c.fim) then
    new.campanha_id := null;
  end if;
  if new.campanha_id is null and new.data is not null then
    select c.id into new.campanha_id from loja_campanhas c left join portais pt on pt.id = c.portal_id
     where c.portal_id = new.portal_id and new.data between least(c.preparo_desde, c.inicio) and c.fim
       and (c.loja is null or c.loja = '' or new.loja is null or new.loja = c.loja)
     order by abs(new.data - c.inicio), c.inicio, (c.loja = pt.lojas[1]) desc nulls last, c.loja limit 1;
  end if;
  return new;
end $$;
