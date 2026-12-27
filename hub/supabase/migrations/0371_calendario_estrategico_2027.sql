-- Programa Calendário Estratégico 2027: segurança primeiro, depois as tabelas próprias (cal_*).
-- O conteúdo do programa NUNCA entra aqui (repositório público): mora só no banco e no bucket privado "calendario".
set lock_timeout = '8s';

-- 1) Sobra antiga com nomes de clientes, aberta sem login: ninguém de fora lê nem grava (aplicado em 26/12/2026).
do $$ begin
  if to_regclass('public.zz_rk_amaison') is not null then
    alter table public.zz_rk_amaison enable row level security;
    revoke all on public.zz_rk_amaison from public, anon, authenticated;
  end if;
end $$;

-- 2) Conteúdo da mentoria: leitura só da equipe e de quem está ligado a um portal (antes, qualquer pessoa logada).
do $$
declare u record;
begin
  for u in select tablename, policyname, qual from pg_policies
    where schemaname = 'public' and cmd = 'SELECT' and qual not like '%meu_portal() IS NOT NULL%'
      and tablename in ('jornada_passos','script_categorias','scripts','plano_modelo','aulas','datas_comerciais','curso_modulos','curso_fundamentos',
        'curso_aulas','curso_ferramentas','metodo','hub_config','acoes','acao_dias','acao_etapas','acao_materiais','gincanas','pautas',
        'modelos_carrossel','modelos_datas','modelos_mes','modelos_design') loop
    execute format('alter policy %I on public.%I to authenticated using ((select (is_equipe() or meu_portal() is not null)) and (%s))', u.policyname, u.tablename, u.qual);
  end loop;
end $$;

-- 3) Funções internas que gravam e não conferem quem chama: só o banco (gatilhos e rotinas) usa.
revoke execute on function public.campanha_gera_do_modelo, public.etapa_avancar, public.etapas_do_dia, public.entrega_registrar,
  public.plano_item_pela_execucao, public.novidade_unica, public.modelos_fila_rodar from public, anon, authenticated;

-- 4) Papel novo "comprador": conta nova nasce assim e só vira "mentorado" quando é ligada a um portal.
alter table public.perfis drop constraint if exists perfis_papel_check;
alter table public.perfis add constraint perfis_papel_check check (papel in ('equipe', 'mentorado', 'comprador'));

create or replace function public.criar_perfil() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.perfis (id, email, nome, papel)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)), 'comprador')
  on conflict (id) do nothing;
  return new;
end $$;

-- 5) Tabelas do programa
create table if not exists public.cal_programa (
  id int primary key default 1 check (id = 1),
  nome text not null,
  preco_centavos int,
  link_compra text,
  acesso_ate date,
  publicado_mentorados boolean not null default false,
  publicado_venda boolean not null default false,
  atualizado_em timestamptz not null default now()
);
create table if not exists public.cal_testadores (user_id uuid primary key references auth.users(id) on delete cascade, nota text);
create table if not exists public.cal_modulos (
  id int primary key check (id between 0 and 14),
  ciclo int check (ciclo between 1 and 4),
  titulo text not null,
  resumo text,
  capa text,
  situacao text not null default 'cadeado' check (situacao in ('cadeado', 'liberado')),
  abre_em text
);
create table if not exists public.cal_conteudo (
  modulo_id int primary key references public.cal_modulos(id),
  video_url text, pdf_branco text, pdf_exemplo text,
  dados jsonb not null default '{}'
);
create table if not exists public.cal_aulas (
  id text primary key, modulo_id int not null references public.cal_modulos(id), ordem int not null,
  titulo text not null, video_url text, dados jsonb not null default '{}'
);
create table if not exists public.cal_opcoes (
  modulo_id int not null references public.cal_modulos(id), letra text not null check (letra in ('A', 'B', 'C')),
  nome text not null, dados jsonb not null default '{}', primary key (modulo_id, letra)
);
-- De quem são as respostas: da loja (mentorado) ou da pessoa (comprador), nunca dos dois.
create table if not exists public.cal_participantes (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid unique references public.portais(id) on delete cascade,
  user_id uuid unique references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now(),
  check ((portal_id is null) <> (user_id is null))
);
create table if not exists public.cal_respostas (
  participante_id uuid not null references public.cal_participantes(id) on delete cascade,
  modulo_id int not null references public.cal_modulos(id),
  campo text not null check (length(campo) <= 60),
  valor text not null default '' check (length(valor) <= 4000),
  atualizado_em timestamptz not null default now(),
  primary key (participante_id, modulo_id, campo)
);
create table if not exists public.cal_progresso (
  participante_id uuid not null references public.cal_participantes(id) on delete cascade,
  modulo_id int not null references public.cal_modulos(id),
  etapa text not null check (length(etapa) <= 60),
  feito_em timestamptz not null default now(),
  primary key (participante_id, modulo_id, etapa)
);
create table if not exists public.cal_compras (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null, transacao text not null, email text not null, nome text,
  user_id uuid references auth.users(id) on delete set null,
  situacao text not null default 'ativa' check (situacao in ('ativa', 'reembolsada', 'contestada', 'bloqueada', 'verificar')),
  acesso_ate date, comprado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  observacao text, unique (plataforma, transacao)
);
create index if not exists cal_compras_user on public.cal_compras (user_id);
create table if not exists public.cal_avisos_pagamento (
  id uuid primary key default gen_random_uuid(),
  plataforma text not null, evento_id text not null, tipo text, corpo jsonb, resultado text,
  recebido_em timestamptz not null default now(), unique (plataforma, evento_id)
);

-- 6) Quem abre o quê
create or replace function public.cal_mentorado_ok() returns boolean language sql stable security definer set search_path to 'public' as $$
  -- Dona(o) do portal e gerente. Vendedora e acesso de envios e caixa ficam de fora (pode_ver). Portal pausado pausa.
  select exists (select 1 from perfis p join portais o on o.id = p.portal_id
    where p.id = auth.uid() and p.papel = 'mentorado' and not coalesce(p.vendedora, false) and pode_ver(p.portal_id)
      and (o.ativo or exists (select 1 from cal_testadores t where t.user_id = p.id)))
$$;
create or replace function public.cal_compra_ok() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from cal_compras c where c.user_id = auth.uid() and c.situacao = 'ativa'
    and (c.acesso_ate is null or c.acesso_ate >= (now() at time zone 'America/Recife')::date))
$$;
create or replace function public.cal_acesso() returns text language sql stable security definer set search_path to 'public' as $$
  select case
    when is_equipe() then 'equipe'
    when cal_mentorado_ok() and (g.publicado_mentorados or t.sim) then 'mentorado'
    when cal_compra_ok() and (g.publicado_venda or t.sim) then 'comprador'
    else 'nenhum' end
  from (select coalesce(bool_or(publicado_mentorados), false) publicado_mentorados, coalesce(bool_or(publicado_venda), false) publicado_venda from cal_programa) g,
       (select exists (select 1 from cal_testadores where user_id = auth.uid()) sim) t
$$;
create or replace function public.cal_pode_ver() returns boolean language sql stable security definer set search_path to 'public' as $$
  select cal_acesso() <> 'nenhum'
$$;
create or replace function public.cal_modulo_aberto(p int) returns boolean language sql stable security definer set search_path to 'public' as $$
  select is_equipe() or (cal_pode_ver() and exists (select 1 from cal_modulos where id = p and situacao = 'liberado'))
$$;
create or replace function public.cal_meu_participante() returns uuid language sql stable security definer set search_path to 'public' as $$
  select case cal_acesso()
    when 'mentorado' then (select id from cal_participantes where portal_id = meu_portal())
    when 'comprador' then (select id from cal_participantes where user_id = auth.uid()) end
$$;
-- Abre o programa: diz o acesso e garante a linha de quem responde (a equipe, só com um portal aberto).
create or replace function public.cal_entrar(p_portal uuid default null) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a text := cal_acesso(); v uuid; g cal_programa; vitrine jsonb;
begin
  select * into g from cal_programa where id = 1;
  vitrine := jsonb_build_object('nome', g.nome, 'preco_centavos', g.preco_centavos, 'link_compra', case when g.publicado_venda then g.link_compra end,
    'publicado_mentorados', g.publicado_mentorados, 'publicado_venda', g.publicado_venda);
  if a = 'mentorado' then
    insert into cal_participantes (portal_id) values (meu_portal()) on conflict do nothing;
    select id into v from cal_participantes where portal_id = meu_portal();
  elsif a = 'comprador' then
    insert into cal_participantes (user_id) values (auth.uid()) on conflict do nothing;
    select id into v from cal_participantes where user_id = auth.uid();
  elsif a = 'equipe' and p_portal is not null then
    insert into cal_participantes (portal_id) values (p_portal) on conflict do nothing;
    select id into v from cal_participantes where portal_id = p_portal;
  end if;
  return jsonb_build_object('acesso', a, 'participante', v, 'programa', vitrine);
end $$;

-- 7) Mudou de portal: o papel acompanha e as respostas vão junto (nada se apaga nem se sobrescreve).
create or replace function public.cal_papel_do_perfil() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.portal_id is not null and new.papel = 'comprador' then new.papel := 'mentorado'; end if;
  if tg_op = 'UPDATE' and new.portal_id is null and old.portal_id is not null and new.papel = 'mentorado'
     and exists (select 1 from cal_compras where user_id = new.id and situacao = 'ativa') then new.papel := 'comprador'; end if;
  return new;
end $$;
drop trigger if exists cal_papel_do_perfil on public.perfis;
create trigger cal_papel_do_perfil before insert or update of portal_id, papel on public.perfis for each row execute function cal_papel_do_perfil();

create or replace function public.cal_copiar_respostas(p_de uuid, p_para uuid) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if p_de is null or p_para is null then return; end if;
  insert into cal_respostas select p_para, modulo_id, campo, valor, atualizado_em from cal_respostas where participante_id = p_de on conflict do nothing;
  insert into cal_progresso select p_para, modulo_id, etapa, feito_em from cal_progresso where participante_id = p_de on conflict do nothing;
end $$;
create or replace function public.cal_perfil_mudou() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_de uuid; v_para uuid;
begin
  if new.portal_id is not distinct from old.portal_id then return null; end if;
  if not exists (select 1 from cal_compras where user_id = new.id) then return null; end if;
  if new.portal_id is not null then
    select id into v_de from cal_participantes where user_id = new.id;
    if v_de is null then return null; end if;
    insert into cal_participantes (portal_id) values (new.portal_id) on conflict do nothing;
    select id into v_para from cal_participantes where portal_id = new.portal_id;
  else
    select id into v_de from cal_participantes where portal_id = old.portal_id;
    if v_de is null then return null; end if;
    insert into cal_participantes (user_id) values (new.id) on conflict do nothing;
    select id into v_para from cal_participantes where user_id = new.id;
  end if;
  perform cal_copiar_respostas(v_de, v_para);
  return null;
end $$;
drop trigger if exists cal_perfil_mudou on public.perfis;
create trigger cal_perfil_mudou after update of portal_id on public.perfis for each row execute function cal_perfil_mudou();
revoke execute on function public.cal_copiar_respostas, public.cal_papel_do_perfil, public.cal_perfil_mudou from public, anon, authenticated;
revoke execute on function public.cal_mentorado_ok, public.cal_compra_ok, public.cal_acesso, public.cal_pode_ver, public.cal_modulo_aberto,
  public.cal_meu_participante, public.cal_entrar from public, anon;
grant execute on function public.cal_mentorado_ok, public.cal_compra_ok, public.cal_acesso, public.cal_pode_ver, public.cal_modulo_aberto,
  public.cal_meu_participante, public.cal_entrar to authenticated;

-- 8) RLS
do $$ declare t text; begin
  foreach t in array array['cal_programa','cal_testadores','cal_modulos','cal_conteudo','cal_aulas','cal_opcoes','cal_participantes','cal_respostas','cal_progresso','cal_compras','cal_avisos_pagamento'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon', t);
    execute format('drop policy if exists %I on public.%I', t || '_equipe', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select is_equipe())) with check ((select is_equipe()))', t || '_equipe', t);
  end loop;
end $$;
drop policy if exists cal_modulos_ler on public.cal_modulos;
create policy cal_modulos_ler on public.cal_modulos for select to authenticated using ((select cal_pode_ver()));
drop policy if exists cal_conteudo_ler on public.cal_conteudo;
create policy cal_conteudo_ler on public.cal_conteudo for select to authenticated using (cal_modulo_aberto(modulo_id));
drop policy if exists cal_aulas_ler on public.cal_aulas;
create policy cal_aulas_ler on public.cal_aulas for select to authenticated using (cal_modulo_aberto(modulo_id));
drop policy if exists cal_opcoes_ler on public.cal_opcoes;
create policy cal_opcoes_ler on public.cal_opcoes for select to authenticated using (cal_modulo_aberto(modulo_id));
drop policy if exists cal_participantes_ler on public.cal_participantes;
create policy cal_participantes_ler on public.cal_participantes for select to authenticated using (id = (select cal_meu_participante()));
drop policy if exists cal_respostas_minhas on public.cal_respostas;
create policy cal_respostas_minhas on public.cal_respostas for all to authenticated
  using (participante_id = (select cal_meu_participante())) with check (participante_id = (select cal_meu_participante()) and cal_modulo_aberto(modulo_id));
drop policy if exists cal_progresso_minhas on public.cal_progresso;
create policy cal_progresso_minhas on public.cal_progresso for all to authenticated
  using (participante_id = (select cal_meu_participante())) with check (participante_id = (select cal_meu_participante()) and cal_modulo_aberto(modulo_id));

-- 9) Pasta privada: capas para quem tem acesso; PDFs só do módulo liberado. O link do botão vence em minutos.
insert into storage.buckets (id, name, public) values ('calendario', 'calendario', false) on conflict (id) do nothing;
drop policy if exists calendario_ler on storage.objects;
create policy calendario_ler on storage.objects for select to authenticated using (bucket_id = 'calendario' and (
  (name like 'capas/%' and (select public.cal_pode_ver()))
  or (name ~ '^modulos/[0-9]{2}/' and public.cal_modulo_aberto(substring(name from '^modulos/([0-9]{2})/')::int))
  or (select public.is_equipe())));
drop policy if exists calendario_equipe on storage.objects;
create policy calendario_equipe on storage.objects for all to authenticated
  using (bucket_id = 'calendario' and (select public.is_equipe())) with check (bucket_id = 'calendario' and (select public.is_equipe()));
