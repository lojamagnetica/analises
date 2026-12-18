-- Caso "Área da empresa: autonomia da CS e fluxo de solicitações" (18/12/2026).
-- Todo pedido interno vira uma solicitação com tipo, loja, dono e prazo. O chat continua para conversa,
-- os lembretes continuam existindo (viram solicitação sozinhos) e nada do que estava aberto é apagado.
set lock_timeout = '8s';

-- Dia útil (seg a sex) n dias depois de d.
create or replace function public.dia_util_mais(d date, n int) returns date
language plpgsql immutable as $$
declare r date := d; k int := 0;
begin
  while k < n loop
    r := r + 1;
    if extract(isodow from r) < 6 then k := k + 1; end if;
  end loop;
  return r;
end $$;

-- O tipo pelo texto (o mesmo critério de hub/lib/solicitacoes.ts).
create or replace function public.tipo_do_texto(t text) returns text
language sql immutable as $$
  select case
    when t ~* '(acesso|senha|login|entrar no hub|convite|e-?mail de confirma)' then 'acesso'
    when t ~* '(erro|n[aã]o (consegue|consigo|aparece|abre|carrega|funciona)|travou|travando|bug|sem acesso)' then 'suporte'
    when t ~* '(post|arte|carrossel|reels?|legenda|conte[uú]do|stor(y|ies)|v[ií]deo|card)' then 'conteudo'
    when t ~* '(estrat[eé]gia|decid|decis[aã]o|orienta|meta|aprovar|qual (o|a) melhor|o que (eu )?fa[cç]o)' then 'decisao'
    else 'informacao' end
$$;

create table if not exists public.equipe_solicitacoes (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid references public.portais (id) on delete set null,
  tipo text not null check (tipo in ('acesso', 'suporte', 'informacao', 'decisao', 'conteudo')),
  titulo text not null,
  detalhe text,
  -- Quem resolve: a CS, a Camilla, o próprio Hub (sistema) ou ainda sem dono (triagem da CS).
  dono text not null default 'a_definir' check (dono in ('cs', 'camilla', 'sistema', 'a_definir')),
  prazo date,
  status text not null default 'aberta' check (status in ('aberta', 'andamento', 'aguardando_loja', 'concluida')),
  roteiro text,                               -- chave do roteiro de suporte (hub/lib/suporte.ts)
  passos jsonb not null default '[]'::jsonb,  -- passos do roteiro já feitos
  historico jsonb not null default '[]'::jsonb, -- [{em, por, texto}]: o que já foi tentado
  arquivos jsonb not null default '[]'::jsonb,
  link text,
  origem text not null default 'manual',     -- manual | conversa | lembrete | loja | arquivo | migracao
  conversa_id uuid references public.equipe_conversas (id) on delete set null,
  lembrete_id uuid references public.equipe_lembretes (id) on delete set null,
  solicitacao_loja_id uuid references public.solicitacoes (id) on delete set null,
  escalada boolean not null default false,
  criado_por text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  concluida_em timestamptz,
  concluida_por text
);
create unique index if not exists equipe_solicitacoes_lembrete on public.equipe_solicitacoes (lembrete_id) where lembrete_id is not null;
create unique index if not exists equipe_solicitacoes_conversa on public.equipe_solicitacoes (conversa_id) where conversa_id is not null and origem in ('conversa', 'migracao');
create unique index if not exists equipe_solicitacoes_loja on public.equipe_solicitacoes (solicitacao_loja_id) where solicitacao_loja_id is not null;
create index if not exists equipe_solicitacoes_abertas on public.equipe_solicitacoes (dono, status, prazo);
alter table public.equipe_solicitacoes enable row level security;
drop policy if exists equipe_solicitacoes_equipe on public.equipe_solicitacoes;
create policy equipe_solicitacoes_equipe on public.equipe_solicitacoes for all using (public.is_equipe()) with check (public.is_equipe());
grant select, insert, update on public.equipe_solicitacoes to authenticated;

-- Registro de quem mexeu em acesso de loja (criar, nova senha, vendedora, remover). Só se acrescenta.
create table if not exists public.equipe_acessos_registro (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid references public.portais (id) on delete set null,
  pessoa_email text,
  pessoa_nome text,
  acao text not null,
  por uuid default auth.uid(),
  por_nome text,
  obs text,
  em timestamptz not null default now()
);
alter table public.equipe_acessos_registro enable row level security;
drop policy if exists acessos_registro_ler on public.equipe_acessos_registro;
create policy acessos_registro_ler on public.equipe_acessos_registro for select using (public.is_equipe());
drop policy if exists acessos_registro_gravar on public.equipe_acessos_registro;
create policy acessos_registro_gravar on public.equipe_acessos_registro for insert with check (public.is_equipe() and por = auth.uid());
grant select, insert on public.equipe_acessos_registro to authenticated;

-- ───── Sincronia: lembrete, conversa e pedido da loja andam junto com a solicitação ─────

-- Lembrete novo (de qualquer lugar do Hub) nasce como solicitação, com o dono de quem ia receber o lembrete.
create or replace function public.lembrete_vira_solicitacao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.equipe_solicitacoes (portal_id, tipo, titulo, dono, prazo, link, origem, lembrete_id, conversa_id, criado_por, created_at)
  values (new.portal_id, public.tipo_do_texto(new.texto), left(new.texto, 500),
          case when new.responsavel is null then 'a_definir'
               when exists (select 1 from public.perfis where id = new.responsavel and aprova) then 'camilla' else 'cs' end,
          coalesce(new.quando, public.dia_util_mais(current_date, 1)), new.link, 'lembrete', new.id, new.conversa_id, new.criado_por, new.created_at)
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists lembrete_vira_solicitacao on public.equipe_lembretes;
create trigger lembrete_vira_solicitacao after insert on public.equipe_lembretes for each row execute function public.lembrete_vira_solicitacao();

-- Lembrete marcado como feito em outra tela fecha a solicitação (e o contrário, abaixo).
create or replace function public.lembrete_feito_fecha() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.feito and not old.feito then
    update public.equipe_solicitacoes set status = 'concluida', concluida_em = now(), concluida_por = coalesce(concluida_por, 'lembrete'), updated_at = now()
     where lembrete_id = new.id and status <> 'concluida';
  elsif not new.feito and old.feito then
    update public.equipe_solicitacoes set status = 'aberta', concluida_em = null, concluida_por = null, updated_at = now()
     where lembrete_id = new.id and status = 'concluida';
  end if;
  if new.quando is distinct from old.quando and new.quando is not null then
    update public.equipe_solicitacoes set prazo = new.quando, updated_at = now() where lembrete_id = new.id and status <> 'concluida';
  end if;
  return new;
end $$;
drop trigger if exists lembrete_feito_fecha on public.equipe_lembretes;
create trigger lembrete_feito_fecha after update on public.equipe_lembretes for each row execute function public.lembrete_feito_fecha();

-- Pedido novo da loja (Fale com a Camilla) já nasce como solicitação da CS, com o prazo de 1 dia útil.
create or replace function public.pedido_da_loja_vira_solicitacao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Aberta pela própria equipe (aviso de suporte para a loja acompanhar): a solicitação da equipe já existe.
  if exists (select 1 from public.perfis where id = new.autor and papel = 'equipe') then return new; end if;
  insert into public.equipe_solicitacoes (portal_id, tipo, titulo, detalhe, dono, prazo, link, origem, solicitacao_loja_id, criado_por, created_at)
  values (new.portal_id, public.tipo_do_texto(coalesce(new.texto, '') || ' ' || coalesce(new.transcricao, '')),
          left(coalesce(nullif(new.texto, ''), new.transcricao, 'Áudio da loja'), 500), null, 'cs',
          public.dia_util_mais((new.created_at at time zone 'America/Recife')::date, 1), '/equipe/duvidas', 'loja', new.id, new.autor_nome, new.created_at)
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists pedido_da_loja_vira_solicitacao on public.solicitacoes;
create trigger pedido_da_loja_vira_solicitacao after insert on public.solicitacoes for each row execute function public.pedido_da_loja_vira_solicitacao();

-- A solicitação mudou de status: fecha o lembrete e a conversa ligados, e a loja vê o andamento do pedido dela.
create or replace function public.solicitacao_sincroniza() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if new.lembrete_id is not null then
      update public.equipe_lembretes set feito = (new.status = 'concluida') where id = new.lembrete_id and feito is distinct from (new.status = 'concluida');
    end if;
    if new.conversa_id is not null and new.origem in ('conversa', 'migracao') then
      update public.equipe_conversas set status = case when new.status = 'concluida' then 'concluida' else 'aberta' end
       where id = new.conversa_id and status is distinct from (case when new.status = 'concluida' then 'concluida' else 'aberta' end);
    end if;
    if new.solicitacao_loja_id is not null then
      update public.solicitacoes set status = case new.status when 'concluida' then 'Concluída' when 'aberta' then 'Recebida' else 'Em andamento' end, updated_at = now()
       where id = new.solicitacao_loja_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists solicitacao_sincroniza on public.equipe_solicitacoes;
create trigger solicitacao_sincroniza after update on public.equipe_solicitacoes for each row execute function public.solicitacao_sincroniza();

-- ───── Migração do que estava aberto (nada some): dono "a definir" para a triagem da Claudia ─────

insert into public.equipe_solicitacoes (portal_id, tipo, titulo, dono, prazo, link, origem, conversa_id, arquivos, criado_por, created_at)
select c.portal_id,
       case when jsonb_array_length(coalesce(c.arquivos::jsonb, '[]'::jsonb)) > 0 and c.texto !~* '(erro|acesso|senha)' then 'informacao' else public.tipo_do_texto(c.texto) end,
       left(coalesce(nullif(c.texto, ''), 'Arquivo enviado na conversa'), 500), 'a_definir',
       public.dia_util_mais(current_date, 1), null, 'migracao', c.id, coalesce(c.arquivos::jsonb, '[]'::jsonb), c.autor_nome, c.created_at
  from public.equipe_conversas c
 where c.status = 'aberta'
on conflict do nothing;

insert into public.equipe_solicitacoes (portal_id, tipo, titulo, dono, prazo, link, origem, lembrete_id, conversa_id, criado_por, created_at)
select l.portal_id, public.tipo_do_texto(l.texto), left(l.texto, 500), 'a_definir',
       coalesce(l.quando, public.dia_util_mais(current_date, 1)), l.link, 'lembrete', l.id, l.conversa_id, l.criado_por, l.created_at
  from public.equipe_lembretes l
 where not l.feito
on conflict do nothing;

insert into public.equipe_solicitacoes (portal_id, tipo, titulo, dono, prazo, link, origem, solicitacao_loja_id, criado_por, created_at)
select s.portal_id, public.tipo_do_texto(coalesce(s.texto, '') || ' ' || coalesce(s.transcricao, '')),
       left(coalesce(nullif(s.texto, ''), s.transcricao, 'Áudio da loja'), 500), 'a_definir',
       public.dia_util_mais(current_date, 1), '/equipe/duvidas', 'loja', s.id, s.autor_nome, s.created_at
  from public.solicitacoes s
 where s.status in ('Recebida', 'Em andamento')
on conflict do nothing;
