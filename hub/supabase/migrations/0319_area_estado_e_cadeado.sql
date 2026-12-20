-- Estado da área = um só (ficha e portal). O portal fecha a área se ela tem cadeado (portais.menu_trancado) OU
-- se o estado não é "liberada"; a ficha mostra o mesmo (com cadeado aparece "Com cadeado", nunca "Liberada").
-- Liberar a área tira o cadeado junto, para "Liberada" na ficha ser sempre aberta no portal.
create or replace function public.area_liberada_tira_cadeado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'liberada' then
    update portais set menu_trancado = array_remove(menu_trancado, new.area)
    where id = new.portal_id and new.area = any(coalesce(menu_trancado, '{}'));
  end if;
  return new;
end $$;
do $$ begin
  create trigger loja_area_estado_cadeado after insert or update of estado on public.loja_area_estado
    for each row execute function public.area_liberada_tira_cadeado();
exception when duplicate_object then null; end $$;
