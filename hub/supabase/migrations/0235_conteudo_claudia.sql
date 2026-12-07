-- Calendário de conteúdos da Claudia: o mesmo planejamento do Conteúdo da casa, num perfil só dela.
-- Só a Camilla (quem aprova) e a dona do perfil (perfis.perfil_conteudo) veem, sobem e alimentam.
set lock_timeout = '8s';

alter table public.perfis add column if not exists perfil_conteudo text;
comment on column public.perfis.perfil_conteudo is 'Perfil do Conteúdo da casa que a pessoa da equipe usa (ex.: claudia). Vazio = nenhum.';

alter table public.conteudo_casa drop constraint if exists conteudo_casa_perfil_check;
alter table public.conteudo_casa add constraint conteudo_casa_perfil_check check (perfil in ('magnetica', 'camilla', 'claudia'));

create or replace function public.meu_perfil_conteudo() returns text
  language sql stable security definer set search_path = public as $$
  select p.perfil_conteudo from perfis p where p.id = auth.uid() and p.papel = 'equipe';
$$;
grant execute on function public.meu_perfil_conteudo() to authenticated;

drop policy if exists conteudo_casa_dona on public.conteudo_casa;
create policy conteudo_casa_dona on public.conteudo_casa for all to authenticated
  using (perfil = public.meu_perfil_conteudo()) with check (perfil = public.meu_perfil_conteudo());

-- A Claudia (CS) ganha o perfil dela.
update public.perfis set perfil_conteudo = 'claudia'
  where papel = 'equipe' and nome ilike 'Claudia%' and coalesce(aprova, false) = false;
