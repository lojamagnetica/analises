-- Atalhos do Início em laranja para TODOS os Hubs: sempre que a equipe (ou um agente) atualiza uma área, o atalho dela
-- fica laranja até a própria lojista abrir pelo acesso dela (loja_atalho_visto, 0254). O que a própria loja muda não acende
-- o laranja; a equipe abrindo (inclusive "ver como a loja") não apaga. Pedido da MILA, 16/12/2026.
set lock_timeout = '8s';

create table if not exists public.loja_atalho_novidade (
  portal_id uuid not null references public.portais(id) on delete cascade,
  chave text not null,
  atualizado_em timestamptz not null default now(),
  primary key (portal_id, chave)
);
alter table public.loja_atalho_novidade enable row level security;
drop policy if exists atalho_novidade_ler on public.loja_atalho_novidade;
create policy atalho_novidade_ler on public.loja_atalho_novidade for select using (public.pode_ver(portal_id));
-- Sem política de escrita: só o gatilho abaixo grava.

-- Gatilho genérico: os argumentos são os endereços dos atalhos que a tabela alimenta.
create or replace function public.trg_atalho_novidade() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; antes jsonb; ch text;
begin
  -- Mudança feita pela própria loja não é novidade para ela.
  if auth.uid() is not null and not public.is_equipe() then return null; end if;
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if r->>'portal_id' is null then return null; end if;
  -- Só o que mudou de verdade (fora a data de atualização).
  if tg_op = 'UPDATE' then
    antes := to_jsonb(old) - 'updated_at';
    if antes = (r - 'updated_at') then return null; end if;
  end if;
  -- Rascunho, área fechada ou desligada: a loja ainda não vê, então não acende.
  if r ? 'liberado' and (r->>'liberado')::boolean is false then return null; end if;
  if r ? 'ativo' and (r->>'ativo')::boolean is false then return null; end if;
  if tg_table_name = 'loja_campanhas' and r->>'status' is distinct from 'liberada'
     and (tg_op <> 'UPDATE' or to_jsonb(old)->>'status' is distinct from 'liberada') then return null; end if;
  foreach ch in array tg_argv loop
    insert into loja_atalho_novidade (portal_id, chave, atualizado_em) values ((r->>'portal_id')::uuid, ch, now())
      on conflict (portal_id, chave) do update set atualizado_em = now();
  end loop;
  return null;
end $$;

drop trigger if exists atalho_novidade on public.loja_campanhas;
create trigger atalho_novidade after insert or update or delete on public.loja_campanhas
  for each row execute function public.trg_atalho_novidade('/campanhas', '/campanha');
drop trigger if exists atalho_novidade on public.loja_ciclo;
create trigger atalho_novidade after insert or update on public.loja_ciclo
  for each row execute function public.trg_atalho_novidade('/ciclo');
drop trigger if exists atalho_novidade on public.loja_calendario;
create trigger atalho_novidade after insert or update on public.loja_calendario
  for each row execute function public.trg_atalho_novidade('/campanha/calendario');
drop trigger if exists atalho_novidade on public.loja_montadores;
create trigger atalho_novidade after insert or update on public.loja_montadores
  for each row execute function public.trg_atalho_novidade('/conteudo/montador');
drop trigger if exists atalho_novidade on public.loja_posts;
create trigger atalho_novidade after insert or update or delete on public.loja_posts
  for each row execute function public.trg_atalho_novidade('/conteudo/semana');
drop trigger if exists atalho_novidade on public.loja_mural;
create trigger atalho_novidade after insert or update on public.loja_mural
  for each row execute function public.trg_atalho_novidade('/mural');
