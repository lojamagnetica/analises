-- Conta de teste do perfil "Compradora do Calendário": a equipe confere a visão em "Ver 100% como a loja".
-- Quem compra de verdade não tem portal: é papel "comprador" + compra ativa em cal_compras (reembolso ou contestação corta).
set lock_timeout = '8s';
alter table public.portais add column if not exists so_calendario boolean not null default false;

-- Nenhum login pode ser ligado a essa conta: com portal, ele leria o conteúdo da mentoria.
create or replace function public.cal_conta_de_teste_sem_login() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.portal_id is not null and exists (select 1 from portais where id = new.portal_id and so_calendario) then
    raise exception 'Essa conta é só para conferir a visão da Compradora do Calendário: não recebe login.';
  end if;
  return new;
end $$;
revoke all on function public.cal_conta_de_teste_sem_login() from public, anon, authenticated;
create trigger cal_conta_de_teste_sem_login before insert or update of portal_id on public.perfis for each row execute function public.cal_conta_de_teste_sem_login();

insert into public.portais (id, loja, tipo, ativo, so_calendario) values ('00000000-0000-0000-0000-0000000ca1e2', '[teste] Compradora do Calendário', 'Mentoria', false, true) on conflict (id) do nothing;
