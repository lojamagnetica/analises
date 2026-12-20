-- REGRA GERAL (todas as lojas): o caixa diário completo, com o detalhe de produtos do fechamento, é a fonte.
-- 1) Todo arquivo de caixa que chega entra na fila de leitura e o detalhe de produtos vira dado (produto, quantidade,
--    valor, dia, vendedora, marca) em loja_itens_vendidos. A leitura exata feita na tela do Fechamento (loja_caixa_itens)
--    também entra lá (arquivo "tela:<loja>/<dia>") e vale mais que a leitura do agente para o mesmo dia.
-- 2) relatorios_derivados(): Mais vendidos do mês, Produtos vendidos no período (lista de vendas) e Estoque por marca
--    saem do caixa (cruzando com a lista de estoque). Com o caixa do mês completo com produtos, os três ficam
--    "derivado" e nenhuma tela os cobra; com parte dos dias, "derivado parcial" (visível, nunca pendência silenciosa).

alter table public.loja_itens_vendidos add column if not exists vendedora text, add column if not exists marca text;
alter table public.loja_estoque_posicao add column if not exists marca text;

-- 1a) A leitura da tela do Fechamento vira o mesmo dado (fonte única dos produtos vendidos). A tela apaga o dia e insere
--     de novo (salvarItens): apagar tira o espelho do dia; cada linha inserida entra espelhada e tira a leitura do agente do dia.
create or replace function public.caixa_itens_espelho() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from loja_itens_vendidos where portal_id = old.portal_id and dia = old.dia and arquivo = 'tela:' || old.loja || '/' || old.dia;
    return null;
  end if;
  delete from loja_itens_vendidos where portal_id = new.portal_id and dia = new.dia and arquivo like '%/' || new.dia || '/caixa_%'
    and coalesce(loja, '') = new.loja;
  insert into loja_itens_vendidos (portal_id, loja, dia, produto, codigo, quantidade, valor, vendedora, arquivo)
  values (new.portal_id, nullif(new.loja, ''), new.dia, new.produto, new.codigo, new.qtd, new.total, new.vendedora, 'tela:' || new.loja || '/' || new.dia);
  return null;
end $$;

create or replace trigger loja_caixa_itens_espelho after insert or delete on public.loja_caixa_itens
  for each row execute function public.caixa_itens_espelho();

-- O que a tela já leu (18 e 19/12) entra agora.
insert into public.loja_itens_vendidos (portal_id, loja, dia, produto, codigo, quantidade, valor, vendedora, arquivo)
select i.portal_id, nullif(i.loja, ''), i.dia, i.produto, i.codigo, i.qtd, i.total, i.vendedora, 'tela:' || i.loja || '/' || i.dia
from public.loja_caixa_itens i
where not exists (select 1 from public.loja_itens_vendidos v where v.arquivo = 'tela:' || i.loja || '/' || i.dia and v.portal_id = i.portal_id);

-- 1b) Todo arquivo de caixa que chega entra na fila de leitura (a fila lê no ritmo certo, sem derrubar o leitor).
create or replace function public.relatorio_recebido() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.bucket_id = 'relatorios' and new.name !~* '\.txt$' and (
       new.name ~ '^[0-9a-f-]{36}/gestao/[^/]+/[^/]+/(estoque_linha|crediario_semana|estoque_marca|contas_receber|mais_vendidos|lista_vendas|vendas_cliente)__'
    or new.name ~ '^[0-9a-f-]{36}/\d{13}-(estoque|receber|clientes)__') then
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/relatorio-ler',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
      body := jsonb_build_object('caminho', new.name), timeout_milliseconds := 30000);
  elsif new.bucket_id = 'relatorios' and new.name !~* '\.txt$' and new.name ~ '^[0-9a-f-]{36}/gestao/[^/]+/\d{4}-\d{2}-\d{2}/caixa_\d+__' then
    insert into loja_relatorios_lidos (arquivo, portal_id, legivel, motivo, lido_em)
    values (new.name, split_part(new.name, '/', 1)::uuid, true, 'fila: aguardando leitura dos produtos do caixa', now())
    on conflict (arquivo) do nothing;
  end if;
  return new;
exception when others then
  raise warning 'relatorio_recebido: %', sqlerrm;
  return new;
end $$;

-- 2) Os três relatórios derivados do caixa, por mês (e loja, quando escolhida).
create or replace function public.relatorios_derivados(p_portal uuid, p_mes text, p_loja text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare total int; com int; c boolean; p boolean; foto uuid; foto_data date; marcas int; posicoes int; e jsonb; t_prod text; t_est text;
begin
  if not pode_ver(p_portal) then return null; end if;
  select count(*), count(*) filter (where exists (
           select 1 from loja_itens_vendidos i where i.portal_id = p_portal and i.dia = d.dia
             and coalesce(i.loja, '') in (d.loja, '') and (i.arquivo like '%/caixa_%' or i.arquivo like 'tela:%')))
    into total, com
  from (select distinct coalesce(k.loja, '') loja, k.dia from loja_caixa k
        where k.portal_id = p_portal and to_char(k.dia, 'YYYY-MM') = p_mes and coalesce(k.faturamento, 0) > 0
          and (coalesce(p_loja, '') = '' or k.loja = p_loja)) d;
  c := total > 0 and com = total;
  p := com > 0;
  select f.id, f.data into foto, foto_data from loja_estoque_foto f
   where f.portal_id = p_portal and f.completa and (coalesce(p_loja, '') = '' or coalesce(f.loja, '') in (p_loja, ''))
   order by f.data desc limit 1;
  if foto is not null then
    select count(*), count(*) filter (where coalesce(marca, '') <> '') into posicoes, marcas from loja_estoque_posicao where foto_id = foto;
  end if;
  t_prod := case when c then 'Pronto pelo caixa: ' || com || ' ' || case when com = 1 then 'dia' else 'dias' end || ' com os produtos vendidos.'
                 when p then 'Parcial: ' || com || ' de ' || total || ' dias do caixa com os produtos. Falta o detalhe de produtos em ' || (total - com) || ' ' || case when total - com = 1 then 'dia' else 'dias' end || ' do Fechamento de caixa.' end;
  t_est := case when not p then null
                when foto is null then 'Parcial: os produtos vendidos já vêm do caixa; falta a lista de estoque para cruzar por marca.'
                when coalesce(marcas, 0) = 0 then 'Parcial: cruzado com a lista de estoque de ' || to_char(foto_data, 'DD/MM') || ' por produto; a lista não traz a marca.'
                when not c then 'Parcial: cruzado com a lista de estoque de ' || to_char(foto_data, 'DD/MM') || ', com ' || com || ' de ' || total || ' dias do caixa com produtos.'
                else 'Pronto: caixa do mês cruzado com a lista de estoque de ' || to_char(foto_data, 'DD/MM') || '.' end;
  e := jsonb_build_object(
    'mais_vendidos', case when p then jsonb_build_object('estado', case when c then 'derivado' else 'derivado_parcial' end, 'texto', t_prod) end,
    'lista_vendas', case when p then jsonb_build_object('estado', case when c then 'derivado' else 'derivado_parcial' end, 'texto', t_prod) end,
    'estoque_marca', case when p then jsonb_build_object('estado', case when c and coalesce(marcas, 0) > 0 then 'derivado' else 'derivado_parcial' end, 'texto', t_est) end);
  return jsonb_build_object('mes', p_mes, 'dias_caixa', total, 'dias_com_produtos', com, 'completo', c, 'foto_estoque', foto_data, 'itens', jsonb_strip_nulls(e));
end $$;
grant execute on function public.relatorios_derivados(uuid, text, text) to authenticated;

-- 3) Os arquivos de caixa desde novembro entram na fila para os produtos virarem dado: os nunca lidos e os lidos
--    sem os produtos (o leitor antigo não tirava os produtos de lista de vendas). Ilegíveis ficam como estão.
insert into public.loja_relatorios_lidos (arquivo, portal_id, legivel, motivo, lido_em)
select o.name, split_part(o.name, '/', 1)::uuid, true, 'fila: aguardando leitura dos produtos do caixa', now()
from storage.objects o
where o.bucket_id = 'relatorios' and o.name ~ '^[0-9a-f-]{36}/gestao/[^/]+/2026-1[12]-\d{2}/caixa_\d+__' and o.name !~* '\.txt$'
on conflict (arquivo) do update set motivo = excluded.motivo, lido_em = now()
  where loja_relatorios_lidos.legivel and not exists (select 1 from public.loja_itens_vendidos i where i.arquivo = loja_relatorios_lidos.arquivo)
    and coalesce(loja_relatorios_lidos.motivo, '') !~ '^(fila|corte):';
