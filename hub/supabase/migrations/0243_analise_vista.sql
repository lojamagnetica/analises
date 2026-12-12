-- Análise do Instagram nos atalhos do Início até a loja marcar que viu (MILA, 11/12/2026).
-- As análises já liberadas contam como vistas: o atalho vale para as lojas novas.
alter table public.loja_analise_perfil add column if not exists vista_em timestamptz;
update public.loja_analise_perfil set vista_em = coalesce(liberada_em, now()) where status = 'liberada' and vista_em is null;

create or replace function public.analise_vista(p uuid, vista boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_equipe() or public.pode_ver(p)) then raise exception 'sem acesso'; end if;
  update public.loja_analise_perfil set vista_em = case when vista then now() else null end
  where portal_id = p and status = 'liberada';
end $$;
revoke all on function public.analise_vista(uuid, boolean) from public;
grant execute on function public.analise_vista(uuid, boolean) to authenticated;
