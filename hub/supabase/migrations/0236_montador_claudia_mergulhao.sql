-- Perfil da Cláudia Mergulhão (@aclaudiamergulhao) no Conteúdo da casa, com o montador de carrossel.
-- perfis.perfil_conteudo passa a aceitar mais de um perfil, separados por vírgula (ex.: 'claudia,claudiamergulhao').
-- conteudo_casa.montagem guarda os slides editáveis do montador: { css, fotos[], slides[{bg, html}], aprovado }.
set lock_timeout = '8s';

alter table public.conteudo_casa add column if not exists montagem jsonb;
comment on column public.conteudo_casa.montagem is 'Montador de carrossel: { css, fotos[], slides[{bg, html}], aprovado: {por, em} }.';

alter table public.conteudo_casa drop constraint if exists conteudo_casa_perfil_check;
alter table public.conteudo_casa add constraint conteudo_casa_perfil_check
  check (perfil in ('magnetica', 'camilla', 'claudia', 'claudiamergulhao'));

create or replace function public.meus_perfis_conteudo() returns text[]
  language sql stable security definer set search_path = public as $$
  select coalesce(string_to_array(replace(p.perfil_conteudo, ' ', ''), ','), '{}') from perfis p where p.id = auth.uid() and p.papel = 'equipe';
$$;
grant execute on function public.meus_perfis_conteudo() to authenticated;

drop policy if exists conteudo_casa_donas on public.conteudo_casa;
create policy conteudo_casa_donas on public.conteudo_casa for all to authenticated
  using (perfil = any(public.meus_perfis_conteudo())) with check (perfil = any(public.meus_perfis_conteudo()));

create or replace function public.conteudo_pasta_ok(pasta text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from conteudo_casa c
    where c.id::text = pasta and (public.pode_aprovar() or c.perfil = any(public.meus_perfis_conteudo()))
  );
$$;

-- Fotos do montador: guardadas no banco (data URL), protegidas pelas mesmas regras do perfil.
-- Nada vai para o site público nem para o repositório.
create table if not exists public.conteudo_fotos (
  id         uuid primary key default gen_random_uuid(),
  perfil     text not null,
  nome       text,
  dados      text not null,
  mini       text,
  created_at timestamptz not null default now()
);
create index if not exists conteudo_fotos_perfil on public.conteudo_fotos (perfil, created_at desc);
alter table public.conteudo_fotos enable row level security;
drop policy if exists conteudo_fotos_mentora on public.conteudo_fotos;
create policy conteudo_fotos_mentora on public.conteudo_fotos for all to authenticated
  using (public.pode_aprovar()) with check (public.pode_aprovar());
drop policy if exists conteudo_fotos_donas on public.conteudo_fotos;
create policy conteudo_fotos_donas on public.conteudo_fotos for all to authenticated
  using (perfil = any(public.meus_perfis_conteudo())) with check (perfil = any(public.meus_perfis_conteudo()));

-- Só junto com a publicação do Hub (o código antigo lê um perfil só):
-- update public.perfis set perfil_conteudo = 'claudia,claudiamergulhao' where perfil_conteudo = 'claudia';
