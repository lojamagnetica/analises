-- Kit da marca: a própria loja cadastra e edita o seu kit (logo, cores, nome e @) em loja_montadores.
-- Só a linha da coleção "Kit da marca"; as montagens de campanha continuam só com a equipe.
create policy montadores_kit_inserir on public.loja_montadores for insert
  with check (pode_ver(portal_id) and colecao = 'Kit da marca');
create policy montadores_kit_editar on public.loja_montadores for update
  using (pode_ver(portal_id) and colecao = 'Kit da marca')
  with check (pode_ver(portal_id) and colecao = 'Kit da marca');
