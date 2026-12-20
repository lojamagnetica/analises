-- Selo "⟳ Em atualização": a equipe liga e desliga por superfície (card, bloco, área) do portal de qualquer loja,
-- sem deploy. O selo não esconde o dado: só avisa que aquele número está sendo corrigido. Desligado, some.
-- loja = '' vale para todas as visões; com o nome de uma loja, aparece na visão dela e na das lojas juntas.
create table if not exists public.portal_em_atualizacao (
  portal_id uuid not null references public.portais(id),
  superficie text not null,
  loja text not null default '',
  ligado boolean not null default true,
  nota text,
  ligado_por uuid,
  ligado_em timestamptz not null default now(),
  primary key (portal_id, superficie, loja)
);
alter table public.portal_em_atualizacao enable row level security;
do $$ begin
  create policy portal_em_atualizacao_ver on public.portal_em_atualizacao for select to authenticated using (public.is_equipe() or public.pode_ver(portal_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy portal_em_atualizacao_equipe_ins on public.portal_em_atualizacao for insert to authenticated with check (public.is_equipe());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy portal_em_atualizacao_equipe_upd on public.portal_em_atualizacao for update to authenticated using (public.is_equipe()) with check (public.is_equipe());
exception when duplicate_object then null; end $$;
grant select, insert, update on public.portal_em_atualizacao to authenticated;
