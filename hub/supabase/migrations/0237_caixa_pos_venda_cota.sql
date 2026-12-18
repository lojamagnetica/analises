-- O link pessoal de cada vendedora se atualiza sozinho com o caixa:
-- 1) "Quem comprou hoje" no Fechamento de caixa (vendedoras[].clientes) vira o pós-venda dela no dia seguinte
--    e entra/atualiza Minhas clientes;
-- 2) a lista de clientes para chamar com prazo (loja_chamar.ate) mostra a cota de hoje;
-- 3) a mensagem da lista de transmissão do post de hoje (campanha) aparece no link, com o nome dela.

alter table public.loja_chamar add column if not exists ate date;
comment on column public.loja_chamar.ate is 'Prazo para chamar (ex.: ativação até 16/12). O link pessoal divide o que falta pelos dias até o prazo.';

create or replace function public.caixa_pos_venda() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v jsonb; cl jsonb; nome_cli text; zap text; vend text; loja_nome text; envio date; cid uuid;
begin
  if new.vendedoras is null or jsonb_typeof(new.vendedoras) <> 'array' then return new; end if;
  loja_nome := coalesce(nullif(new.loja, ''), (select loja from portais where id = new.portal_id));
  envio := new.dia + 1;
  for v in select * from jsonb_array_elements(new.vendedoras) loop
    if coalesce(v->>'pessoa_id', '') = '' or jsonb_typeof(v->'clientes') is distinct from 'array' then continue; end if;
    vend := split_part(coalesce((select nome from loja_equipe where id = (v->>'pessoa_id')::uuid), v->>'nome', ''), ' ', 1);
    for cl in select * from jsonb_array_elements(v->'clientes') loop
      nome_cli := btrim(coalesce(cl->>'nome', ''));
      zap := regexp_replace(coalesce(cl->>'whatsapp', ''), '\D', '', 'g');
      if length(nome_cli) < 2 then continue; end if;
      -- Pós-venda de amanhã (carimbo de conexão: sem oferecer nada). Salvar o caixa de novo não duplica.
      if not exists (select 1 from loja_chamar c where c.pessoa_id = (v->>'pessoa_id')::uuid and c.tipo = 'pos_venda'
                     and c.dia = envio and lower(c.nome) = lower(nome_cli)) then
        insert into loja_chamar (portal_id, pessoa_id, nome, whatsapp, resumo, mensagem, tipo, dia, ordem)
        values (new.portal_id, (v->>'pessoa_id')::uuid, nome_cli, zap, 'Comprou em ' || to_char(new.dia, 'DD/MM'),
          'Oi, ' || split_part(nome_cli, ' ', 1) || '! Aqui é a ' || vend || ', da ' || loja_nome
            || '. Foi um prazer te receber ontem. Salva o meu número que eu te aviso das novidades e te ajudo no que precisar ✨',
          'pos_venda', envio, 0);
      end if;
      -- Minhas clientes: atualiza a ficha (pelo WhatsApp ou pelo nome) ou cria a cliente nova.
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

drop trigger if exists caixa_pos_venda on public.loja_caixa;
create trigger caixa_pos_venda after insert or update of vendedoras on public.loja_caixa
  for each row execute function public.caixa_pos_venda();

-- vez_extras: o mesmo de antes + 'cota' (clientes para chamar com prazo) + 'transmissao' (mensagem do post de hoje).
create or replace function public.vez_extras(p_token uuid)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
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
  -- Cota de hoje: o que falta (mais o que ela já chamou hoje) dividido pelos dias até o prazo.
  select min(ate) into prazo from loja_chamar where pessoa_id = q.id and tipo <> 'pos_venda' and ate >= hoje
    and (chamado_em is null or (chamado_em at time zone 'America/Recife')::date = hoje);
  if prazo is not null then
    select count(*) filter (where chamado_em is null), count(*) filter (where chamado_em is not null) into pend, feitas
      from loja_chamar where pessoa_id = q.id and tipo <> 'pos_venda' and ate = prazo
        and (chamado_em is null or (chamado_em at time zone 'America/Recife')::date = hoje);
    cota := jsonb_build_object('ate', prazo, 'faltam', pend, 'feitas_hoje', feitas,
      'hoje', ceil((pend + feitas)::numeric / greatest(1, prazo - hoje))::int);
  end if;
  -- Mensagem da lista de transmissão do post de hoje (da loja dela ou collab), com o nome dela no lugar de [seu nome].
  select jsonb_agg(jsonb_build_object('tema', p.tema, 'hora', p.hora,
      'mensagem', replace(btrim(regexp_replace(p.roteiro, '^.*MENSAGEM DA LISTA DE TRANSMISSÃO:\s*', '', 's')), '[seu nome]', split_part(q.nome, ' ', 1)))
      order by p.hora)
    into transm from loja_posts p
    where p.portal_id = q.portal_id and p.data = hoje and coalesce(p.origem, '') <> 'arquivado'
      and (p.loja is null or coalesce(q.loja, '') = '' or p.loja = q.loja) and p.roteiro ilike '%MENSAGEM DA LISTA DE TRANSMISSÃO:%';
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
        and ((c.tipo = 'pos_venda' and c.dia >= hoje - 1 and (c.chamado_em is null or (c.chamado_em at time zone 'America/Recife')::date = hoje))
          or (c.tipo <> 'pos_venda' and (c.chamado_em is null or (c.chamado_em at time zone 'America/Recife')::date = hoje)))), '[]'::jsonb),
    'cota', cota,
    'transmissao', coalesce(transm, '[]'::jsonb),
    'colegas', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', split_part(e.nome, ' ', 1)) order by e.nome)
      from loja_equipe e where e.portal_id = q.portal_id and coalesce(e.ativo, true) and coalesce(e.loja, '') <> '' and coalesce(q.loja, '') <> '' and e.loja <> q.loja), '[]'::jsonb));
end $function$;
