-- Aprovação da campanha no Hub (pedido da Camilla, 27/12/2026): antes de liberar, quem decide na loja vê a campanha
-- inteira em /campanha/aprovar (a visão do livro, o Antes e as Semanas) e responde ponto a ponto: aprovo, não dá, valor.
-- A campanha continua em rascunho: a loja só lê por estas funções, sem copiar mensagem com [valor] em aberto.
-- A liberação segue sendo a de sempre (liberar_operacional, com o checklist).
set lock_timeout = '8s';

create table if not exists public.campanha_aprovacao (
  campanha_id uuid primary key references public.loja_campanhas(id) on delete cascade,
  portal_id uuid not null references public.portais(id) on delete cascade,
  aberta boolean not null default false,          -- a loja só vê depois que a equipe abre
  livro jsonb not null default '[]'::jsonb,       -- [{ id, fundo: ""|"bege"|"navy"|"navy capa", capitulo, titulo, html }] na ordem do livro
  pontos jsonb not null default '[]'::jsonb,      -- [{ n, grupo, titulo, proposta, pede }]
  respostas jsonb not null default '{}'::jsonb,   -- { "1": { r: "aprovo"|"nao_da"|"", obs, por, em } }
  historico jsonb not null default '[]'::jsonb,   -- toda resposta dada, na ordem
  enviada_em timestamptz,
  enviada_por text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists campanha_aprovacao_portal on public.campanha_aprovacao (portal_id);
alter table public.campanha_aprovacao enable row level security;
drop policy if exists campanha_aprovacao_equipe on public.campanha_aprovacao;
create policy campanha_aprovacao_equipe on public.campanha_aprovacao for all to authenticated
  using (public.is_equipe()) with check (public.is_equipe());

-- Abrir: a campanha pedida ou, sem id, a mais recente aberta da loja. Quem gerencia lê; quem decide responde.
create or replace function public.campanha_aprovacao_abrir(p_portal uuid, p_id uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'campanha', jsonb_build_object('id', c.id, 'portal_id', c.portal_id, 'nome', c.nome, 'chamada', c.chamada,
      'inicio', c.inicio, 'fim', c.fim, 'antes', c.antes, 'dias', c.dias, 'status', c.status),
    'aberta', a.aberta, 'livro', a.livro, 'pontos', a.pontos, 'respostas', a.respostas,
    'enviada_em', a.enviada_em, 'enviada_por', a.enviada_por,
    'pode_responder', c.status = 'rascunho' and (is_equipe() or not so_caixa()))
  from campanha_aprovacao a join loja_campanhas c on c.id = a.campanha_id
  where a.portal_id = p_portal and (p_id is null or a.campanha_id = p_id)
    and (is_equipe() or (a.aberta and pode_ver(a.portal_id)))
  order by a.created_at desc limit 1
$$;

create or replace function public.campanha_aprovacao_responder(p_id uuid, p_n int, p_r text, p_obs text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; resp jsonb;
begin
  if coalesce(p_r, '') not in ('', 'aprovo', 'nao_da') then raise exception 'Resposta inválida'; end if;
  resp := jsonb_build_object('r', coalesce(p_r, ''), 'obs', left(coalesce(trim(p_obs), ''), 1000),
    'por', coalesce((select nome from perfis where id = auth.uid()), ''), 'em', now());
  update campanha_aprovacao a
     set respostas = a.respostas || jsonb_build_object(p_n::text, resp),
         historico = a.historico || jsonb_build_array(resp || jsonb_build_object('n', p_n)),
         updated_at = now()
    from loja_campanhas c
   where a.campanha_id = p_id and c.id = a.campanha_id and c.status = 'rascunho'
     and (is_equipe() or (a.aberta and pode_ver(a.portal_id) and not so_caixa()))
     and exists (select 1 from jsonb_array_elements(a.pontos) p where (p->>'n')::int = p_n)
  returning a.respostas into v;
  if v is null then raise exception 'Não deu para gravar esta resposta'; end if;
  return v;
end $$;

-- Terminou: avisa quem aprova na equipe. Dá para mudar uma resposta depois, até a campanha ser liberada.
create or replace function public.campanha_aprovacao_enviar(p_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare a campanha_aprovacao; faltam int; quem text; nome_c text; para uuid[];
begin
  select x.* into a from campanha_aprovacao x join loja_campanhas c on c.id = x.campanha_id
   where x.campanha_id = p_id and c.status = 'rascunho'
     and (is_equipe() or (x.aberta and pode_ver(x.portal_id) and not so_caixa())) for update of x;
  if a.campanha_id is null then raise exception 'Campanha não encontrada'; end if;
  select count(*) into faltam from jsonb_array_elements(a.pontos) p where coalesce(a.respostas->(p->>'n')->>'r', '') = '';
  if faltam > 0 then raise exception 'Ainda falta responder % ponto(s)', faltam; end if;
  select coalesce(nome, '') into quem from perfis where id = auth.uid();
  update campanha_aprovacao set enviada_em = now(), enviada_por = quem, updated_at = now() where campanha_id = p_id;
  if not is_equipe() then
    select nome into nome_c from loja_campanhas where id = p_id;
    select array_agg(id) into para from perfis where papel = 'equipe' and aprova;
    perform avisar_equipe(para, quem || ' respondeu a aprovação da campanha ' || nome_c || '.', '/campanha/aprovar?id=' || p_id);
  end if;
  return now();
end $$;

revoke all on function public.campanha_aprovacao_abrir(uuid, uuid) from public, anon;
revoke all on function public.campanha_aprovacao_responder(uuid, int, text, text) from public, anon;
revoke all on function public.campanha_aprovacao_enviar(uuid) from public, anon;
grant execute on function public.campanha_aprovacao_abrir(uuid, uuid) to authenticated;
grant execute on function public.campanha_aprovacao_responder(uuid, int, text, text) to authenticated;
grant execute on function public.campanha_aprovacao_enviar(uuid) to authenticated;
