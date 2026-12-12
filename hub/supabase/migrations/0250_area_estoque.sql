-- Área "Estoque e compras": nasce com cadeado em todas as lojas (e nas novas).
update public.portais set menu_trancado = array_append(coalesce(menu_trancado, '{}'), 'estoque')
  where not ('estoque' = any(coalesce(menu_trancado, '{}')));
alter table public.portais alter column menu_trancado set default '{conteudo,marca,estoque}'::text[];
