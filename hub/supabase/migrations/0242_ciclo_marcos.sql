-- Ciclo de 90 dias da loja (novo modelo): placar de marcos, missão de cada semana e ritual de segunda.
-- A Camilla monta (equipe); a loja vê quando liberado e marca os marcos e o ritual pelas funções abaixo.
-- Marco com "abre" (chave do menu, ex.: "marca") tira a área do cadeado quando é marcado como feito.
create table if not exists public.loja_ciclo (
  portal_id uuid primary key references public.portais(id) on delete cascade,
  inicio date not null default current_date,
  semanas int not null default 12,
  marcos jsonb not null default '[]'::jsonb,   -- [{id, titulo, ate (semana), abre?, feito_em?}]
  missoes jsonb not null default '[]'::jsonb,  -- [{semana, titulo, oque, link?}]
  ritual jsonb not null default '{}'::jsonb,   -- {"AAAA-MM-DD da segunda": ["numeros", ...]}
  liberado boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.loja_ciclo enable row level security;
drop policy if exists ciclo_ver on public.loja_ciclo;
create policy ciclo_ver on public.loja_ciclo for select using (public.is_equipe() or (public.pode_ver(portal_id) and liberado));
drop policy if exists ciclo_equipe on public.loja_ciclo;
create policy ciclo_equipe on public.loja_ciclo for all using (public.is_equipe()) with check (public.is_equipe());

-- A loja marca (ou desmarca) um marco. Se o marco abre uma área, ela sai do cadeado.
create or replace function public.ciclo_marcar(p uuid, marco text, feito boolean) returns void
language plpgsql security definer set search_path = public as $$
declare abre text;
begin
  if not (public.is_equipe() or public.pode_ver(p)) then raise exception 'sem acesso'; end if;
  update loja_ciclo set marcos = (
    select coalesce(jsonb_agg(case when m->>'id' = marco
      then (case when feito then m || jsonb_build_object('feito_em', now()) else m - 'feito_em' end) else m end), '[]'::jsonb)
    from jsonb_array_elements(marcos) m), updated_at = now()
  where portal_id = p and (liberado or public.is_equipe());
  select m->>'abre' into abre from loja_ciclo, jsonb_array_elements(marcos) m where portal_id = p and m->>'id' = marco;
  if feito and coalesce(abre, '') <> '' then
    update portais set menu_trancado = array_remove(menu_trancado, abre) where id = p;
  end if;
end $$;

-- A loja marca os passos do ritual de segunda daquela semana.
create or replace function public.ciclo_ritual(p uuid, segunda date, itens text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_equipe() or public.pode_ver(p)) then raise exception 'sem acesso'; end if;
  update loja_ciclo set ritual = ritual || jsonb_build_object(segunda::text, to_jsonb(itens)), updated_at = now()
  where portal_id = p and (liberado or public.is_equipe());
end $$;
grant execute on function public.ciclo_marcar(uuid, text, boolean) to authenticated;
grant execute on function public.ciclo_ritual(uuid, date, text[]) to authenticated;
