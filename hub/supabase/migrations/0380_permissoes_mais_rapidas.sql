-- Hub mais rápido (pedido da Mila, 27/12/2026): a permissão de cada tabela era conferida LINHA POR LINHA
-- (pode_ver, pode_caixa, pode_conteudo, is_equipe...). Numa lista de 3 mil clientes, 2,9 s em vez de 0,13 s.
-- Aqui a conferência passa a ser feita UMA vez por consulta. Quem pode ver o quê não muda:
--   pode_ver(X)  =  é da equipe  OU  X é o portal da pessoa (e ela pode ver o portal dela).
-- Conferido antes no banco, com todos os acessos e todos os portais: nenhuma diferença.
-- Para voltar atrás: supabase/desfazer/0380_permissoes_mais_rapidas.sql (usa a cópia guardada em manutencao.politicas_0380).

create or replace function public.meu_portal_ver() returns uuid language sql stable security definer set search_path to 'public'
as $$ select p from (select public.meu_portal() p) x where public.pode_ver(p) $$;
create or replace function public.meu_portal_caixa() returns uuid language sql stable security definer set search_path to 'public'
as $$ select p from (select public.meu_portal() p) x where public.pode_caixa(p) $$;
create or replace function public.meu_portal_conteudo() returns uuid language sql stable security definer set search_path to 'public'
as $$ select p from (select public.meu_portal() p) x where public.pode_conteudo(p) $$;
-- Quem não entrou não pode chamar is_equipe(), mas podia passar por pode_caixa e pode_conteudo e receber vazio.
-- Esta porta mantém isso igual (para quem não entrou, responde sempre "não").
create or replace function public.sou_equipe() returns boolean language sql stable security definer set search_path to 'public'
as $$ select public.is_equipe() $$;
-- As regras valem para o papel "public": quem não entrou (anon) também passa por elas e recebe vazio.
grant execute on function public.sou_equipe(), public.meu_portal_ver(), public.meu_portal_caixa(), public.meu_portal_conteudo() to anon, authenticated, service_role;

create schema if not exists manutencao;
revoke all on schema manutencao from public, anon, authenticated;
create table if not exists manutencao.politicas_0380 (
  esquema text, tabela text, politica text, usando text, conferindo text, guardada_em timestamptz default now(),
  primary key (esquema, tabela, politica));

create or replace function manutencao.regra_rapida(t text) returns text language sql immutable as $$
  select regexp_replace(
           regexp_replace(
             regexp_replace(t, '(?<![a-z_])pode_ver\(([a-z_.]+(\(name\))?)\)',
                            '((select is_equipe()) or \1 = (select meu_portal_ver()))', 'g'),
             '(?<![a-z_])pode_(caixa|conteudo)\(([a-z_.]+(\(name\))?)\)',
             '((select sou_equipe()) or \2 = (select meu_portal_\1()))', 'g'),
           '(?<!select )(?<!SELECT )(?<![a-z_.])(is_equipe|pode_montar|pode_aprovar|pode_conversas|eu_aprovo|meu_portal|auth\.uid)\(\)',
           '(select \1())', 'g')
$$;

do $$
declare p record; u text; c text;
begin
  perform set_config('search_path', 'public', true);
  perform set_config('lock_timeout', '5s', true); -- se alguma tabela estiver ocupada, desiste inteiro em vez de travar o Hub
  for p in select * from pg_policies where schemaname in ('public', 'storage') loop
    u := manutencao.regra_rapida(p.qual);
    c := manutencao.regra_rapida(p.with_check);
    if u is not distinct from p.qual and c is not distinct from p.with_check then continue; end if;
    insert into manutencao.politicas_0380 (esquema, tabela, politica, usando, conferindo)
      values (p.schemaname, p.tablename, p.policyname, p.qual, p.with_check) on conflict do nothing;
    execute format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename)
      || case when u is not null then ' using (' || u || ')' else '' end
      || case when c is not null then ' with check (' || c || ')' else '' end;
  end loop;
end $$;
