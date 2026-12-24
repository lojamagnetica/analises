-- G2c (23/12/2026), L9, decisão 2: só os combinados da loja com o time vão para a parede (Mural). O combinado não tinha
-- como dizer se é com o time ou só com a dona; a dona ou a gestora marca no próprio Mural ("Pôr na parede do time").
-- Sem marca, nada vai para a parede (o combinado só da dona com a Camilla nunca aparece para o time).
set lock_timeout = '8s';
alter table public.loja_combinados add column if not exists no_mural boolean not null default false;

-- Pôr ou tirar da parede: a equipe, a dona e a gestora (nunca o acesso de vendedora).
create or replace function public.combinado_no_mural(p_id uuid, p_sim boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare c loja_combinados%rowtype;
begin
  select * into c from loja_combinados where id = p_id;
  if not found then raise exception 'Combinado não encontrado.'; end if;
  if not (public.is_equipe() or (public.pode_ver(c.portal_id)
      and not coalesce((select vendedora from perfis where id = auth.uid()), false))) then
    raise exception 'Só a dona, a gestora ou a equipe põe o combinado na parede.';
  end if;
  if c.quem <> 'loja' then raise exception 'Só combinado da loja vai para a parede do time.'; end if;
  update loja_combinados set no_mural = p_sim where id = p_id;
  return p_sim;
end $$;
revoke all on function public.combinado_no_mural(uuid, boolean) from public, anon;
grant execute on function public.combinado_no_mural(uuid, boolean) to authenticated;
