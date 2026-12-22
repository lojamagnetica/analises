-- Missão da semana por vendedora (aprovada pela Camilla em 22/12/2026).
-- A missão nasce do resultado e quem passa é a gestão: uma missão para o time todo OU uma por vendedora.
-- Regra do banco: na semana (e na loja), cada vendedora tem UMA missão só. A individual vale; sem ela, vale a do time.
-- A missão guarda o motivo e o número do resultado que a gerou, e de onde veio (gestora, leitura, sugestão do Hub).
-- Trocar de individual para a do time (e o contrário) move a linha da pessoa: a contagem dela não se perde.
-- A missão da vendedora aparece no aplicativo dela (vez_atalhos) e a página dela traz, na missão "retomar",
-- os atendimentos sem venda da Lista da vez.
set lock_timeout = '8s';

alter table public.loja_missoes add column if not exists pessoa_id uuid references public.loja_equipe (id) on delete cascade;
alter table public.loja_missoes add column if not exists motivo text not null default '';
alter table public.loja_missoes add column if not exists indicador text not null default '';
alter table public.loja_missoes add column if not exists origem text not null default 'gestora';
alter table public.loja_missoes drop constraint if exists loja_missoes_portal_semana_loja_key;
create unique index if not exists loja_missoes_uma_por_dono
  on public.loja_missoes (portal_id, semana, loja, coalesce(pessoa_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- A semana e a loja da missão ficam também na linha da pessoa, para o banco garantir uma missão por pessoa.
alter table public.loja_missao_pessoas add column if not exists semana date;
alter table public.loja_missao_pessoas add column if not exists loja text not null default '';
update public.loja_missao_pessoas x set semana = m.semana, loja = coalesce(m.loja, '')
  from public.loja_missoes m where m.id = x.missao_id and x.semana is null;
create or replace function public.missao_pessoa_semana() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select m.semana, coalesce(m.loja, '') into new.semana, new.loja from loja_missoes m where m.id = new.missao_id;
  return new;
end $$;
drop trigger if exists missao_pessoa_semana on public.loja_missao_pessoas;
create trigger missao_pessoa_semana before insert or update of missao_id on public.loja_missao_pessoas
  for each row execute function public.missao_pessoa_semana();
create unique index if not exists loja_missao_pessoas_uma_por_semana
  on public.loja_missao_pessoas (pessoa_id, semana, loja) where pessoa_id is not null;

-- Salvar a missão: p_pessoa null = a do time (entra quem do time ainda não tem missão na semana);
-- com p_pessoa = a individual (a linha da pessoa passa para ela, com a contagem).
create or replace function public.missao_salvar(p_portal uuid, p_semana date, p_loja text, p_pessoa uuid, p_campos jsonb, p_time jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; l text := coalesce(p_loja, ''); r record;
begin
  if not public.pode_ver(p_portal) then raise exception 'Sem acesso a esta loja.'; end if;
  select id into v_id from loja_missoes where portal_id = p_portal and semana = p_semana and loja = l and pessoa_id is not distinct from p_pessoa;
  if v_id is null then
    insert into loja_missoes (portal_id, semana, loja, pessoa_id, foco, criterio, mensagem, meta, obs, motivo, indicador, origem)
    values (p_portal, p_semana, l, p_pessoa, coalesce(p_campos->>'foco', ''), coalesce(p_campos->>'criterio', ''), coalesce(p_campos->>'mensagem', ''),
      coalesce((p_campos->>'meta')::int, 20), coalesce(p_campos->>'obs', ''), coalesce(p_campos->>'motivo', ''), coalesce(p_campos->>'indicador', ''),
      coalesce(nullif(p_campos->>'origem', ''), 'gestora'))
    returning id into v_id;
  else
    update loja_missoes set foco = coalesce(p_campos->>'foco', foco), criterio = coalesce(p_campos->>'criterio', criterio),
      mensagem = coalesce(p_campos->>'mensagem', mensagem), meta = coalesce((p_campos->>'meta')::int, meta), obs = coalesce(p_campos->>'obs', obs),
      motivo = coalesce(p_campos->>'motivo', motivo), indicador = coalesce(p_campos->>'indicador', indicador),
      origem = coalesce(nullif(p_campos->>'origem', ''), origem)
    where id = v_id;
  end if;
  for r in select * from jsonb_to_recordset(coalesce(p_time, '[]'::jsonb)) as t(id uuid, nome text) loop
    if p_pessoa is null then
      if not exists (select 1 from loja_missao_pessoas where pessoa_id = r.id and semana = p_semana and loja = l) then
        insert into loja_missao_pessoas (missao_id, portal_id, pessoa_id, pessoa_nome) values (v_id, p_portal, r.id, coalesce(r.nome, ''));
      end if;
    elsif r.id = p_pessoa then
      update loja_missao_pessoas set missao_id = v_id where pessoa_id = r.id and semana = p_semana and loja = l;
      if not found then
        insert into loja_missao_pessoas (missao_id, portal_id, pessoa_id, pessoa_nome) values (v_id, p_portal, r.id, coalesce(r.nome, ''));
      end if;
    end if;
  end loop;
  return (select to_jsonb(m) from loja_missoes m where m.id = v_id);
end $$;
revoke execute on function public.missao_salvar(uuid, date, text, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.missao_salvar(uuid, date, text, uuid, jsonb, jsonb) to authenticated;

-- A individual volta para a do time: a linha da pessoa passa para a missão do time (com a contagem).
-- A missão individual é excluída depois pela tela (com a confirmação da gestora).
create or replace function public.missao_voltar_ao_time(p_missao uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare m loja_missoes; t uuid;
begin
  select * into m from loja_missoes where id = p_missao;
  if m.id is null or m.pessoa_id is null or not public.pode_ver(m.portal_id) then return false; end if;
  select id into t from loja_missoes where portal_id = m.portal_id and semana = m.semana and loja = m.loja and pessoa_id is null;
  if t is null then return false; end if;
  update loja_missao_pessoas set missao_id = t where missao_id = p_missao;
  return true;
end $$;
revoke execute on function public.missao_voltar_ao_time(uuid) from public, anon;
grant execute on function public.missao_voltar_ao_time(uuid) to authenticated;

-- O aplicativo da vendedora: o link e o resumo da missão DELA (individual ou a do time).
create or replace function public.vez_atalhos(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with q as (select * from public.vez_quem(p_token)),
  hoje as (select (now() at time zone 'America/Recife')::date d),
  mi as (select x.token, m.foco, m.meta, m.motivo, m.indicador, m.pessoa_id is not null individual, x.enviadas
         from public.loja_missao_pessoas x join public.loja_missoes m on m.id = x.missao_id, q, hoje
         where x.pessoa_id = q.id and m.semana between hoje.d - 6 and hoje.d
         order by m.semana desc, (m.pessoa_id is not null) desc limit 1)
  select case when not exists (select 1 from q) then null else jsonb_build_object(
    'missao', (select token from mi),
    'missao_info', (select jsonb_build_object('foco', foco, 'meta', meta, 'motivo', motivo, 'indicador', indicador, 'individual', individual, 'enviadas', enviadas) from mi),
    'canais', (select c.token from public.loja_canais_medicao c, q, hoje
               where c.portal_id = q.portal_id and c.ativa and hoje.d between c.inicio and c.fim
               order by c.inicio desc limit 1)
  ) end
$$;
revoke execute on function public.vez_atalhos(uuid) from public;
grant execute on function public.vez_atalhos(uuid) to anon, authenticated;

-- A página da missão: o motivo, se é dela só, e (na missão "retomar") os atendimentos sem venda dela na Lista da vez.
create or replace function public.missao_abrir(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('pessoa', split_part(x.pessoa_nome, ' ', 1), 'loja', p.loja, 'semana', m.semana, 'foco', m.foco, 'criterio', m.criterio,
    'mensagem', m.mensagem, 'meta', m.meta, 'obs', m.obs, 'enviadas', x.enviadas, 'respostas', x.respostas, 'vendas', x.vendas,
    'motivo', m.motivo, 'indicador', m.indicador, 'individual', m.pessoa_id is not null,
    'lista', case when m.foco = 'retomar' then coalesce((
      select jsonb_agg(jsonb_build_object('dia', a.dia, 'cliente', a.cliente, 'motivo', a.motivo) order by a.dia desc)
      from public.loja_vez_atend a
      where a.pessoa_id = x.pessoa_id and a.resultado = 'nao_vendeu' and a.dia between m.semana - 7 and m.semana + 6), '[]'::jsonb) end)
  from public.loja_missao_pessoas x join public.loja_missoes m on m.id = x.missao_id join public.portais p on p.id = x.portal_id
  where p_token is not null and x.token = p_token
$$;
revoke execute on function public.missao_abrir(uuid) from public;
grant execute on function public.missao_abrir(uuid) to anon, authenticated;

-- Área da equipe e Leitura (visão da equipe): o andamento da missão de cada vendedora diz qual é a missão dela.
create or replace function public.equipe_leitura(p_portal uuid, p_de date, p_ate date, p_loja text default null)
returns jsonb language sql stable security definer set search_path = public as $function$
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
    select mp.pessoa_id, sum(mp.enviadas) enviadas, sum(mp.respostas) respostas, sum(mp.vendas) vendas,
      (array_agg(m.foco order by m.semana desc))[1] foco, (array_agg(m.pessoa_id is not null order by m.semana desc))[1] individual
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
    'missao', (select jsonb_build_object('enviadas', mi.enviadas, 'respostas', mi.respostas, 'vendas', mi.vendas, 'foco', mi.foco, 'individual', mi.individual) from mi where mi.pessoa_id = t.id)
  ) order by t.nome), '[]'::jsonb) end
  from time_ t left join at on at.pessoa_id = t.id
$function$;
