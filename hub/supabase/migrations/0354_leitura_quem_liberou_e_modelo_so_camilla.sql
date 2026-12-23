-- Achados da revisão da área da empresa (23/12/2026):
-- 1) A Leitura liberada guarda quem liberou (nome e quando), gravado pelo banco na hora da publicação.
-- 2) Só quem aprova (a Camilla) aprova modelo e carrossel do Montador; a equipe confere e devolve.
set lock_timeout = '8s';

alter table public.loja_leituras add column if not exists publicada_por uuid;
alter table public.loja_leituras add column if not exists publicada_por_nome text;

create or replace function public.leitura_quem_publicou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.publicada and (tg_op = 'INSERT' or not coalesce(old.publicada, false)) and auth.uid() is not null then
    new.publicada_por := auth.uid();
    select coalesce(nullif(p.nome, ''), p.email) into new.publicada_por_nome from perfis p where p.id = auth.uid();
  end if;
  return new;
end $$;

drop trigger if exists leitura_quem_publicou on public.loja_leituras;
create trigger leitura_quem_publicou before insert or update of publicada on public.loja_leituras
  for each row execute function public.leitura_quem_publicou();

create or replace function public.modelo_aprovar_so_quem_aprova() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.pode_aprovar() then return new; end if;
  if new.situacao = 'aprovado' and (tg_op = 'INSERT' or old.situacao is distinct from 'aprovado') then
    raise exception 'Só a Camilla aprova modelo do Montador. Você pode conferir e devolver com a nota.';
  end if;
  return new;
end $$;

drop trigger if exists modelo_aprovar_so_quem_aprova on public.modelos_design;
create trigger modelo_aprovar_so_quem_aprova before insert or update of situacao on public.modelos_design
  for each row execute function public.modelo_aprovar_so_quem_aprova();
drop trigger if exists carrossel_aprovar_so_quem_aprova on public.modelos_carrossel;
create trigger carrossel_aprovar_so_quem_aprova before insert or update of situacao on public.modelos_carrossel
  for each row execute function public.modelo_aprovar_so_quem_aprova();

-- 3) Lembretes da "Turma nova da Mentoria" (gravados de uma vez em 19/12, sem tipo) passam a ser lead novo:
--    ficam no bloco Lead novo do Meu dia, agrupados, a partir da data marcada (lib/lembretes-grupo.ts). Aplicado em 23/12/2026.
update public.equipe_lembretes set tipo = 'lead_novo' where not feito and tipo is null and texto ~ 'Turma nova da Mentoria';
