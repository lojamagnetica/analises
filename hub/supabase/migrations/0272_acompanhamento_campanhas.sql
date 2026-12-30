-- Acompanhamento da CS pela estratégia da loja (piloto da Luciana, mesmo modelo da área Campanhas: portais.area_campanhas).
-- Cada campanha liberada (Método 15D) gera sozinha os lembretes da Claudia, com o link da página da campanha:
--   véspera (dia antes do dia 1) · abertura (dia do Aviso 1 do Grupo VIP) · última chamada (dia do último Aviso)
--   · fechamento da quinzena (dia seguinte ao fim) = a checagem a cada 15 dias.
-- Domingo passa para segunda. Nada depois do fim do contrato ativo. Os lembretes saem do JSON da campanha (loja_campanhas.dias),
-- então mudou a data da campanha, os lembretes automáticos ainda não feitos são refeitos.
set lock_timeout = '8s';

create or replace function public.acompanhamento_campanha_datas(p_campanha uuid)
returns table (quando date, tipo text, texto text, link text)
language sql stable security definer set search_path = public as $$
  with c as (
    select c.*, p.loja as nome_loja, p.area_campanhas, p.cs_acompanha,
           (select ct.fim from contratos ct where ct.portal_id = c.portal_id and ct.status = 'Ativo' order by ct.inicio desc nulls last limit 1) as contrato_fim,
           (select n.nome || ' (' || to_char(n.inicio, 'DD/MM') || ')' from loja_campanhas n
             where n.portal_id = c.portal_id and n.status = 'liberada' and n.inicio > c.inicio and n.inicio <= c.fim + 3 order by n.inicio limit 1) as proxima
    from loja_campanhas c join portais p on p.id = c.portal_id
    where c.id = p_campanha and c.status = 'liberada' and p.ativo and coalesce(p.area_campanhas, false) and coalesce(p.cs_acompanha, true)
  ),
  avisos as (
    select (d.k)::date as dia
    from c, jsonb_each(case when jsonb_typeof(c.dias) = 'object' then c.dias else '{}'::jsonb end) d(k, v),
         jsonb_array_elements(coalesce(v->'itens', '[]')) i
    where d.k ~ '^\d{4}-\d{2}-\d{2}$' and i->>'titulo' ilike 'Aviso % do Grupo VIP%'
  ),
  marcos as (
    select c.inicio - 1 as dia, 'vespera' as tipo,
      c.nome_loja || ' · ' || c.nome || ' começa em ' || to_char(c.inicio, 'DD/MM') || ' (dias 1 a 3 só suspense nos stories). '
        || 'Confira se a loja já abriu a campanha e se os posts estão programados. Se travou em algo, ajude a programar ali mesmo.' as texto
    from c
    -- campanha emendada na anterior: a véspera já vai junto no fechamento da anterior
    where not exists (select 1 from loja_campanhas a where a.portal_id = c.portal_id and a.status = 'liberada' and a.id <> c.id and a.fim between c.inicio - 3 and c.inicio - 1)
    union all
    select coalesce((select min(dia) from avisos), c.inicio + 3), 'abertura',
      c.nome_loja || ' · abertura de ' || c.nome || ' em ' || to_char(coalesce((select min(dia) from avisos), c.inicio + 3), 'DD/MM')
        || ': confira no Instagram se saiu o post 1 e no Grupo VIP o aviso 1. Se não saiu, mande a mensagem pronta para ela só copiar, sem cobrança.'
    from c
    union all
    select coalesce((select max(dia) from avisos where dia > (select min(dia) from avisos)), c.fim - 2), 'ultima',
      c.nome_loja || ' · última chamada de ' || c.nome || ' em ' || to_char(coalesce((select max(dia) from avisos where dia > (select min(dia) from avisos)), c.fim - 2), 'DD/MM')
        || ': confira o último post e o último aviso no Grupo VIP. Lembre a loja de responder quem comentou.'
    from c
    union all
    select c.fim + 1, 'fechamento',
      c.nome_loja || ' · fechamento da quinzena (' || c.nome || '): pergunte como foi (quem chamou, o que mais saiu, o que ficou difícil) e registre no contato da loja.'
        || coalesce(' A próxima, ' || c.proxima || ', já começou ou começa agora: confira se a loja abriu a campanha e se os posts estão programados.', '')
    from c
  )
  select case when extract(isodow from m.dia) = 7 then m.dia + 1 else m.dia end, m.tipo, m.texto, '/campanha?id=' || c.id
  from marcos m, c
  where m.dia is not null and (c.contrato_fim is null or m.dia <= c.contrato_fim)
$$;
revoke all on function public.acompanhamento_campanha_datas(uuid) from public, anon, authenticated;

create or replace function public.acompanhamento_campanha(p_campanha uuid)
returns int language plpgsql security definer set search_path = public as $$
declare cs uuid; pid uuid; hoje date := (now() at time zone 'America/Recife')::date; n int;
begin
  select portal_id into pid from loja_campanhas where id = p_campanha;
  select coalesce(f.responsavel_cs, (select id from perfis where papel = 'equipe' and monta and not aprova and conversas_equipe order by id limit 1))
    into cs from fichas f where f.portal_id = pid;
  if cs is null then select id into cs from perfis where papel = 'equipe' and monta and not aprova and conversas_equipe order by id limit 1; end if;
  -- refaz só os automáticos desta campanha que ainda não foram feitos e ainda não chegaram
  delete from equipe_lembretes where criado_por = 'Estratégia da loja' and link = '/campanha?id=' || p_campanha and not coalesce(feito, false) and quando >= hoje;
  insert into equipe_lembretes (portal_id, texto, quando, responsavel, feito, criado_por, link)
    select pid, d.texto, d.quando, cs, false, 'Estratégia da loja', d.link
    from acompanhamento_campanha_datas(p_campanha) d
    where d.quando >= hoje
      and not exists (select 1 from equipe_lembretes l where l.portal_id = pid and l.link = d.link and l.quando = d.quando and l.criado_por = 'Estratégia da loja');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.acompanhamento_campanha(uuid) from public, anon, authenticated;

create or replace function public.acompanhamento_campanha_gatilho() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'liberada' then perform acompanhamento_campanha(new.id); end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists acompanhamento_campanha on public.loja_campanhas;
create trigger acompanhamento_campanha after insert or update of status, inicio, fim, dias on public.loja_campanhas
  for each row execute function public.acompanhamento_campanha_gatilho();

-- As campanhas já liberadas do piloto.
select public.acompanhamento_campanha(c.id) from loja_campanhas c join portais p on p.id = c.portal_id
 where c.status = 'liberada' and p.ativo and coalesce(p.area_campanhas, false);
