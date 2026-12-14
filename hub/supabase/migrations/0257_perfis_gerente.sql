-- Link gerencial: acesso de quem gerencia a loja (ex.: gestor do varejo), com link fixo como o da vendedora.
-- Vê só: Resultado e meta, Fechamento de caixa (lança o caixa da semana no sábado), Planejamento do mês,
-- Conteúdo e Montador de carrossel, e Fale com a Camilla. Marcado na Equipe › portal › Quem acessa.
-- Pedido da MILA, 14/12/2026.
set lock_timeout = '8s';
alter table perfis add column if not exists gerente boolean not null default false;
comment on column perfis.gerente is 'Link gerencial (com so_caixa): Resultado e meta, Fechamento de caixa, Planejamento do mês, Conteúdo, Montador e Fale com a Camilla. Pode ter link fixo.';

-- O link fixo passa a valer também para o gerente.
create or replace function public.acesso_link_gerar(p_user uuid, p_trocar boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_portal uuid; v_token uuid;
begin
  if not is_equipe() then raise exception 'Só a equipe pode gerar o link.'; end if;
  select portal_id into v_portal from perfis where id = p_user and (vendedora = true or gerente = true) and papel <> 'equipe';
  if v_portal is null then raise exception 'O link fixo é só para quem está marcada como vendedora ou gerente num portal.'; end if;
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
