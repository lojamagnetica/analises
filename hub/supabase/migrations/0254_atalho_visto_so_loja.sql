-- Atalhos do Início em laranja ("tem novidade"): quando a lojista abriu cada um fica no banco, e só o acesso da
-- própria loja marca. A Camilla e o time abrindo (inclusive "ver como loja") nunca tiram o laranja (MILA, 12/12/2026).
set lock_timeout = '8s';

create table if not exists public.loja_atalho_visto (
  portal_id uuid not null references public.portais(id) on delete cascade,
  chave text not null,
  visto_em timestamptz not null default now(),
  primary key (portal_id, chave)
);
alter table public.loja_atalho_visto enable row level security;
drop policy if exists atalho_visto_ler on public.loja_atalho_visto;
create policy atalho_visto_ler on public.loja_atalho_visto for select using (public.pode_ver(portal_id));
-- Sem política de escrita: só a função abaixo grava.

create or replace function public.atalho_visto(p uuid, p_chave text, p_em timestamptz default null) returns void
language plpgsql security definer set search_path = public as $$
declare em timestamptz := least(coalesce(p_em, now()), now());
begin
  if public.is_equipe() then return; end if;
  if not public.pode_ver(p) then raise exception 'sem acesso'; end if;
  if p_chave is null or length(p_chave) > 120 then return; end if;
  insert into loja_atalho_visto (portal_id, chave, visto_em) values (p, p_chave, em)
    on conflict (portal_id, chave) do update set visto_em = greatest(loja_atalho_visto.visto_em, excluded.visto_em);
end $$;
revoke all on function public.atalho_visto(uuid, text, timestamptz) from public, anon;
grant execute on function public.atalho_visto(uuid, text, timestamptz) to authenticated;
