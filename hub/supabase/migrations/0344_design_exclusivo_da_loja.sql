-- Modelo exclusivo de uma loja (23/12/2026): modelos_design.portal_id diz de qual loja ele é.
-- Com portal_id, só aquela loja (e a equipe) vê o modelo; sem, vale a pasta do segmento, como antes.
-- A ligação de cada modelo exclusivo à loja dona é feita pela equipe no banco (sem nome de cliente aqui).
set lock_timeout = '8s';
alter table public.modelos_design add column if not exists portal_id uuid references public.portais(id);
drop policy if exists design_ler on public.modelos_design;
create policy design_ler on public.modelos_design for select to authenticated
  using ((liberado and (portal_id is null or public.pode_ver(portal_id))) or public.is_equipe());
