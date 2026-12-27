-- Vendas por produto com buracos (27/12/2026): o período conta só os dias que o histórico cobre de verdade. Relatório do mês cobre o mês;
-- mês que falta no meio não vira "dia sem venda". Menos de 7 dias cobertos: não dá para afirmar o que está parado.
set lock_timeout = '8s';
create or replace function public.estoque_resumir(p_extracao uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x estoque_extracoes; j jsonb; tem_vendidos boolean; v_de date; v_ate date; v_dias int; v_com int; v_cob int; v_ultima date; v_ritmo int; v_base text := null; v_casadas numeric; total_valor numeric; so_custo boolean; media numeric; media_meses int; a_l estoque_linha_soma[]; a_v estoque_venda_soma[]; v_motivo text; v_abate boolean; p_pecas numeric; p_custo numeric; p_venda numeric;
begin
  select * into x from estoque_extracoes where id = p_extracao;
  if x.id is null then return null; end if;
  so_custo := x.custo is not null;

  -- As linhas somadas ficam na memória da função (nenhuma tabela é criada nem limpa).
  select array_agg(t::estoque_linha_soma) into a_l from (select l.chave, min(l.produto), min(l.codigo), sum(l.quantidade), sum(case when so_custo then l.custo_total else l.venda_total end), sum(l.custo_total), sum(l.venda_total),
      max(nullif(l.categoria, '')), max(nullif(l.marca, '')), max(nullif(l.fornecedor, '')), max(l.ultima_entrada), sum(l.vendidos)
    from estoque_linhas l where l.extracao_id = p_extracao group by l.chave) t;
  select exists (select 1 from unnest(a_l) _l where vendidos is not null) into tem_vendidos;
  -- O percentual é sempre sobre o mesmo total que a tela mostra (o do relatório).
  v_abate := coalesce(x.negativos_regra, '') = 'abatem';
  total_valor := coalesce(case when so_custo then x.custo else x.venda end, (select sum(valor) from unnest(a_l) _l where q > 0));

  if tem_vendidos then
    v_base := 'coluna do relatório';
  else
    -- Histórico de vendas por produto dos 90 dias antes da foto até hoje. O mesmo relatório enviado duas vezes conta uma.
    with b as (
      select i.dia, estoque_chave(i.codigo, i.produto) c, min(i.produto) p, sum(i.quantidade) q,
        case when i.arquivo ~ '/caixa_' or i.arquivo like 'tela:%' then 'caixa' else coalesce(substring(i.arquivo from '__(\d{13})-'), i.arquivo) end g
      from loja_itens_vendidos i
      where i.portal_id = x.portal_id and i.dia >= x.data - 90 and (x.loja = '' or coalesce(i.loja, '') in ('', x.loja))
      group by i.dia, 2, 5),
    -- Partes do mesmo envio têm o mesmo carimbo ou carimbos seguidos: vale o maior número por dia, nunca a soma dos repetidos.
    d as (select dia, c, min(p) p, coalesce(sum(q) filter (where g = 'caixa'), 0) + coalesce(max(q) filter (where g <> 'caixa'), 0) q from b group by dia, c)
    select array_agg(t::estoque_venda_soma) into a_v from (select c, min(p), sum(q) from d group by c having sum(q) > 0) t;
    -- Dias que o histórico cobre de verdade. Relatório do mês (pasta AAAA-MM) ou de período ("04-12 a 17-12" no nome) vem com um
    -- dia só, o último: cobre desde o começo. Mês que falta no meio não conta como dia sem venda.
    with a as (select distinct i.dia, i.arquivo from loja_itens_vendidos i where i.portal_id = x.portal_id and i.dia >= x.data - 90 and (x.loja = '' or coalesce(i.loja, '') in ('', x.loja))),
    t as (select dia, least(dia, case when arquivo ~ '\d{2}-\d{2}_a_\d{2}-\d{2}' then (select case when d > dia then (d - interval '1 year')::date else d end from (select make_date(extract(year from dia)::int, least(12, greatest(1, substring(arquivo from '\d{2}-(\d{2})_a_')::int)), least(28, greatest(1, substring(arquivo from '(\d{2})-\d{2}_a_')::int))) d) k)
      when arquivo ~ '/\d{4}-\d{2}/[^/]*$' and substring(arquivo from '/(\d{4}-\d{2})/[^/]*$') = to_char(dia, 'YYYY-MM') then date_trunc('month', dia)::date else dia end) comeco from a)
    select min(comeco), max(dia), count(distinct dia), (select count(distinct g::date) from t u, generate_series(u.comeco, u.dia, interval '1 day') g) into v_de, v_ate, v_com, v_cob from t;
    if v_ate is null then select max(i.dia) into v_ultima from loja_itens_vendidos i where i.portal_id = x.portal_id; end if;
    if v_ate is not null then
      select sum(v.q) filter (where l.chave is not null) / nullif(sum(v.q), 0) into v_casadas from unnest(a_v) v left join unnest(a_l) l using (chave);
      -- Se os códigos da venda não são os do estoque, não dá para dizer o que parou.
      if coalesce(v_casadas, 0) >= 0.5 then v_base := 'vendas por produto'; end if;
      -- Menos de uma semana de vendas não diz o que está parado.
      if v_base is not null and v_cob < 7 then
        v_base := null; v_motivo := case when v_cob = 1 then 'o Hub só tem 1 dia de vendas por produto desta loja' else format('o Hub só tem %s dias de vendas por produto desta loja', v_cob) end || ', pouco demais para dizer o que está parado';
      end if;
      v_dias := v_ate - v_de + 1;
      -- O ritmo por dia usa só os dias que o histórico cobre.
      v_ritmo := v_cob;
      if v_ritmo < 7 then v_ritmo := null; end if;
      if v_base is not null then
        select array_agg(row(l.chave, l.produto, l.codigo, l.q, l.valor, l.custo, l.venda, l.categoria, l.marca, l.fornecedor, l.entrada, coalesce(v.q, 0))::estoque_linha_soma) into a_l
          from unnest(a_l) l left join unnest(a_v) v on v.chave = l.chave;
      end if;
    end if;
  end if;

  -- Parado nunca é maior que o estoque: se a conta passar do total do relatório, o cruzamento está quebrado e nenhum número sai.
  if v_base is not null then
    select sum(q), sum(custo), sum(venda) into p_pecas, p_custo, p_venda from unnest(a_l) _l where q > 0 and coalesce(vendidos, 0) <= 0;
    if p_pecas > x.pecas or p_custo > x.custo or p_venda > x.venda then
      v_base := null;
      v_motivo := 'o cruzamento das vendas com o estoque não fecha: a conta deu mais parado do que o próprio estoque' || case when x.negativos > 0 then format(' (o sistema da loja tem %s itens com saldo negativo, que precisam ser acertados)', replace(to_char(x.negativos, 'FM999,999,999'), ',', '.')) else '' end;
    end if;
  end if;

  j := jsonb_build_object(
    'valor_em', case when so_custo then 'preço de custo' else 'preço de venda' end, 'valor_total', round(total_valor, 2),
    'produtos_com_saldo', (select count(*) from unnest(a_l) _l where q > 0), 'produtos_sem_saldo', (select count(*) from unnest(a_l) _l where q = 0),
    'tem', jsonb_build_object('categoria', exists (select 1 from unnest(a_l) _l where categoria is not null), 'marca', exists (select 1 from unnest(a_l) _l where marca is not null), 'fornecedor', exists (select 1 from unnest(a_l) _l where fornecedor is not null), 'entrada', exists (select 1 from unnest(a_l) _l where entrada is not null)),
    'vendas', case when v_base is null then jsonb_build_object('tem', false, 'motivo', case when v_motivo is not null then v_motivo when v_ultima is not null then format('as vendas por produto que o Hub tem param em %s, antes dos 90 dias deste relatório', to_char(v_ultima, 'DD/MM/YYYY')) when v_ate is null then 'não há histórico de vendas por produto no Hub' when not (x.colunas ? 'produto' or x.colunas ? 'codigo') then 'o relatório de estoque não traz o nome nem o código do produto' else 'os códigos do relatório de vendas não batem com os do estoque' end, 'casadas', round(coalesce(v_casadas, 0) * 100))
      else jsonb_build_object('tem', true, 'base', v_base, 'de', v_de, 'ate', case when v_base = 'coluna do relatório' then x.data else v_ate end, 'dias', v_dias, 'dias_com_venda', v_com, 'dias_cobertos', v_cob, 'janela_curta', v_base = 'coluna do relatório' or v_cob < 60, 'sem_inicio', v_base = 'coluna do relatório', 'casadas', case when v_casadas is not null then round(v_casadas * 100) end) end);

  -- Por categoria, marca e fornecedor: só o que o arquivo trouxer. O que não tem nome na coluna aparece como "Sem nome no relatório".
  j := j || (select jsonb_object_agg(tipo, lista) from (
    select tipo, coalesce(jsonb_agg(linha order by (linha->>'valor')::numeric desc nulls last) filter (where ordem <= 40), '[]') lista from (
      select tipo, row_number() over (partition by tipo order by valor desc nulls last) ordem,
        jsonb_build_object('nome', nome, 'produtos', produtos, 'pecas', pecas, 'valor', round(valor, 2), 'custo', round(custo, 2), 'venda', round(venda, 2), 'pct', round(100 * valor / nullif(total_valor, 0), 1),
          'parado_pecas', case when v_base is not null and parado_pecas <= pecas and parado_valor <= valor then parado_pecas end, 'parado_valor', case when v_base is not null and parado_pecas <= pecas and parado_valor <= valor then round(parado_valor, 2) end, 'vendidas', case when v_base is not null then vendidas end,
          'dias_de_estoque', case when v_base = 'vendas por produto' and v_ritmo is not null and vendidas > 0 then round(pecas / (vendidas / v_ritmo)) end) linha
      from (select t.tipo, coalesce(t.nome, 'Sem nome no relatório') nome, count(*) filter (where q > 0) produtos, sum(q) filter (where q > 0 or v_abate) pecas, sum(valor) filter (where q > 0 or v_abate) valor, sum(custo) filter (where q > 0 or v_abate) custo, sum(venda) filter (where q > 0 or v_abate) venda,
          coalesce(sum(q) filter (where q > 0 and coalesce(vendidos, 0) <= 0), 0) parado_pecas, coalesce(sum(valor) filter (where q > 0 and coalesce(vendidos, 0) <= 0), 0) parado_valor, coalesce(sum(vendidos), 0) vendidas
        from unnest(a_l) _l cross join lateral (values ('por_categoria', categoria), ('por_marca', marca), ('por_fornecedor', fornecedor)) t(tipo, nome) group by 1, 2) g
      where pecas > 0) o group by tipo) z);
  if not (j->'tem'->>'categoria')::boolean then j := j || '{"por_categoria": []}'; end if;
  if not (j->'tem'->>'marca')::boolean then j := j || '{"por_marca": []}'; end if;
  if not (j->'tem'->>'fornecedor')::boolean then j := j || '{"por_fornecedor": []}'; end if;

  -- O que chegou nos 30 dias antes da foto, por categoria.
  if (j->'tem'->>'entrada')::boolean then
    j := j || jsonb_build_object('entradas_30', (select coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'pecas', pecas, 'valor', round(valor, 2), 'ate', ate) order by valor desc nulls last), '[]') from (
      select coalesce(categoria, marca, 'Sem nome no relatório') nome, sum(q) pecas, sum(valor) valor, max(entrada) ate from unnest(a_l) _l where q > 0 and entrada > x.data - 30 group by 1) e));
  end if;
  -- Tempo desde a última entrada, quando o arquivo traz a data.
  if (j->'tem'->>'entrada')::boolean then
    j := j || jsonb_build_object('idade', (select jsonb_agg(jsonb_build_object('faixa', faixa, 'pecas', pecas, 'valor', round(valor, 2), 'pct', round(100 * valor / nullif(total_valor, 0), 1)) order by o) from (
      select case when entrada is null then 5 when x.data - entrada <= 90 then 1 when x.data - entrada <= 180 then 2 when x.data - entrada <= 365 then 3 else 4 end o,
        case when entrada is null then 'sem data' when x.data - entrada <= 90 then 'até 90 dias' when x.data - entrada <= 180 then '91 a 180 dias' when x.data - entrada <= 365 then '181 a 365 dias' else 'mais de 1 ano' end faixa,
        sum(q) pecas, sum(valor) valor from unnest(a_l) _l where q > 0 group by 1, 2) f));
  end if;

  -- Parados: com saldo e sem nenhuma venda no histórico que o Hub tem.
  if v_base is not null then
    j := j || jsonb_build_object('parados', (select jsonb_build_object('produtos', count(*), 'pecas', sum(q), 'valor', round(sum(valor), 2), 'custo', round(sum(custo), 2), 'venda', round(sum(venda), 2), 'pct', round(100 * sum(valor) / nullif(total_valor, 0), 1)) from unnest(a_l) _l where q > 0 and coalesce(vendidos, 0) <= 0))
      || jsonb_build_object('parados_lista', (select coalesce(jsonb_agg(jsonb_build_object('produto', produto, 'codigo', codigo, 'pecas', q, 'custo', round(custo, 2), 'venda', round(venda, 2), 'valor', round(valor, 2), 'categoria', categoria, 'marca', marca, 'fornecedor', fornecedor, 'dias', x.data - entrada) order by valor desc nulls last), '[]') from (select * from unnest(a_l) _l where q > 0 and coalesce(vendidos, 0) <= 0 order by valor desc nulls last limit 40) p));
    -- Não pode faltar: vendeu bem e o que resta não cobre o próximo mês nesse ritmo (sem período conhecido: resta menos de 10% do que já vendeu).
    j := j || jsonb_build_object('repor', (select coalesce(jsonb_agg(jsonb_build_object('produto', produto, 'codigo', codigo, 'vendidas', vendidos, 'pecas', q, 'categoria', categoria, 'marca', marca) order by vendidos desc), '[]') from (
      select produto, codigo, vendidos, q, categoria, marca from (select produto, codigo, vendidos, greatest(q, 0) q, categoria, marca from unnest(a_l) _l
          union all select v.produto, null, v.q, 0, null, null from unnest(a_v) v where v_base = 'vendas por produto' and v_casadas >= 0.8 and not exists (select 1 from unnest(a_l) _l where _l.chave = v.chave)) t
      where vendidos >= case when v_base = 'vendas por produto' then 3 else 10 end
        and q <= case when v_base = 'vendas por produto' then vendidos * coalesce(30.0 / v_ritmo, 1) else vendidos * 0.1 end
      order by vendidos desc limit 20) r));
  end if;
  -- Cobertura: estoque a preço de venda ÷ venda média dos últimos 3 meses fechados com caixa quase completo (20 dias ou mais).
  -- Sem preço de venda no relatório não há conta: dividir custo por venda daria um número errado.
  select avg(f), count(*) into media, media_meses from (select sum(c.faturamento) f from loja_caixa c where c.portal_id = x.portal_id and (x.loja = '' or coalesce(c.loja, '') in ('', x.loja))
      and c.dia < date_trunc('month', (now() at time zone 'America/Recife'))::date group by date_trunc('month', c.dia) having count(distinct c.dia) >= 20 order by date_trunc('month', c.dia) desc limit 3) m;
  j := j || jsonb_build_object('cobertura', case when x.venda is null then jsonb_build_object('meses', null, 'motivo', 'o relatório não traz o preço de venda')
    when media is null or media = 0 then jsonb_build_object('meses', null, 'motivo', 'o Hub ainda não tem um mês fechado de caixa desta loja')
    else jsonb_build_object('meses', round(x.venda / media, 1), 'venda_media_mes', round(media, 2), 'meses_de_caixa', media_meses) end);
  -- Onde está o dinheiro, mesmo sem histórico de vendas.
  j := j || jsonb_build_object('maiores', (select coalesce(jsonb_agg(jsonb_build_object('produto', produto, 'codigo', codigo, 'pecas', q, 'valor', round(valor, 2), 'categoria', categoria, 'marca', marca) order by valor desc nulls last), '[]') from (select * from unnest(a_l) _l where q > 0 order by valor desc nulls last limit 15) m));
  update estoque_extracoes set resumo = j, atualizado_em = now() where id = p_extracao;
  return j;
end $$;
