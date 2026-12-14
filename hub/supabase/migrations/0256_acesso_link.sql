-- Link fixo de entrar da vendedora: um endereço pessoal que não vence e entra no app dela sem e-mail nem senha.
-- O link só vale para conta marcada como vendedora e ligada ao portal; "Trocar link" anula o anterior e
-- "Remover" (tirar a pessoa do portal) também. Quem abre o link é a função entrar-link. Pedido da MILA, 13/12/2026.
set lock_timeout = '8s';

create table if not exists public.acesso_link (
  user_id uuid primary key references auth.users(id) on delete cascade,
  portal_id uuid not null references public.portais(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);
alter table public.acesso_link enable row level security;
drop policy if exists acesso_link_equipe on public.acesso_link;
create policy acesso_link_equipe on public.acesso_link for select using (is_equipe());

-- A equipe gera (ou troca) o link de uma vendedora do portal. Devolve o token.
create or replace function public.acesso_link_gerar(p_user uuid, p_trocar boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_portal uuid; v_token uuid;
begin
  if not is_equipe() then raise exception 'Só a equipe pode gerar o link.'; end if;
  select portal_id into v_portal from perfis where id = p_user and vendedora = true and papel <> 'equipe';
  if v_portal is null then raise exception 'O link fixo é só para quem está marcada como vendedora num portal.'; end if;
  insert into acesso_link (user_id, portal_id) values (p_user, v_portal)
  on conflict (user_id) do update set
    portal_id = excluded.portal_id,
    token = case when p_trocar or acesso_link.portal_id <> excluded.portal_id then gen_random_uuid() else acesso_link.token end,
    criado_em = case when p_trocar or acesso_link.portal_id <> excluded.portal_id then now() else acesso_link.criado_em end
  returning token into v_token;
  return v_token;
end $$;
revoke all on function public.acesso_link_gerar(uuid, boolean) from public, anon;
grant execute on function public.acesso_link_gerar(uuid, boolean) to authenticated;
