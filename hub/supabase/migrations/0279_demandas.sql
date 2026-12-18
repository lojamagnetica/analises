-- (Renumerada de 0278 para 0279: o main já tinha a 0278_conteudo_arquivos.)
-- Solicitações da empresa (fluxo da CS): todo pedido vira uma tarefa com TIPO, LOJA, DONO e PRAZO.
-- Só o tipo "decisao" é da Camilla. O que estava aberto (conversas, lembretes, solicitações da loja) migra com
-- dono "a_definir" para a triagem da Claudia; nada é apagado (os originais ficam onde estão, ligados por origem_id).
set lock_timeout = '8s';

create table if not exists public.demandas (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid references public.portais(id) on delete set null,
  tipo text not null check (tipo in ('acesso', 'suporte', 'informacao', 'decisao', 'conteudo')),
  titulo text not null,
  detalhe text,
  dono text not null default 'a_definir' check (dono in ('claudia', 'sistema', 'camilla', 'a_definir')),
  prazo date,
  status text not null default 'aberta' check (status in ('aberta', 'andamento', 'feita')),
  -- Suporte com caminho de resolução: a chave do roteiro (lib/demandas.ts) e os passos já feitos {"0": {"em","por"}}.
  roteiro text,
  passos jsonb not null default '{}'::jsonb,
  -- O que aconteceu: [{"em","por","texto"}] (conversão, triagem, passos, escalada).
  historico jsonb not null default '[]'::jsonb,
  origem text not null default 'manual' check (origem in ('manual', 'conversa', 'lembrete', 'solicitacao', 'arquivo')),
  origem_id uuid,
  link text,
  criado_por uuid,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  feito_em timestamptz,
  feito_por uuid,
  -- Pedido novo não nasce sem dono e sem prazo; só o que veio migrado fica "a definir" até a triagem.
  constraint demandas_dono_prazo check ((dono <> 'a_definir' and prazo is not null) or (dono = 'a_definir' and origem <> 'manual'))
);
create unique index if not exists demandas_origem_unica on public.demandas (origem, origem_id)
  where origem_id is not null and origem in ('conversa', 'lembrete', 'solicitacao');
create index if not exists demandas_abertas on public.demandas (dono, status, prazo);
create index if not exists demandas_loja on public.demandas (portal_id, status);
alter table public.demandas enable row level security;
drop policy if exists demandas_equipe on public.demandas;
create policy demandas_equipe on public.demandas for all using (public.is_equipe()) with check (public.is_equipe());

-- Registro de quem mexeu em acesso de loja (criar, nova senha, link fixo, limitar).
create table if not exists public.acessos_registro (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid references public.portais(id) on delete set null,
  alvo_id uuid,
  alvo_nome text,
  acao text not null,
  detalhe text,
  por uuid default auth.uid(),
  por_nome text,
  em timestamptz not null default now()
);
create index if not exists acessos_registro_loja on public.acessos_registro (portal_id, em desc);
alter table public.acessos_registro enable row level security;
drop policy if exists acessos_registro_equipe on public.acessos_registro;
create policy acessos_registro_equipe on public.acessos_registro for all using (public.is_equipe()) with check (public.is_equipe());

-- O tipo pelo texto (palpite para a triagem; a Claudia corrige com um toque).
create or replace function public.demanda_tipo(p_texto text)
returns text language sql immutable as $$
  select case
    when coalesce(p_texto, '') ~* '(acesso|login|senha|liberar|entrar no hub|modo .{0,20}envios|visualiza[cç][aã]o de envios)' then 'acesso'
    when coalesce(p_texto, '') ~* '(erro|n[aã]o (consegue|consigo|abre|aparece|encontr|est[aá] conseguindo)|travou|travando|imprimir|exclus[aã]o|duplicidade|bug)' then 'suporte'
    when coalesce(p_texto, '') ~* '(estrat[eé]gia|orienta[cç][aã]o|n[aã]o entendi|precisamos ajudar|quer saber se|decis)' then 'decisao'
    when coalesce(p_texto, '') ~* '(post|postage|arte|v[ií]deo|gif|conte[uú]do|reels|carrossel|logo|foto)' then 'conteudo'
    else 'informacao' end
$$;

-- Hoje em America/Recife.
create or replace function public.hoje_recife() returns date language sql stable as $$
  select (now() at time zone 'America/Recife')::date
$$;

-- Pedido da loja (Fale com a Camilla) já nasce como solicitação da CS, com dono e prazo.
create or replace function public.demanda_da_solicitacao() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.demandas (portal_id, tipo, titulo, detalhe, dono, prazo, origem, origem_id, link, historico)
  values (new.portal_id,
    case when new.tipo in ('Dúvida', 'Urgente') and public.demanda_tipo(new.texto) = 'informacao' then 'suporte' else public.demanda_tipo(new.texto) end,
    coalesce(nullif(left(regexp_replace(coalesce(new.texto, ''), '\s+', ' ', 'g'), 140), ''), 'Áudio da loja no Fale com a Camilla'),
    new.texto, 'claudia', public.hoje_recife() + case when new.tipo = 'Urgente' then 0 else 1 end,
    'solicitacao', new.id, '/equipe/duvidas',
    jsonb_build_array(jsonb_build_object('em', now(), 'por', coalesce(new.autor_nome, 'Loja'), 'texto', 'Pedido da loja no Fale com a Camilla (' || new.tipo || ').')))
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists solicitacoes_vira_demanda on public.solicitacoes;
create trigger solicitacoes_vira_demanda after insert on public.solicitacoes for each row execute function public.demanda_da_solicitacao();

-- O status da solicitação da loja acompanha o andamento (é o que a loja vê no Fale com a Camilla).
create or replace function public.demanda_status_loja() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if pg_trigger_depth() = 1 and new.origem = 'solicitacao' and new.origem_id is not null and new.status is distinct from old.status and new.status in ('andamento', 'feita') then
    update public.solicitacoes set status = case new.status when 'andamento' then 'Em andamento' else 'Concluída' end, updated_at = now()
    where id = new.origem_id and status <> 'Concluída';
  end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists demandas_status_loja on public.demandas;
create trigger demandas_status_loja before update on public.demandas for each row execute function public.demanda_status_loja();

-- ── Migração do que estava aberto (dono "a definir", nada some) ──
-- Conversas abertas (o prazo vem do lembrete ligado a ela, quando há).
insert into public.demandas (portal_id, tipo, titulo, detalhe, dono, prazo, origem, origem_id, link, criado_por, criado_em, historico)
select c.portal_id, public.demanda_tipo(c.texto),
  coalesce(nullif(left(regexp_replace(c.texto, '\s+', ' ', 'g'), 140), ''), case when jsonb_array_length(coalesce(c.arquivos, '[]'::jsonb)) > 0 then 'Arquivo enviado na conversa' else 'Mensagem sem texto' end),
  c.texto, 'a_definir',
  (select min(l.quando)::date from public.equipe_lembretes l where l.conversa_id = c.id and not l.feito),
  'conversa', c.id, '/equipe/contatos' || case when c.portal_id is not null then '?loja=' || c.portal_id else '' end, c.autor, c.created_at,
  jsonb_build_array(jsonb_build_object('em', now(), 'por', 'Hub', 'texto', 'Veio da conversa da equipe de ' || to_char(c.created_at at time zone 'America/Recife', 'DD/MM') || ' (' || coalesce(c.autor_nome, 'equipe') || '). Falta definir o dono e o prazo.'))
from public.equipe_conversas c
where c.status = 'aberta'
on conflict do nothing;

-- Lembretes abertos que não são de uma conversa já migrada.
insert into public.demandas (portal_id, tipo, titulo, detalhe, dono, prazo, origem, origem_id, link, criado_por, criado_em, historico)
select l.portal_id, public.demanda_tipo(l.texto), left(regexp_replace(l.texto, '\s+', ' ', 'g'), 140), l.texto, 'a_definir',
  l.quando::date, 'lembrete', l.id, l.link,
  case when l.criado_por ~ '^[0-9a-f-]{36}$' then l.criado_por::uuid end, l.created_at,
  jsonb_build_array(jsonb_build_object('em', now(), 'por', 'Hub', 'texto', 'Veio dos lembretes da equipe. Falta definir o dono e o prazo.'))
from public.equipe_lembretes l
where not l.feito
  and not exists (select 1 from public.equipe_conversas c where c.id = l.conversa_id and c.status = 'aberta')
on conflict do nothing;

-- Pedidos da loja ainda sem resposta.
insert into public.demandas (portal_id, tipo, titulo, detalhe, dono, prazo, origem, origem_id, link, criado_em, historico)
select s.portal_id,
  case when s.tipo in ('Dúvida', 'Urgente') and public.demanda_tipo(s.texto) = 'informacao' then 'suporte' else public.demanda_tipo(s.texto) end,
  coalesce(nullif(left(regexp_replace(coalesce(s.texto, ''), '\s+', ' ', 'g'), 140), ''), 'Áudio da loja no Fale com a Camilla'),
  s.texto, 'a_definir', null, 'solicitacao', s.id, '/equipe/duvidas', s.created_at,
  jsonb_build_array(jsonb_build_object('em', now(), 'por', 'Hub', 'texto', 'Pedido da loja (' || s.tipo || ') ainda sem resposta. Falta definir o dono e o prazo.'))
from public.solicitacoes s
where s.status in ('Recebida', 'Em andamento')
on conflict do nothing;

-- O pedido respondido ou concluído na tela de Dúvidas também anda na solicitação (sem laço: só na primeira camada).
create or replace function public.solicitacao_status_demanda() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if pg_trigger_depth() = 1 and new.status is distinct from old.status then
    if new.status = 'Concluída' then
      update public.demandas set status = 'feita', feito_em = now(),
        historico = historico || jsonb_build_array(jsonb_build_object('em', now(), 'por', 'Hub', 'texto', 'Pedido concluído na tela de Dúvidas.'))
      where origem = 'solicitacao' and origem_id = new.id and status <> 'feita';
    elsif new.status in ('Respondida', 'Em andamento') then
      update public.demandas set status = 'andamento',
        historico = historico || jsonb_build_array(jsonb_build_object('em', now(), 'por', 'Hub', 'texto', 'Pedido ' || lower(new.status) || ' na tela de Dúvidas.'))
      where origem = 'solicitacao' and origem_id = new.id and status = 'aberta';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists solicitacoes_status_demanda on public.solicitacoes;
create trigger solicitacoes_status_demanda after update of status on public.solicitacoes for each row execute function public.solicitacao_status_demanda();
