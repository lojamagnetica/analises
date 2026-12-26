-- Regra única de leitura de estoque (decisão da Camilla, 26/12/2026). O arquivo é lido inteiro por código (estoque-extrair),
-- a completude é provada e a extração gravada aqui é a única fonte dos números de estoque. Só a equipe vê até a ativação:
-- a loja continua com as telas de hoje (as funções devolvem null para ela).
-- Vale nos portais da chave hub_config 'estoque_regra_unica'. Loja sem extração completa fica "sem base".
set lock_timeout = '8s';

create table if not exists public.estoque_extracoes (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id) on delete cascade,
  loja text not null default '',
  cnpj text,
  arquivo text not null,
  nome text not null default '',
  hash text,
  tipo text not null,
  data date not null,
  data_origem text not null default 'envio',
  colunas jsonb not null default '{}',
  unidade_leitura text not null,
  unidades_total int not null default 0,
  unidades_lidas int not null default 0,
  nao_explicadas jsonb not null default '[]',
  produtos int not null default 0,
  pecas numeric, custo numeric, venda numeric,
  soma_custo numeric, soma_venda numeric,
  total_arquivo jsonb,
  negativos int not null default 0, negativos_regra text,
  unidades jsonb,
  status text not null check (status in ('lendo','completa','parcial','segurada','nao_lida','repetida')),
  motivo text,
  vigente boolean not null default false,
  estado jsonb,
  resumo jsonb,
  analise jsonb, analise_em timestamptz, analise_status text, analise_motivo text,
  rodada text,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create unique index if not exists estoque_extracoes_arquivo on public.estoque_extracoes (arquivo);
create index if not exists estoque_extracoes_portal on public.estoque_extracoes (portal_id, vigente, data desc);

create table if not exists public.estoque_linhas (
  extracao_id uuid not null references public.estoque_extracoes(id) on delete cascade,
  n int not null, chave text not null,
  produto text not null, codigo text, quantidade numeric not null,
  custo numeric, venda numeric, custo_total numeric, venda_total numeric,
  categoria text, marca text, fornecedor text, ultima_entrada date, vendidos numeric, unidade text,
  primary key (extracao_id, n)
);
create index if not exists estoque_linhas_chave on public.estoque_linhas (extracao_id, chave);

alter table public.estoque_extracoes enable row level security;
alter table public.estoque_linhas enable row level security;
drop policy if exists estoque_extracoes_equipe on public.estoque_extracoes;
create policy estoque_extracoes_equipe on public.estoque_extracoes for select to authenticated using (public.is_equipe());
drop policy if exists estoque_linhas_equipe on public.estoque_linhas;
create policy estoque_linhas_equipe on public.estoque_linhas for select to authenticated using (public.is_equipe());
revoke insert, update, delete, truncate on public.estoque_extracoes, public.estoque_linhas from anon, authenticated;
revoke all on public.estoque_extracoes, public.estoque_linhas from anon;

-- Chave que liga a venda ao produto do estoque: o código (sem zeros à esquerda) ou o nome sem acento.
create or replace function public.estoque_chave(p_codigo text, p_produto text) returns text
language sql immutable set search_path = public as $$
  select coalesce(nullif(ltrim(lower(regexp_replace(coalesce(p_codigo, ''), '\s', '', 'g')), '0'), ''),
    'n:' || trim(regexp_replace(translate(lower(coalesce(p_produto, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '\s+', ' ', 'g')));
$$;

create or replace function public.estoque_regra_vale(p_portal uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce((valor->>'todas')::boolean, false) or valor->'portais' ? p_portal::text from hub_config where chave = 'estoque_regra_unica'), false);
$$;

-- O resumo validado da extração: a única conta de estoque do Hub (telas e IA leem daqui).
do $$ begin
  if to_regtype('public.estoque_linha_soma') is null then
    create type public.estoque_linha_soma as (chave text, produto text, codigo text, q numeric, valor numeric, custo numeric, venda numeric, categoria text, marca text, fornecedor text, entrada date, vendidos numeric);
  end if;
  if to_regtype('public.estoque_venda_soma') is null then
    create type public.estoque_venda_soma as (chave text, produto text, q numeric);
  end if;
end $$;
create or replace function public.estoque_resumir(p_extracao uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x estoque_extracoes; j jsonb; tem_vendidos boolean; v_de date; v_ate date; v_dias int; v_com int; v_ritmo int; v_base text := null; v_casadas numeric; total_valor numeric; so_custo boolean; media numeric; media_meses int; a_l estoque_linha_soma[]; a_v estoque_venda_soma[];
begin
  select * into x from estoque_extracoes where id = p_extracao;
  if x.id is null then return null; end if;
  so_custo := x.custo is not null;

  -- As linhas somadas ficam na memória da função (nenhuma tabela é criada nem limpa).
  select array_agg(t::estoque_linha_soma) into a_l from (select l.chave, min(l.produto), min(l.codigo), sum(l.quantidade), sum(case when so_custo then l.custo_total else l.venda_total end), sum(l.custo_total), sum(l.venda_total),
      max(nullif(l.categoria, '')), max(nullif(l.marca, '')), max(nullif(l.fornecedor, '')), max(l.ultima_entrada), sum(l.vendidos)
    from estoque_linhas l where l.extracao_id = p_extracao group by l.chave) t;
  select exists (select 1 from unnest(a_l) _l where vendidos is not null) into tem_vendidos;
  select sum(valor) into total_valor from unnest(a_l) _l where q > 0;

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
    -- Relatório de período ("04-12 a 17-12" no nome) vem com um dia só: o começo sai do nome.
    select min(coalesce(case when i.arquivo ~ '\d{2}-\d{2}_a_\d{2}-\d{2}' then (select case when d > i.dia then (d - interval '1 year')::date else d end from (select make_date(extract(year from i.dia)::int, least(12, greatest(1, substring(i.arquivo from '\d{2}-(\d{2})_a_')::int)), least(28, greatest(1, substring(i.arquivo from '(\d{2})-\d{2}_a_')::int))) d) k) end, i.dia)),
      max(i.dia), count(distinct i.dia) into v_de, v_ate, v_com from loja_itens_vendidos i where i.portal_id = x.portal_id and i.dia >= x.data - 90 and (x.loja = '' or coalesce(i.loja, '') in ('', x.loja));
    if v_ate is not null then
      select sum(v.q) filter (where l.chave is not null) / nullif(sum(v.q), 0) into v_casadas from unnest(a_v) v left join unnest(a_l) l using (chave);
      -- Se os códigos da venda não são os do estoque, não dá para dizer o que parou.
      if coalesce(v_casadas, 0) >= 0.3 then v_base := 'vendas por produto'; end if;
      v_dias := v_ate - v_de + 1;
      -- O ritmo por dia usa só os dias que têm venda registrada (relatório de período: o período inteiro).
      v_ritmo := case when v_com <= 2 then v_dias else v_com end;
      if v_ritmo < 7 then v_ritmo := null; end if;
      if v_base is not null then
        select array_agg(row(l.chave, l.produto, l.codigo, l.q, l.valor, l.custo, l.venda, l.categoria, l.marca, l.fornecedor, l.entrada, coalesce(v.q, 0))::estoque_linha_soma) into a_l
          from unnest(a_l) l left join unnest(a_v) v on v.chave = l.chave;
      end if;
    end if;
  end if;

  j := jsonb_build_object(
    'valor_em', case when so_custo then 'preço de custo' else 'preço de venda' end, 'valor_total', round(total_valor, 2),
    'produtos_com_saldo', (select count(*) from unnest(a_l) _l where q > 0), 'produtos_sem_saldo', (select count(*) from unnest(a_l) _l where q = 0),
    'tem', jsonb_build_object('categoria', exists (select 1 from unnest(a_l) _l where categoria is not null), 'marca', exists (select 1 from unnest(a_l) _l where marca is not null), 'fornecedor', exists (select 1 from unnest(a_l) _l where fornecedor is not null), 'entrada', exists (select 1 from unnest(a_l) _l where entrada is not null)),
    'vendas', case when v_base is null then jsonb_build_object('tem', false, 'motivo', case when v_ate is null then 'não há histórico de vendas por produto no Hub' else 'os códigos do relatório de vendas não batem com os do estoque' end, 'casadas', round(coalesce(v_casadas, 0) * 100))
      else jsonb_build_object('tem', true, 'base', v_base, 'de', v_de, 'ate', v_ate, 'dias', v_dias, 'dias_com_venda', v_com, 'janela_curta', v_base = 'vendas por produto' and v_dias < 60, 'casadas', case when v_casadas is not null then round(v_casadas * 100) end) end);

  -- Por categoria, marca e fornecedor: só o que o arquivo trouxer. O que não tem nome na coluna aparece como "Sem nome no relatório".
  j := j || (select jsonb_object_agg(tipo, lista) from (
    select tipo, coalesce(jsonb_agg(linha order by (linha->>'valor')::numeric desc nulls last) filter (where ordem <= 40), '[]') lista from (
      select tipo, row_number() over (partition by tipo order by valor desc nulls last) ordem,
        jsonb_build_object('nome', nome, 'produtos', produtos, 'pecas', pecas, 'valor', round(valor, 2), 'custo', round(custo, 2), 'venda', round(venda, 2), 'pct', round(100 * valor / nullif(total_valor, 0), 1),
          'parado_pecas', case when v_base is not null then parado_pecas end, 'parado_valor', case when v_base is not null then round(parado_valor, 2) end, 'vendidas', case when v_base is not null then vendidas end,
          'dias_de_estoque', case when v_base = 'vendas por produto' and v_ritmo is not null and vendidas > 0 then round(pecas / (vendidas / v_ritmo)) end) linha
      from (select t.tipo, coalesce(t.nome, 'Sem nome no relatório') nome, count(*) filter (where q > 0) produtos, sum(q) filter (where q > 0) pecas, sum(valor) filter (where q > 0) valor, sum(custo) filter (where q > 0) custo, sum(venda) filter (where q > 0) venda,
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
revoke all on function public.estoque_resumir(uuid) from public, anon, authenticated;
grant execute on function public.estoque_resumir(uuid) to service_role;

-- Fecha a leitura: grava a prova e decide se a extração vira a posição vigente da loja.
create or replace function public.estoque_fechar(p_extracao uuid, p_prova jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare x estoque_extracoes; a estoque_extracoes; st text; mot text; un jsonb; conta boolean;
begin
  select * into x from estoque_extracoes where id = p_extracao for update;
  if x.id is null then return null; end if;
  perform pg_advisory_xact_lock(hashtext(x.portal_id::text || x.loja));
  -- Unidades misturadas (metro, quilo, peça): cada uma separada, sem um total único de peças.
  select jsonb_agg(jsonb_build_object('unidade', u, 'quantidade', round(q, 3), 'produtos', n, 'custo', round(c, 2), 'venda', round(v, 2)) order by c desc nulls last), bool_and(u ~ '^(UN|UND|UNID|UNIDADE|PC|PÇ|PCS|PECA|PEÇA|PAR|PR)?$')
    into un, conta from (select upper(trim(coalesce(unidade, ''))) u, sum(quantidade) q, count(*) n, sum(custo_total) c, sum(venda_total) v from estoque_linhas where extracao_id = p_extracao group by 1) t;
  st := case when (p_prova->>'completa')::boolean then 'completa' else 'parcial' end;
  mot := (select string_agg(m, '; ') from jsonb_array_elements_text(p_prova->'motivos') m);
  if st = 'completa' then
    select * into a from estoque_extracoes e where e.portal_id = x.portal_id and e.loja = x.loja and e.vigente and e.id <> x.id and (e.cnpj is null or x.cnpj is null or e.cnpj = x.cnpj) order by e.data desc limit 1;
    if a.id is not null and x.data < a.data then st := 'segurada'; mot := 'relatório mais antigo que o vigente: guardado no histórico';
    elsif a.id is not null and a.custo is not null and p_prova->>'custo' is null and p_prova->>'venda' is null then st := 'segurada'; mot := 'trouxe só peças, sem valores: vale o relatório anterior, com valores';
    elsif a.id is not null and x.produtos < a.produtos * 0.5 then st := 'segurada'; mot := format('trouxe %s produtos e o vigente tem %s: a equipe confere antes de trocar', x.produtos, a.produtos);
    end if;
  end if;
  update estoque_extracoes set status = st, motivo = mot, estado = null,
    pecas = case when conta then (p_prova->>'pecas')::numeric end, custo = (p_prova->>'custo')::numeric, venda = (p_prova->>'venda')::numeric,
    soma_custo = (p_prova->>'soma_custo')::numeric, soma_venda = (p_prova->>'soma_venda')::numeric, negativos_regra = p_prova->>'negativos',
    unidades = case when conta then null else un end, vigente = false, atualizado_em = now() where id = p_extracao;
  if st = 'completa' then
    perform estoque_resumir(p_extracao);
    update estoque_extracoes e set vigente = false where e.portal_id = x.portal_id and e.loja = x.loja and e.vigente and e.id <> x.id and (e.cnpj is null or x.cnpj is null or e.cnpj = x.cnpj);
    update estoque_extracoes set vigente = true where id = p_extracao;
  end if;
  return st;
end $$;
revoke all on function public.estoque_fechar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.estoque_fechar(uuid, jsonb) to service_role;

-- A fonte única das telas. Loja (e quem não é da equipe) recebe null e segue com a tela de hoje.
create or replace function public.estoque_unico(p_portal uuid, p_loja text default '') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or coalesce(is_equipe(), false)) or not estoque_regra_vale(p_portal) then return null; end if;
  select jsonb_build_object('vigentes', coalesce(jsonb_agg(to_jsonb(e) - 'estado' - 'hash' order by e.loja, e.custo desc nulls last) filter (where e.vigente), '[]'),
    'outras', coalesce(jsonb_agg(jsonb_build_object('nome', e.nome, 'loja', e.loja, 'data', e.data, 'status', e.status, 'motivo', e.motivo, 'unidade_leitura', e.unidade_leitura, 'unidades_total', e.unidades_total, 'unidades_lidas', e.unidades_lidas) order by e.data desc) filter (where not e.vigente and e.status in ('lendo','parcial','segurada','nao_lida')), '[]'))
    into r from estoque_extracoes e where e.portal_id = p_portal and (coalesce(p_loja, '') = '' or e.loja in ('', p_loja));
  return r;
end $$;
revoke all on function public.estoque_unico(uuid, text) from public, anon;
grant execute on function public.estoque_unico(uuid, text) to authenticated, service_role;

-- Gasto da rodada até aqui (o teto é conferido antes de cada chamada de IA).
create or replace function public.estoque_gasto_rodada(p_rodada text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(custo_usd), 0) from analise_custos where analise in ('estoque_diagnostico', 'estoque_colunas') and detalhe->>'rodada' = p_rodada;
$$;
revoke all on function public.estoque_gasto_rodada(text) from public, anon, authenticated;
grant execute on function public.estoque_gasto_rodada(text) to service_role;

-- Começa só nas 6 lojas de controle (a lista "portais" é preenchida direto no banco). A verificação semanal nasce desligada:
-- liga depois da conferência da Camilla.
insert into public.hub_config (chave, valor) values ('estoque_regra_unica', '{"todas": false, "semanal": false, "teto_grande": 6, "teto_semanal": 3, "portais": []}')
on conflict (chave) do nothing;
notify pgrst, 'reload schema';
