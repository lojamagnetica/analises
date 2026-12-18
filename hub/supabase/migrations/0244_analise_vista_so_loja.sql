-- Só o acesso do lojista marca a análise como vista: a Camilla e o time abrindo não tiram o aviso laranja.
create or replace function public.analise_vista(p uuid, vista boolean default true) returns void language plpgsql security definer set search_path = public as $$
begin
  if public.is_equipe() then return; end if;
  if not public.pode_ver(p) then raise exception 'sem acesso'; end if;
  update public.loja_analise_perfil set vista_em = case when vista then now() else null end where portal_id = p and status = 'liberada';
end $$;
