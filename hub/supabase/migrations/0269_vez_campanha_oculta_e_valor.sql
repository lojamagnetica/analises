-- App das vendedoras: a mensagem da lista de transmissão só traz post de campanha
-- quando a campanha está à vista da loja (preparo_desde até fim).
-- Clientes para chamar: valor no padrão brasileiro (R$ 14.303, não R$ 14,303).
CREATE OR REPLACE FUNCTION public.vez_extras(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q record; hoje date := (now() at time zone 'America/Recife')::date; ws date; mi date; tot int; fe int; saldo int; acum int; mes jsonb;
  prazo date; pend int; feitas int; cota jsonb; transm jsonb;
begin
  select * into q from public.vez_quem(p_token); if not found then return null; end if;
  ws := hoje - ((extract(isodow from hoje)::int) - 1);
  mi := date_trunc('month', hoje)::date;
  select count(*), count(*) filter (where resultado is not null) into tot, fe from loja_vez_atend where pessoa_id = q.id and dia between ws and ws + 6;
  select coalesce(sum(pontos), 0), coalesce(sum(pontos) filter (where pontos > 0), 0) into saldo, acum from loja_pontos where pessoa_id = q.id;
  with r as (
    select e.id, split_part(e.nome, ' ', 1) nome, coalesce(sum(p.estrelas) filter (where p.dia >= mi), 0)::int est
    from loja_equipe e left join loja_pontos p on p.pessoa_id = e.id
    where e.portal_id = q.portal_id and coalesce(e.ativo, true) and coalesce(e.loja, '') <> '' group by e.id, e.nome)
  select jsonb_build_object('estrelas', coalesce((select est from r where id = q.id), 0),
      'posicao', (select count(*) + 1 from r where est > coalesce((select est from r where id = q.id), 0)),
      'lider', (select nome from r order by est desc, nome limit 1), 'lider_estrelas', coalesce((select max(est) from r), 0),
      'mes', to_char(hoje, 'MM/YYYY')) into mes;
  select min(ate) into prazo from loja_chamar where pessoa_id = q.id and tipo <> 'pos_venda' and ate >= hoje
    and (chamado_em is null or (chamado_em at time zone 'America/Recife')::date = hoje);
  if prazo is not null then
    select count(*) filter (where chamado_em is null), count(*) filter (where chamado_em is not null) into pend, feitas
      from loja_chamar where pessoa_id = q.id and tipo <> 'pos_venda' and ate = prazo
        and (chamado_em is null or (chamado_em at time zone 'America/Recife')::date = hoje);
    cota := jsonb_build_object('ate', prazo, 'faltam', pend, 'feitas_hoje', feitas,
      'hoje', ceil((pend + feitas)::numeric / greatest(1, prazo - hoje))::int);
  end if;
  -- Post de campanha só entra se a campanha está à vista da loja (preparo_desde até fim).
  select jsonb_agg(jsonb_build_object('tema', p.tema, 'hora', p.hora,
      'mensagem', replace(btrim(regexp_replace(p.roteiro, '^.*MENSAGEM DA LISTA DE TRANSMISSÃO:\s*', '', 's')), '[seu nome]', split_part(q.nome, ' ', 1)))
      order by p.hora)
    into transm from loja_posts p
    where p.portal_id = q.portal_id and p.data = hoje and coalesce(p.origem, '') <> 'arquivado'
      and (p.loja is null or coalesce(q.loja, '') = '' or p.loja = q.loja) and p.roteiro ilike '%MENSAGEM DA LISTA DE TRANSMISSÃO:%'
      and (coalesce(p.origem, '') <> 'campanha' or exists (select 1 from loja_campanhas k where k.portal_id = p.portal_id
        and hoje between k.preparo_desde and k.fim and (p.loja is null or k.loja is null or k.loja = p.loja)));
  return jsonb_build_object(
    'pontos', jsonb_build_object('saldo', saldo, 'acumulado', acum, 'vouchers', saldo / 500,
      'estrelas', (select coalesce(sum(estrelas), 0) from loja_pontos where pessoa_id = q.id),
      'estrela_hoje', exists (select 1 from loja_pontos where pessoa_id = q.id and tipo = 'estrela' and ref = hoje::text),
      'semana', jsonb_build_object('atend', tot, 'feitos', fe, 'bonus', exists (select 1 from loja_pontos where pessoa_id = q.id and tipo = 'semana' and ref = ws::text)),
      'destaque', mes,
      'hist', coalesce((select jsonb_agg(jsonb_build_object('dia', h.dia, 'tipo', h.tipo, 'pontos', h.pontos, 'estrelas', h.estrelas, 'texto', h.texto) order by h.created_at desc)
        from (select * from loja_pontos where pessoa_id = q.id and (pontos <> 0 or estrelas <> 0) order by created_at desc limit 8) h), '[]'::jsonb)),
    'chamar', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'whatsapp', c.whatsapp, 'resumo', c.resumo, 'comprou', c.comprou, 'mensagem', c.mensagem, 'feito', c.chamado_em is not null, 'tipo', c.tipo, 'dia', c.dia) order by (c.tipo <> 'pos_venda'), (c.chamado_em is not null), c.ordem)
      from loja_chamar c where c.pessoa_id = q.id
        and ((c.tipo = 'pos_venda' and c.dia between hoje - 4 and hoje and (c.chamado_em is null or (c.chamado_em at time zone 'America/Recife')::date = hoje))
          or (c.tipo <> 'pos_venda' and (c.chamado_em is null or (c.chamado_em at time zone 'America/Recife')::date = hoje)))), '[]'::jsonb),
    'cota', cota,
    'transmissao', coalesce(transm, '[]'::jsonb),
    'colegas', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', split_part(e.nome, ' ', 1)) order by e.nome)
      from loja_equipe e where e.portal_id = q.portal_id and coalesce(e.ativo, true) and coalesce(e.loja, '') <> '' and coalesce(q.loja, '') <> '' and e.loja <> q.loja), '[]'::jsonb));
end $function$;

do $$ declare s text; begin
  s := pg_get_functiondef('public.chamar_resgate_do_dia'::regproc);
  s := replace(s, $x$to_char(round(cand.total), 'FM999G999')$x$, $x$replace(to_char(round(cand.total), 'FM999G999'), ',', '.')$x$);
  execute s;
end $$;

update loja_chamar set resumo = regexp_replace(resumo, 'R\$ ([0-9]{1,3}),([0-9]{3}) no total', 'R$ \1.\2 no total')
 where resumo ~ 'R\$ [0-9]{1,3},[0-9]{3} no total';
