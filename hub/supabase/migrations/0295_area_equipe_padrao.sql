-- Área da equipe e área administrativa: o padrão (especificação da MILA, 18/12/2026).
-- A: a vendedora resolve a própria senha (palavra de recuperação no link /vez), login sempre ligado a uma pessoa do time
--    e o login de vendedora abre o painel em qualquer loja (com ou sem senha no /vez).
-- B: venda sem vendedora identificada vira pendência no mesmo dia; pós-venda nasce no dia da compra.
-- C: leitura dos números do time (funil da Lista da vez, mensagem × compra, carteira por vendedora).
-- D: a lojista administra a própria equipe (acessos, desativar, mensagens prontas), com registro de quem mexeu.
-- E: lista de obrigações com dia por item, nascida do mapa de fontes, e o lembrete para quem envia.
set lock_timeout = '8s';

-- ───────────────────────── Quem é a dona do portal (lojista com o portal inteiro) ─────────────────────────
create or replace function public.dono_do_portal(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_equipe() or (p is not null and p = public.meu_portal() and not public.so_caixa()
    and not coalesce((select acesso_pausado from public.portais where id = p), false))
$$;
revoke all on function public.dono_do_portal(uuid) from public, anon;
grant execute on function public.dono_do_portal(uuid) to authenticated;

-- ───────────────────────── A1. Palavra de recuperação do link /vez ─────────────────────────
alter table public.loja_vez_senha add column if not exists palavra_hash text;
-- A sessão aberta pelo login de vendedora (A3): uma por login, reaproveitada.
alter table public.loja_vez_sessoes add column if not exists perfil_id uuid references public.perfis(id) on delete cascade;
create index if not exists loja_vez_sessoes_perfil on public.loja_vez_sessoes (perfil_id) where perfil_id is not null;

create or replace function public.vez_acesso(p_link uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', split_part(e.nome, ' ', 1), 'loja', coalesce(e.loja, ''),
    'tem_senha', exists (select 1 from public.loja_vez_senha v where v.pessoa_id = e.id and v.senha_hash is not null),
    'tem_palavra', exists (select 1 from public.loja_vez_senha v where v.pessoa_id = e.id and v.senha_hash is not null and v.palavra_hash is not null),
    'sem_senha', coalesce(p.vez_sem_senha, false))
  from public.loja_equipe e join public.portais p on p.id = e.portal_id
  where p_link is not null and e.vez_token = p_link and coalesce(e.ativo, true)
$$;

drop function if exists public.vez_criar_senha(uuid, text);
create or replace function public.vez_criar_senha(p_link uuid, p_senha text, p_palavra text default null) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_chave uuid; pal text := lower(btrim(coalesce(p_palavra, '')));
begin
  select e.id into v_id from public.loja_equipe e where p_link is not null and e.vez_token = p_link and coalesce(e.ativo, true);
  if v_id is null then raise exception 'Link inválido.'; end if;
  if exists (select 1 from public.loja_vez_senha where pessoa_id = v_id and senha_hash is not null) then raise exception 'Você já tem senha. Entre com ela.'; end if;
  if length(coalesce(p_senha, '')) < 4 then raise exception 'A senha precisa ter pelo menos 4 números ou letras.'; end if;
  if p_palavra is not null and length(pal) < 3 then raise exception 'A palavra de recuperação precisa ter pelo menos 3 letras.'; end if;
  insert into public.loja_vez_senha (pessoa_id, senha_hash, palavra_hash) values (v_id, crypt(p_senha, gen_salt('bf')), case when pal <> '' then crypt(pal, gen_salt('bf')) end)
    on conflict (pessoa_id) do update set senha_hash = excluded.senha_hash, palavra_hash = coalesce(excluded.palavra_hash, loja_vez_senha.palavra_hash),
      erros = 0, travado_ate = null, updated_at = now();
  insert into public.loja_vez_sessoes (pessoa_id) values (v_id) returning chave into v_chave;
  return v_chave;
end $$;
revoke all on function public.vez_criar_senha(uuid, text, text) from public;
grant execute on function public.vez_criar_senha(uuid, text, text) to anon, authenticated;

-- Esqueceu a senha: a própria vendedora cria outra com a palavra de recuperação. Os outros celulares saem.
create or replace function public.vez_recuperar_senha(p_link uuid, p_palavra text, p_nova text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; s record; v_chave uuid;
begin
  select e.id into v_id from public.loja_equipe e where p_link is not null and e.vez_token = p_link and coalesce(e.ativo, true);
  if v_id is null then raise exception 'Link inválido.'; end if;
  select * into s from public.loja_vez_senha where pessoa_id = v_id;
  if not found or s.palavra_hash is null then raise exception 'Você ainda não tem palavra de recuperação. Peça para a gestora zerar a sua senha.'; end if;
  if s.travado_ate is not null and s.travado_ate > now() then raise exception 'Muitas tentativas. Espere 15 minutos e tente de novo.'; end if;
  if s.palavra_hash <> crypt(lower(btrim(coalesce(p_palavra, ''))), s.palavra_hash) then
    update public.loja_vez_senha set erros = erros + 1, travado_ate = case when erros + 1 >= 10 then now() + interval '15 minutes' end where pessoa_id = v_id;
    raise exception 'A palavra não confere.';
  end if;
  if length(coalesce(p_nova, '')) < 4 then raise exception 'A senha precisa ter pelo menos 4 números ou letras.'; end if;
  update public.loja_vez_sessoes set revogada = true where pessoa_id = v_id and perfil_id is null;
  update public.loja_vez_senha set senha_hash = crypt(p_nova, gen_salt('bf')), erros = 0, travado_ate = null, updated_at = now() where pessoa_id = v_id;
  insert into public.loja_vez_sessoes (pessoa_id) values (v_id) returning chave into v_chave;
  return v_chave;
end $$;
revoke all on function public.vez_recuperar_senha(uuid, text, text) from public;
grant execute on function public.vez_recuperar_senha(uuid, text, text) to anon, authenticated;

-- Quem já tinha senha antes da palavra: cria a palavra pelo painel (com a chave do celular dela).
create or replace function public.vez_palavra(p_token uuid, p_palavra text default null) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare q record; pal text := lower(btrim(coalesce(p_palavra, '')));
begin
  select * into q from public.vez_quem(p_token);
  if not found then return null; end if;
  if p_palavra is null then
    -- Só pergunta: precisa da palavra? (só quem tem senha e ainda não tem palavra)
    return exists (select 1 from public.loja_vez_senha where pessoa_id = q.id and senha_hash is not null and palavra_hash is null);
  end if;
  if length(pal) < 3 then raise exception 'A palavra de recuperação precisa ter pelo menos 3 letras.'; end if;
  update public.loja_vez_senha set palavra_hash = crypt(pal, gen_salt('bf')), updated_at = now() where pessoa_id = q.id;
  return false;
end $$;
revoke all on function public.vez_palavra(uuid, text) from public;
grant execute on function public.vez_palavra(uuid, text) to anon, authenticated;

-- Zerar continua com a gestora (exceção): tira senha e palavra.
create or replace function public.vez_zerar_senha(p_pessoa uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from public.loja_equipe e where e.id = p_pessoa and (public.pode_caixa(e.portal_id) or public.is_equipe())) then raise exception 'Sem permissão.'; end if;
  update public.loja_vez_sessoes set revogada = true where pessoa_id = p_pessoa and perfil_id is null;
  update public.loja_vez_senha set senha_hash = null, palavra_hash = null, erros = 0, travado_ate = null, updated_at = now() where pessoa_id = p_pessoa;
end $$;

-- ───────────────────────── A3. Login de vendedora abre o painel dela em qualquer loja ─────────────────────────
-- Antes: o Meu dia usava o código da Lista da vez, que só abre direto em loja "sem senha".
-- Agora: o login ligado a uma pessoa do time ganha a sua própria chave de painel (reaproveitada a cada acesso).
create or replace function public.meu_vez_chave() returns uuid
language plpgsql security definer set search_path = public as $$
declare v_pessoa uuid; v_chave uuid;
begin
  select e.id into v_pessoa from public.perfis p join public.loja_equipe e on e.id = p.equipe_id and e.portal_id = p.portal_id
   where p.id = auth.uid() and p.vendedora and coalesce(e.ativo, true);
  if v_pessoa is null then return null; end if;
  select chave into v_chave from public.loja_vez_sessoes where perfil_id = auth.uid() and pessoa_id = v_pessoa and not revogada order by created_at desc limit 1;
  if v_chave is null then
    insert into public.loja_vez_sessoes (pessoa_id, perfil_id) values (v_pessoa, auth.uid()) returning chave into v_chave;
  end if;
  return v_chave;
end $$;
revoke all on function public.meu_vez_chave() from public, anon;
grant execute on function public.meu_vez_chave() to authenticated;

-- A equipe vendo como vendedora: o painel real dela em qualquer loja (antes, só abria em loja "sem senha").
create or replace function public.vez_chave_da_equipe(p_pessoa uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_chave uuid;
begin
  if not public.is_equipe() then raise exception 'Só a equipe.'; end if;
  select chave into v_chave from public.loja_vez_sessoes where perfil_id = auth.uid() and pessoa_id = p_pessoa and not revogada order by created_at desc limit 1;
  if v_chave is null then
    insert into public.loja_vez_sessoes (pessoa_id, perfil_id) values (p_pessoa, auth.uid()) returning chave into v_chave;
  end if;
  return v_chave;
end $$;
revoke all on function public.vez_chave_da_equipe(uuid) from public, anon;
grant execute on function public.vez_chave_da_equipe(uuid) to authenticated;

-- ───────────────────────── A2 / D2. Acessos da loja: listar, ligar à pessoa, mudar tipo, registro ─────────────────────────
alter table public.perfis add column if not exists desligado_de uuid references public.portais(id) on delete set null;
alter table public.perfis add column if not exists desligado_em timestamptz;
alter table public.perfis add column if not exists desligado_por text;

create or replace function public.acessos_da_loja(p_portal uuid) returns table (
  id uuid, nome text, email text, ultimo_acesso timestamptz, so_caixa boolean, vendedora boolean, gerente boolean, ve_conteudo boolean,
  loja_acesso text, equipe_id uuid, equipe_nome text, link_fixo boolean, ativo boolean, desligado_em timestamptz, desligado_por text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.email, p.ultimo_acesso, coalesce(p.so_caixa, false), coalesce(p.vendedora, false), coalesce(p.gerente, false), coalesce(p.ve_conteudo, false),
    p.loja_acesso, p.equipe_id, e.nome, exists (select 1 from acesso_link l where l.user_id = p.id), p.portal_id = p_portal, p.desligado_em, p.desligado_por
  from perfis p left join loja_equipe e on e.id = p.equipe_id
  where public.dono_do_portal(p_portal) and coalesce(p.papel, '') <> 'equipe' and (p.portal_id = p_portal or p.desligado_de = p_portal)
  order by (p.portal_id = p_portal) desc, p.nome
$$;
revoke all on function public.acessos_da_loja(uuid) from public, anon;
grant execute on function public.acessos_da_loja(uuid) to authenticated;

create or replace function public.acessos_registro_da_loja(p_portal uuid) returns setof public.acessos_registro
language sql stable security definer set search_path = public as $$
  select * from acessos_registro where portal_id = p_portal and public.dono_do_portal(p_portal) order by em desc limit 40
$$;
revoke all on function public.acessos_registro_da_loja(uuid) from public, anon;
grant execute on function public.acessos_registro_da_loja(uuid) to authenticated;

create or replace function public.acessos_registrar(p_portal uuid, p_alvo uuid, p_alvo_nome text, p_acao text, p_detalhe text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.dono_do_portal(p_portal) then raise exception 'Sem permissão.'; end if;
  insert into acessos_registro (portal_id, alvo_id, alvo_nome, acao, detalhe, por, por_nome)
  values (p_portal, p_alvo, p_alvo_nome, left(p_acao, 120), left(p_detalhe, 300), auth.uid(),
    (select coalesce(nullif(btrim(nome), ''), email) from perfis where id = auth.uid()));
end $$;
revoke all on function public.acessos_registrar(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.acessos_registrar(uuid, uuid, text, text, text) to authenticated;

-- Liga o login a uma pessoa do cadastro de Pessoas (sem isso a vendedora não vê os números dela).
create or replace function public.acesso_ligar_pessoa(p_user uuid, p_pessoa uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_portal uuid; v_nome text; v_pessoa text;
begin
  select portal_id, nome into v_portal, v_nome from perfis where id = p_user and coalesce(papel, '') <> 'equipe';
  if v_portal is null or not public.dono_do_portal(v_portal) then raise exception 'Sem permissão.'; end if;
  if p_pessoa is not null then
    select nome into v_pessoa from loja_equipe where id = p_pessoa and portal_id = v_portal;
    if v_pessoa is null then raise exception 'Esta pessoa não é do time desta loja.'; end if;
    if exists (select 1 from perfis where equipe_id = p_pessoa and id <> p_user and portal_id = v_portal) then raise exception '% já tem outro acesso ligado. Desative o outro antes.', v_pessoa; end if;
  end if;
  update perfis set equipe_id = p_pessoa where id = p_user;
  update loja_vez_sessoes set revogada = true where perfil_id = p_user;
  perform public.acessos_registrar(v_portal, p_user, v_nome, 'ligou o acesso à pessoa do time', coalesce(v_pessoa, 'sem pessoa'));
end $$;
revoke all on function public.acesso_ligar_pessoa(uuid, uuid) from public, anon;
grant execute on function public.acesso_ligar_pessoa(uuid, uuid) to authenticated;

-- Muda o tipo de acesso. A lojista muda entre Envios e caixa, Vendedora e Gerente; "Portal inteiro" é só pela equipe.
create or replace function public.acesso_mudar_tipo(p_user uuid, p_tipo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_portal uuid; v_nome text; antes text; f record;
begin
  select portal_id, nome, case when not coalesce(so_caixa, false) then 'Portal inteiro' when gerente then 'Gerente' when vendedora then 'Vendedora' else 'Envios e caixa' end
    into v_portal, v_nome, antes from perfis where id = p_user and coalesce(papel, '') <> 'equipe';
  if v_portal is null or not public.dono_do_portal(v_portal) then raise exception 'Sem permissão.'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode mudar o seu próprio acesso.'; end if;
  if p_tipo = 'inteiro' and not public.is_equipe() then raise exception 'Só a equipe Magnética libera o portal inteiro.'; end if;
  select * into f from (values ('inteiro', false, false, false), ('envios', true, false, false), ('vendedora', true, true, false), ('gerente', true, false, true)) t(tipo, so_caixa, vendedora, gerente) where t.tipo = p_tipo;
  if not found then raise exception 'Tipo de acesso inválido.'; end if;
  update perfis set so_caixa = f.so_caixa, vendedora = f.vendedora, gerente = f.gerente where id = p_user;
  perform public.acessos_registrar(v_portal, p_user, v_nome, 'mudou o tipo de acesso',
    antes || ' → ' || case p_tipo when 'inteiro' then 'Portal inteiro' when 'envios' then 'Envios e caixa' when 'vendedora' then 'Vendedora' else 'Gerente' end);
end $$;
revoke all on function public.acesso_mudar_tipo(uuid, text) from public, anon;
grant execute on function public.acesso_mudar_tipo(uuid, text) to authenticated;

-- Link fixo de login: a lojista também gera e troca (antes, só a equipe).
create or replace function public.acesso_link_gerar(p_user uuid, p_trocar boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_portal uuid; v_token uuid;
begin
  select portal_id into v_portal from perfis where id = p_user and (vendedora = true or gerente = true) and papel <> 'equipe';
  if v_portal is null then raise exception 'O link fixo é só para quem está marcada como vendedora ou gerente num portal.'; end if;
  if not public.dono_do_portal(v_portal) then raise exception 'Só a gestão da loja pode gerar o link.'; end if;
  insert into acesso_link (user_id, portal_id) values (p_user, v_portal)
  on conflict (user_id) do update set
    portal_id = excluded.portal_id,
    token = case when p_trocar or acesso_link.portal_id <> excluded.portal_id then gen_random_uuid() else acesso_link.token end,
    criado_em = case when p_trocar or acesso_link.portal_id <> excluded.portal_id then now() else acesso_link.criado_em end
  returning token into v_token;
  return v_token;
end $$;

-- Desativar (a pessoa saiu da loja): mata na hora o login, o link fixo, o painel e o link /vez. O histórico fica.
-- O bloqueio do login no Supabase Auth é feito pela função "acesso" (acao: desativar), que chama esta.
create or replace function public.acesso_desativar(p_user uuid, p_pessoa_tambem boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_portal uuid; v_nome text; v_pessoa uuid; quem text;
begin
  select portal_id, nome, equipe_id into v_portal, v_nome, v_pessoa from perfis where id = p_user and coalesce(papel, '') <> 'equipe';
  if v_portal is null then raise exception 'Este acesso já está desativado.'; end if;
  if not public.dono_do_portal(v_portal) then raise exception 'Sem permissão.'; end if;
  if p_user = auth.uid() then raise exception 'Você não pode desativar o seu próprio acesso.'; end if;
  if not public.is_equipe() and not coalesce((select so_caixa from perfis where id = p_user), false) then raise exception 'Só a equipe Magnética desativa quem vê o portal inteiro.'; end if;
  select coalesce(nullif(btrim(nome), ''), email) into quem from perfis where id = auth.uid();
  delete from acesso_link where user_id = p_user;
  update loja_vez_sessoes set revogada = true where perfil_id = p_user;
  update perfis set desligado_de = v_portal, desligado_em = now(), desligado_por = quem, portal_id = null where id = p_user;
  if p_pessoa_tambem and v_pessoa is not null then
    update loja_vez_sessoes set revogada = true where pessoa_id = v_pessoa;
    update loja_equipe set ativo = false, vez_token = gen_random_uuid() where id = v_pessoa and portal_id = v_portal;
  end if;
  insert into acessos_registro (portal_id, alvo_id, alvo_nome, acao, detalhe, por, por_nome)
  values (v_portal, p_user, v_nome, 'desativou o acesso', case when p_pessoa_tambem and v_pessoa is not null then 'login, link fixo e link da Lista da vez' else 'login e link fixo' end, auth.uid(), quem);
  return jsonb_build_object('portal_id', v_portal, 'pessoa_id', v_pessoa);
end $$;
revoke all on function public.acesso_desativar(uuid, boolean) from public, anon;
grant execute on function public.acesso_desativar(uuid, boolean) to authenticated;

-- ───────────────────────── D2. Mensagens prontas da loja ─────────────────────────
create table if not exists public.loja_mensagens (
  portal_id uuid not null references public.portais(id) on delete cascade,
  tipo text not null check (tipo in ('pos_venda', 'resgate', 'aniversario', 'missao_semana')),
  texto text not null check (length(btrim(texto)) between 10 and 1200),
  atualizado_por text,
  atualizado_em timestamptz not null default now(),
  primary key (portal_id, tipo)
);
alter table public.loja_mensagens enable row level security;
drop policy if exists loja_mensagens_ver on public.loja_mensagens;
create policy loja_mensagens_ver on public.loja_mensagens for select using (public.pode_ver(portal_id));
comment on table public.loja_mensagens is 'Mensagens prontas que a loja ajustou (voz da loja). Sem linha = modelo do método (mensagem_padrao). Grava pela função mensagem_salvar.';

-- Os modelos do método. {nome} = primeiro nome da cliente, {consultora} = quem manda, {loja} = nome da loja.
create or replace function public.mensagem_padrao(p_tipo text) returns text language sql immutable as $$
  select case p_tipo
    when 'pos_venda' then 'Oi, {nome}! Aqui é a {consultora}, da {loja}. Foi um prazer te receber. Salva o meu número que eu te aviso das novidades e te ajudo no que precisar ✨'
    when 'resgate' then 'Oi, {nome}! Aqui é a {consultora}, da {loja}. Lembrei de você: chegou coleção nova com muita coisa no seu estilo. Te mando as fotos ou você já consegue vir na loja ver tudo e provar?'
    when 'aniversario' then 'Oi, {nome}! Aqui é a {consultora}, da {loja}. Feliz aniversário! 🎉 Que o seu novo ano venha leve e cheio de bons dias.'
    when 'missao_semana' then 'Oi, {nome}! Aqui é a {consultora}, da {loja}. Lembrei de você com as novidades. Separei umas peças que combinam com o que você já levou. Já posso te mandar as fotos no tamanho certo? Ou, se você conseguir vir aqui na loja, vai ser um prazer te receber.'
  end
$$;

create or replace function public.mensagem_da_loja(p_portal uuid, p_tipo text, p_cliente text, p_consultora text, p_loja text) returns text
language sql stable security definer set search_path = public as $$
  select replace(replace(replace(
    coalesce((select texto from loja_mensagens where portal_id = p_portal and tipo = p_tipo), public.mensagem_padrao(p_tipo)),
    '{nome}', initcap(split_part(btrim(coalesce(p_cliente, '')), ' ', 1))),
    '{consultora}', initcap(split_part(btrim(coalesce(p_consultora, '')), ' ', 1))),
    '{loja}', coalesce(nullif(p_loja, ''), (select loja from portais where id = p_portal), ''))
$$;
revoke all on function public.mensagem_da_loja(uuid, text, text, text, text) from public, anon;
grant execute on function public.mensagem_da_loja(uuid, text, text, text, text) to authenticated, service_role;

create or replace function public.mensagem_salvar(p_portal uuid, p_tipo text, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare quem text; antes text;
begin
  if not public.dono_do_portal(p_portal) then raise exception 'Sem permissão.'; end if;
  select coalesce(nullif(btrim(nome), ''), email) into quem from perfis where id = auth.uid();
  select texto into antes from loja_mensagens where portal_id = p_portal and tipo = p_tipo;
  if p_texto is null or btrim(p_texto) = '' or btrim(p_texto) = public.mensagem_padrao(p_tipo) then
    delete from loja_mensagens where portal_id = p_portal and tipo = p_tipo;
  else
    if position('{nome}' in p_texto) = 0 then raise exception 'Deixe {nome} na mensagem: é onde entra o nome da cliente.'; end if;
    insert into loja_mensagens (portal_id, tipo, texto, atualizado_por, atualizado_em) values (p_portal, p_tipo, btrim(p_texto), quem, now())
    on conflict (portal_id, tipo) do update set texto = excluded.texto, atualizado_por = excluded.atualizado_por, atualizado_em = now();
  end if;
  insert into acessos_registro (portal_id, alvo_nome, acao, detalhe, por, por_nome)
  values (p_portal, case p_tipo when 'pos_venda' then 'Mensagem de pós-venda' when 'resgate' then 'Mensagem de resgate' when 'aniversario' then 'Mensagem de aniversário' else 'Mensagem da missão da semana' end,
    case when p_texto is null or btrim(p_texto) = '' or btrim(p_texto) = public.mensagem_padrao(p_tipo) then 'voltou ao modelo do método' else 'editou a mensagem pronta' end,
    left(coalesce(antes, 'modelo do método'), 300), auth.uid(), quem);
end $$;
revoke all on function public.mensagem_salvar(uuid, text, text) from public, anon;
grant execute on function public.mensagem_salvar(uuid, text, text) to authenticated;

-- ───────────────────────── B3. Pós-venda nasce no dia da compra ─────────────────────────
create or replace function public.caixa_pos_venda() returns trigger
language plpgsql security definer set search_path = public as $$
declare v jsonb; cl jsonb; nome_cli text; zap text; vend text; loja_nome text; envio date; cid uuid;
begin
  if new.vendedoras is null or jsonb_typeof(new.vendedoras) <> 'array' then return new; end if;
  loja_nome := coalesce(nullif(new.loja, ''), (select loja from portais where id = new.portal_id));
  -- No mesmo dia da compra (janela de 24 horas do método). Caixa lançado atrasado entra na lista de hoje.
  envio := greatest(new.dia, (now() at time zone 'America/Recife')::date - 4);
  for v in select * from jsonb_array_elements(new.vendedoras) loop
    if coalesce(v->>'pessoa_id', '') = '' or jsonb_typeof(v->'clientes') is distinct from 'array' then continue; end if;
    vend := split_part(coalesce((select nome from loja_equipe where id = (v->>'pessoa_id')::uuid), v->>'nome', ''), ' ', 1);
    for cl in select * from jsonb_array_elements(v->'clientes') loop
      nome_cli := btrim(coalesce(cl->>'nome', ''));
      zap := regexp_replace(coalesce(cl->>'whatsapp', ''), '\D', '', 'g');
      if length(nome_cli) < 2 then continue; end if;
      if not exists (select 1 from loja_chamar c where c.pessoa_id = (v->>'pessoa_id')::uuid and c.tipo = 'pos_venda'
                     and c.dia in (new.dia, new.dia + 1) and lower(c.nome) = lower(nome_cli)) then
        insert into loja_chamar (portal_id, pessoa_id, nome, whatsapp, resumo, mensagem, tipo, dia, ordem)
        values (new.portal_id, (v->>'pessoa_id')::uuid, nome_cli, zap, 'Comprou em ' || to_char(new.dia, 'DD/MM'),
          public.mensagem_da_loja(new.portal_id, 'pos_venda', nome_cli, vend, loja_nome), 'pos_venda', envio, 0);
      end if;
      select id into cid from loja_clientes k where k.portal_id = new.portal_id
        and ((zap <> '' and right(regexp_replace(coalesce(k.whatsapp, ''), '\D', '', 'g'), 8) = right(zap, 8)) or lower(k.nome) = lower(nome_cli))
        order by (zap <> '' and right(regexp_replace(coalesce(k.whatsapp, ''), '\D', '', 'g'), 8) = right(zap, 8)) desc limit 1;
      if cid is null then
        insert into loja_clientes (portal_id, loja, nome, whatsapp, ultima_compra, n_compras, vendedora)
        values (new.portal_id, new.loja, nome_cli, nullif(zap, ''), new.dia, 1, vend);
      else
        update loja_clientes set
          n_compras = coalesce(n_compras, 0) + case when ultima_compra is null or ultima_compra < new.dia then 1 else 0 end,
          ultima_compra = greatest(coalesce(ultima_compra, new.dia), new.dia),
          whatsapp = coalesce(nullif(whatsapp, ''), nullif(zap, '')),
          vendedora = coalesce(nullif(vendedora, ''), vend)
        where id = cid;
      end if;
    end loop;
  end loop;
  return new;
end $$;

-- O que já estava marcado para amanhã (compra de hoje) entra hoje.
update public.loja_chamar set dia = dia - 1
 where tipo = 'pos_venda' and chamado_em is null and dia > (now() at time zone 'America/Recife')::date;

-- Resgate com a mensagem da loja.
do $do$
declare src text;
begin
  select prosrc into src from pg_proc where proname = 'chamar_resgate_do_dia' and pronamespace = 'public'::regnamespace;
  if src is null or src like '%mensagem_da_loja%' then return; end if;
  src := replace(src,
    $a$'Oi, ' || initcap(split_part(cand.nome, ' ', 1)) || '! Aqui é a ' || split_part(e.nome, ' ', 1) || ', da ' || coalesce(nullif(cand.loja, ''), nullif(e.loja, ''), e.marca) || '. Lembrei de você: chegou coleção nova com muita coisa no seu estilo. Te mando as fotos ou você já consegue vir na loja ver tudo e provar?'$a$,
    $b$public.mensagem_da_loja(e.portal_id, 'resgate', cand.nome, e.nome, coalesce(nullif(cand.loja, ''), nullif(e.loja, ''), e.marca))$b$);
  if src not like '%mensagem_da_loja%' then raise exception 'chamar_resgate_do_dia mudou: ajustar a troca da mensagem.'; end if;
  execute format('create or replace function public.chamar_resgate_do_dia(p_portal uuid default null) returns integer language plpgsql security definer set search_path = public as %L', src);
end $do$;

-- Aniversário: no dia, a cliente entra na lista da vendedora dela (só o parabéns, sem vender). Fica 2 dias.
create or replace function public.chamar_aniversario_do_dia(p_portal uuid default null) returns integer
language plpgsql security definer set search_path = public as $$
declare hoje date := (now() at time zone 'America/Recife')::date; n int;
begin
  insert into loja_chamar (portal_id, pessoa_id, nome, whatsapp, resumo, comprou, mensagem, ordem, tipo, dia)
  select c.portal_id, e.id, c.nome, c.whatsapp, 'Aniversário hoje', '',
    public.mensagem_da_loja(c.portal_id, 'aniversario', c.nome, e.nome, coalesce(nullif(c.loja, ''), nullif(e.loja, ''))), 0, 'aniversario', hoje
  from loja_clientes c
  join lateral (
    select q.id, q.nome, q.loja from loja_equipe q
    where q.portal_id = c.portal_id and coalesce(q.ativo, true) and q.vez_token is not null
      and lower(split_part(q.nome, ' ', 1)) = lower(split_part(coalesce(c.vendedora, ''), ' ', 1))
    order by q.created_at limit 1) e on true
  where c.aniversario is not null and c.whatsapp is not null
    and extract(month from c.aniversario) = extract(month from hoje) and extract(day from c.aniversario) = extract(day from hoje)
    and (p_portal is null or c.portal_id = p_portal)
    and exists (select 1 from portais p where p.id = c.portal_id and p.ativo)
    and not exists (select 1 from loja_chamar x where x.portal_id = c.portal_id and x.tipo = 'aniversario' and x.dia = hoje and lower(x.nome) = lower(c.nome));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.chamar_aniversario_do_dia(uuid) from public, anon;
select cron.unschedule('aniversario-do-dia') where exists (select 1 from cron.job where jobname = 'aniversario-do-dia');
select cron.schedule('aniversario-do-dia', '35 10 * * *', 'select public.chamar_aniversario_do_dia()');

-- vez_extras: aniversário só no dia e no seguinte; mensagem sempre na versão atual da loja (quando a loja ajustou o texto).
do $do$
declare src text; cfg text;
begin
  select prosrc, array_to_string(proconfig, ',') into src, cfg from pg_proc where proname = 'vez_extras' and pronamespace = 'public'::regnamespace;
  if src like '%mensagem_da_loja%' then return; end if;
  src := replace(src,
    $a$'mensagem', c.mensagem,$a$,
    $b$'mensagem', case when exists (select 1 from loja_mensagens lm where lm.portal_id = c.portal_id and lm.tipo = c.tipo)
        then public.mensagem_da_loja(c.portal_id, c.tipo, c.nome, q.nome, nullif(q.loja, '')) else c.mensagem end,$b$);
  src := replace(src,
    $a$or (c.tipo <> 'pos_venda' and (c.chamado_em is null or (c.chamado_em at time zone 'America/Recife')::date = hoje)))), '[]'::jsonb),$a$,
    $b$or (c.tipo = 'aniversario' and c.dia between hoje - 1 and hoje and (c.chamado_em is null or (c.chamado_em at time zone 'America/Recife')::date = hoje))
          or (c.tipo not in ('pos_venda', 'aniversario') and (c.chamado_em is null or (c.chamado_em at time zone 'America/Recife')::date = hoje)))), '[]'::jsonb),$b$);
  if src not like '%mensagem_da_loja%' or src not like '%''aniversario''%' then raise exception 'vez_extras mudou: ajustar as trocas.'; end if;
  execute format('create or replace function public.vez_extras(p_token uuid) returns jsonb language plpgsql security definer %s as %L',
    case when cfg is not null then 'set ' || replace(cfg, '=', ' = ') else '' end, src);
end $do$;

-- ───────────────────────── C2. Mensagem × compra (atribuição) ─────────────────────────
create table if not exists public.loja_chamar_compras (
  chamar_id uuid primary key references public.loja_chamar(id) on delete cascade,
  portal_id uuid not null references public.portais(id) on delete cascade,
  pessoa_id uuid,
  tipo text,
  chamado_dia date not null,
  compra_dia date not null,
  cliente_id uuid references public.loja_clientes(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists loja_chamar_compras_portal on public.loja_chamar_compras (portal_id, compra_dia);
alter table public.loja_chamar_compras enable row level security;
drop policy if exists loja_chamar_compras_ver on public.loja_chamar_compras;
create policy loja_chamar_compras_ver on public.loja_chamar_compras for select using (public.pode_ver(portal_id));
comment on table public.loja_chamar_compras is 'Cliente que recebeu mensagem da loja (pós-venda, resgate, aniversário) e comprou até 7 dias depois. Gravado pelo gatilho cliente_comprou em loja_clientes.';

create or replace function public.cliente_comprou() returns trigger
language plpgsql security definer set search_path = public as $$
declare zap text := right(regexp_replace(coalesce(new.whatsapp, ''), '\D', '', 'g'), 8);
begin
  if new.ultima_compra is null or (tg_op = 'UPDATE' and old.ultima_compra is not null and new.ultima_compra <= old.ultima_compra) then return new; end if;
  insert into loja_chamar_compras (chamar_id, portal_id, pessoa_id, tipo, chamado_dia, compra_dia, cliente_id)
  select x.id, x.portal_id, x.pessoa_id, x.tipo, (x.chamado_em at time zone 'America/Recife')::date, new.ultima_compra, new.id
  from loja_chamar x
  where x.portal_id = new.portal_id and x.chamado_em is not null
    and new.ultima_compra > (x.chamado_em at time zone 'America/Recife')::date
    and new.ultima_compra <= (x.chamado_em at time zone 'America/Recife')::date + 7
    and ((zap <> '' and right(regexp_replace(coalesce(x.whatsapp, ''), '\D', '', 'g'), 8) = zap)
         or lower(btrim(new.nome)) = lower(btrim(x.nome)) or lower(btrim(new.nome)) like lower(btrim(x.nome)) || ' %')
  on conflict (chamar_id) do nothing;
  return new;
end $$;
drop trigger if exists cliente_comprou on public.loja_clientes;
create trigger cliente_comprou after insert or update of ultima_compra on public.loja_clientes
  for each row execute function public.cliente_comprou();

-- O que já aconteceu desde que as listas existem (a última compra conhecida de cada cliente).
insert into public.loja_chamar_compras (chamar_id, portal_id, pessoa_id, tipo, chamado_dia, compra_dia, cliente_id)
select distinct on (x.id) x.id, x.portal_id, x.pessoa_id, x.tipo, (x.chamado_em at time zone 'America/Recife')::date, k.ultima_compra, k.id
from public.loja_chamar x join public.loja_clientes k on k.portal_id = x.portal_id
where x.chamado_em is not null and k.ultima_compra > (x.chamado_em at time zone 'America/Recife')::date
  and k.ultima_compra <= (x.chamado_em at time zone 'America/Recife')::date + 7
  and ((right(regexp_replace(coalesce(k.whatsapp, ''), '\D', '', 'g'), 8) <> '' and right(regexp_replace(coalesce(k.whatsapp, ''), '\D', '', 'g'), 8) = right(regexp_replace(coalesce(x.whatsapp, ''), '\D', '', 'g'), 8))
       or lower(btrim(k.nome)) = lower(btrim(x.nome)) or lower(btrim(k.nome)) like lower(btrim(x.nome)) || ' %')
order by x.id, k.ultima_compra
on conflict (chamar_id) do nothing;

-- ───────────────────────── B1. Venda sem vendedora identificada ─────────────────────────
-- Cada dia de caixa com venda e sem a venda por vendedora, com "Outras vendas" ou com nome que não bate com o time.
create or replace function public.caixa_sem_vendedora(p_portal uuid, p_de date, p_ate date) returns table (
  caixa_id uuid, dia date, loja text, situacao text, valor numeric, nomes text[])
language sql stable security definer set search_path = public as $$
  with c as (
    select c.* from loja_caixa c join portais p on p.id = c.portal_id
    where c.portal_id = p_portal and c.dia between p_de and p_ate and coalesce(c.faturamento, 0) > 0
      and not coalesce(p.sem_equipe, false) and public.pode_ver(p_portal)
  )
  select c.id, c.dia, coalesce(c.loja, ''), 'sem_vendedora', c.faturamento, '{}'::text[]
  from c where jsonb_array_length(coalesce(c.vendedoras, '[]'::jsonb)) = 0
  union all
  select c.id, c.dia, coalesce(c.loja, ''), 'sem_identificar',
    sum(coalesce((v->>'faturamento')::numeric, 0)), array_agg(distinct coalesce(nullif(v->>'nome', ''), 'Outras vendas'))
  from c, jsonb_array_elements(coalesce(c.vendedoras, '[]'::jsonb)) v
  where coalesce(v->>'pessoa_id', '') = '' and coalesce((v->>'faturamento')::numeric, 0) > 0
    -- A dona vendendo (sem estar no time como vendedora) não é pendência: só nomes que parecem de alguém do time ou "Outras vendas" sem dona.
    and lower(coalesce(v->>'nome', '')) !~ '(dona|propriet|s[óo]ci|online|site|instagram|delivery|e-?commerce)'
  group by c.id, c.dia, c.loja
  order by 2, 3
$$;
revoke all on function public.caixa_sem_vendedora(uuid, date, date) from public, anon;
grant execute on function public.caixa_sem_vendedora(uuid, date, date) to authenticated;

-- ───────────────────────── C1–C3. Leitura do time ─────────────────────────
-- Por vendedora no período: funil da Lista da vez, carteira (chamar × chamadas × compras atribuídas), missão da semana.
create or replace function public.equipe_leitura(p_portal uuid, p_de date, p_ate date, p_loja text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with time_ as (
    select e.id, e.nome, coalesce(e.loja, '') loja from loja_equipe e
    where e.portal_id = p_portal and coalesce(e.ativo, true) and e.vez_token is not null
      and not (coalesce(e.funcao, '') ~* '\m(dona|dono|s[óo]ci[ao]|propriet)')
      and (p_loja is null or p_loja = '' or coalesce(e.loja, '') in ('', p_loja))
  ),
  at as (
    select a.pessoa_id, count(*) filter (where a.resultado is not null) atend, count(*) filter (where a.resultado = 'vendeu') vendas,
      (select m.motivo from loja_vez_atend m where m.pessoa_id = a.pessoa_id and m.dia between p_de and p_ate and m.resultado = 'nao_vendeu' and coalesce(m.motivo, '') <> ''
        group by m.motivo order by count(*) desc limit 1) motivo
    from loja_vez_atend a where a.portal_id = p_portal and a.dia between p_de and p_ate group by a.pessoa_id
  ),
  ch as (
    select x.pessoa_id, x.tipo,
      count(*) filter (where coalesce(x.dia, (x.created_at at time zone 'America/Recife')::date) between p_de and p_ate) para_chamar,
      count(*) filter (where (x.chamado_em at time zone 'America/Recife')::date between p_de and p_ate) chamadas
    from loja_chamar x where x.portal_id = p_portal group by x.pessoa_id, x.tipo
  ),
  co as (
    select k.pessoa_id, k.tipo, count(*) compras from loja_chamar_compras k
    where k.portal_id = p_portal and k.chamado_dia between p_de and p_ate group by k.pessoa_id, k.tipo
  ),
  mi as (
    select mp.pessoa_id, sum(mp.enviadas) enviadas, sum(mp.respostas) respostas, sum(mp.vendas) vendas
    from loja_missao_pessoas mp join loja_missoes m on m.id = mp.missao_id
    where mp.portal_id = p_portal and m.semana between p_de - 6 and p_ate group by mp.pessoa_id
  )
  select case when not (public.pode_ver(p_portal) or coalesce(auth.role(), '') = 'service_role') then null else coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'nome', split_part(t.nome, ' ', 1), 'loja', t.loja,
    'funil', jsonb_build_object('atendimentos', coalesce(at.atend, 0), 'vendas', coalesce(at.vendas, 0),
      'conversao', case when coalesce(at.atend, 0) > 0 then round(100.0 * at.vendas / at.atend) end, 'motivo', at.motivo),
    'mensagens', coalesce((select jsonb_object_agg(tp.tipo, jsonb_build_object(
        'para_chamar', coalesce((select para_chamar from ch where ch.pessoa_id = t.id and ch.tipo = tp.tipo), 0),
        'chamadas', coalesce((select chamadas from ch where ch.pessoa_id = t.id and ch.tipo = tp.tipo), 0),
        'compras', coalesce((select compras from co where co.pessoa_id = t.id and co.tipo = tp.tipo), 0)))
      from (values ('pos_venda'), ('resgate'), ('aniversario')) tp(tipo)), '{}'::jsonb),
    'missao', (select jsonb_build_object('enviadas', mi.enviadas, 'respostas', mi.respostas, 'vendas', mi.vendas) from mi where mi.pessoa_id = t.id)
  ) order by t.nome), '[]'::jsonb) end
  from time_ t left join at on at.pessoa_id = t.id
$$;
revoke all on function public.equipe_leitura(uuid, date, date, text) from public, anon;
grant execute on function public.equipe_leitura(uuid, date, date, text) to authenticated, service_role;

-- ───────────────────────── E. Lista de obrigações: dia por item e quem envia ─────────────────────────
-- Fica numa tabela à parte do mapa de fontes: gravar o dia não pode mudar o estado deduzido de cada frente.
create table if not exists public.loja_obrigacoes_agenda (
  portal_id uuid not null references public.portais(id) on delete cascade,
  frente text not null check (frente in ('vendas', 'produtos', 'estoque', 'crediario', 'clientes')),
  dia_semana int check (dia_semana between 1 and 7),
  quem_envia text check (quem_envia in ('dono', 'operador')),
  atualizado_por text,
  atualizado_em timestamptz not null default now(),
  primary key (portal_id, frente)
);
alter table public.loja_obrigacoes_agenda enable row level security;
drop policy if exists loja_obrigacoes_agenda_ver on public.loja_obrigacoes_agenda;
create policy loja_obrigacoes_agenda_ver on public.loja_obrigacoes_agenda for select using (public.pode_caixa(portal_id));
comment on table public.loja_obrigacoes_agenda is 'Lista de obrigações de cada loja: o dia da semana em que o relatório semanal de cada frente vence (1 = segunda … 7 = domingo; sem valor = sábado) e quem envia (dono ou operador; sem valor = operador se a loja tem um). Grava pela função fonte_agenda_salvar.';

-- A lojista (ou a equipe) ajusta o dia e quem envia.
create or replace function public.fonte_agenda_salvar(p_portal uuid, p_frente text, p_dia int, p_quem text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.dono_do_portal(p_portal) then raise exception 'Sem permissão.'; end if;
  insert into loja_obrigacoes_agenda (portal_id, frente, dia_semana, quem_envia, atualizado_por, atualizado_em)
  values (p_portal, p_frente, p_dia, p_quem, (select coalesce(nullif(btrim(nome), ''), email) from perfis where id = auth.uid()), now())
  on conflict (portal_id, frente) do update set dia_semana = excluded.dia_semana, quem_envia = excluded.quem_envia,
    atualizado_por = excluded.atualizado_por, atualizado_em = now();
end $$;
revoke all on function public.fonte_agenda_salvar(uuid, text, int, text) from public, anon;
grant execute on function public.fonte_agenda_salvar(uuid, text, int, text) to authenticated;

-- Quem mandou cada relatório (dono do arquivo) e quando, para a lista mostrar "feito por".
create or replace function public.envios_quem(p_portal uuid, p_prefixos text[]) returns table (caminho text, em timestamptz, por text)
language sql stable security definer set search_path = public, storage as $$
  select o.name, o.created_at, coalesce(nullif(btrim(p.nome), ''), p.email)
  from storage.objects o left join public.perfis p on p.id = o.owner
  where public.pode_caixa(p_portal) and o.bucket_id = 'relatorios' and split_part(o.name, '/', 1) = p_portal::text
    and exists (select 1 from unnest(p_prefixos) x where o.name like x || '%')
$$;
revoke all on function public.envios_quem(uuid, text[]) from public, anon;
grant execute on function public.envios_quem(uuid, text[]) to authenticated;

-- Para quem vai o aviso de uma frente: quem envia (operador = acesso Envios e caixa; dono = quem vê o portal inteiro).
create or replace function public.quem_envia(p_portal uuid, p_frente text, p_loja text default null) returns uuid[]
language sql stable security definer set search_path = public as $$
  with q as (
    select coalesce((select quem_envia from loja_obrigacoes_agenda where portal_id = p_portal and frente = p_frente),
      case when exists (select 1 from perfis f where f.portal_id = p_portal and f.so_caixa and not coalesce(f.vendedora, false) and not coalesce(f.gerente, false)) then 'operador' else 'dono' end) quem),
  com_aviso as (select f.* from perfis f where f.portal_id = p_portal and coalesce(f.papel, '') <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id)),
  op as (select array_agg(distinct f.id) ids from com_aviso f where f.so_caixa and not coalesce(f.vendedora, false) and not coalesce(f.gerente, false)
           and (p_loja is null or f.loja_acesso is null or f.loja_acesso = p_loja)),
  dono as (select array_agg(distinct f.id) ids from com_aviso f where not coalesce(f.so_caixa, false))
  -- Operador sem aviso ligado no celular: o lembrete volta para a dona (ninguém fica sem aviso).
  select case when q.quem = 'operador' then coalesce(op.ids, dono.ids) else dono.ids end from q, op, dono
$$;

-- Lembrete do caixa: vai para quem envia o caixa, e leva para a lista de obrigações.
do $do$
declare src text;
begin
  select prosrc into src from pg_proc where proname = 'lembretes_lojas' and pronamespace = 'public'::regnamespace;
  if src like '%quem_envia%' then return; end if;
  src := replace(src,
    $a$      select array_agg(distinct f.id) into pessoas from perfis f
       where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id)
         and (f.loja_acesso is null or f.loja_acesso = any (faltam));$a$,
    $b$      select array_agg(distinct x) into pessoas from unnest(faltam) l2, unnest(public.quem_envia(r.id, 'vendas', nullif(l2, ''))) x;$b$);
  src := replace(src, $a$'/gestao/caixa', pessoas);$a$, $b$'/envios#obrigacoes', pessoas);$b$);
  if src not like '%quem_envia%' then raise exception 'lembretes_lojas mudou: ajustar a troca.'; end if;
  execute format('create or replace function public.lembretes_lojas(tipo text, dry boolean default false) returns integer language plpgsql security definer set search_path = public as %L', src);
end $do$;

-- Fecha-semana: o aviso do que falta vai para quem envia; a dona recebe o status quando quem envia é outra pessoa.
do $do$
declare src text;
begin
  select prosrc into src from pg_proc where proname = 'leitura_alertas' and pronamespace = 'public'::regnamespace;
  if src like '%quem_envia%' then return; end if;
  src := replace(src,
    $a$    select array_agg(distinct f.id) into pessoas from perfis f
     where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id);
    if not dry and pessoas is not null then perform avisar_lojas(msg, '/envios', pessoas); end if;$a$,
    $b$    pessoas := public.quem_envia(r.id, 'vendas');
    if not dry and pessoas is not null then perform avisar_lojas(msg, '/envios#obrigacoes', pessoas); end if;
    -- A dona vê o status quando quem envia é o operador.
    select array_agg(distinct f.id) into pessoas from perfis f
     where f.portal_id = r.id and f.papel <> 'equipe' and not coalesce(f.so_caixa, false) and exists (select 1 from push_assinaturas a where a.user_id = f.id)
       and not (f.id = any (coalesce(public.quem_envia(r.id, 'vendas'), '{}')));
    if not dry and pessoas is not null then perform avisar_lojas('Status da semana: ainda falta ' || lista_pt(itens) || '. Quem envia já foi avisado.', '/envios#obrigacoes', pessoas); end if;$b$);
  if src not like '%quem_envia%' then raise exception 'leitura_alertas mudou: ajustar a troca.'; end if;
  execute format('create or replace function public.leitura_alertas(dry boolean default false) returns jsonb language plpgsql security definer set search_path = public, storage as %L', src);
end $do$;
