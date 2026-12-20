-- Relatórios derivados do caixa (regra geral): além de Mais vendidos, Produtos vendidos no período e Estoque por marca,
-- as Vendas por cliente saem do caixa quando ele traz a cliente de cada venda. Caixa do mês ainda na fila de leitura
-- já conta como "derivado parcial · lendo" (nunca vira pendência enquanto o Hub lê o que a loja já mandou).
create or replace function public.relatorios_derivados(p_portal uuid, p_mes text, p_loja text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare total int; com int; c boolean; p boolean; foto uuid; foto_data date; marcas int; posicoes int; e jsonb; t_prod text; t_est text;
  fila int; cli int; t_cli text;
begin
  if not pode_ver(p_portal) then return null; end if;
  select count(*), count(*) filter (where exists (
           select 1 from loja_itens_vendidos i where i.portal_id = p_portal and i.dia = d.dia
             and coalesce(i.loja, '') in (d.loja, '') and (i.arquivo like '%/caixa_%' or i.arquivo like 'tela:%')))
    into total, com
  from (select distinct coalesce(k.loja, '') loja, k.dia from loja_caixa k
        where k.portal_id = p_portal and to_char(k.dia, 'YYYY-MM') = p_mes and coalesce(k.faturamento, 0) > 0
          and (coalesce(p_loja, '') = '' or k.loja = p_loja)) d;
  -- Arquivos de caixa do mês ainda na fila de leitura.
  select count(*) into fila from loja_relatorios_lidos r
   where r.portal_id = p_portal and r.motivo like 'fila:%' and r.arquivo like p_portal::text || '/gestao/%/' || p_mes || '-%/caixa_%';
  -- Dias do mês com a cliente da venda vinda do caixa (Carteira viva).
  select count(distinct cc.dia) into cli from loja_clientes_compras cc
   where cc.portal_id = p_portal and to_char(cc.dia, 'YYYY-MM') = p_mes and cc.arquivo like '%/caixa_%';
  c := total > 0 and com = total;
  p := com > 0 or fila > 0;
  select f.id, f.data into foto, foto_data from loja_estoque_foto f
   where f.portal_id = p_portal and f.completa and (coalesce(p_loja, '') = '' or coalesce(f.loja, '') in (p_loja, ''))
   order by f.data desc, f.criado_em desc limit 1;
  if foto is not null then
    select count(*), count(*) filter (where coalesce(marca, '') <> '') into posicoes, marcas from loja_estoque_posicao where foto_id = foto;
  end if;
  t_prod := case when c then 'Pronto pelo caixa: ' || com || ' ' || case when com = 1 then 'dia' else 'dias' end || ' com os produtos vendidos.'
                 when com > 0 then 'Parcial: ' || com || ' de ' || total || ' dias do caixa com os produtos.' || case when fila > 0 then ' O Hub está lendo os outros (' || fila || ' na fila).' else ' Falta o detalhe de produtos em ' || (total - com) || ' ' || case when total - com = 1 then 'dia' else 'dias' end || ' do Fechamento de caixa.' end
                 when fila > 0 then 'O Hub está lendo os produtos dos arquivos do caixa do mês (' || fila || ' na fila).' end;
  t_est := case when not p then null
                when foto is null then 'Parcial: os produtos vendidos vêm do caixa; falta a lista de estoque para cruzar por marca.'
                when coalesce(marcas, 0) = 0 then 'Parcial: cruzado com a lista de estoque de ' || to_char(foto_data, 'DD/MM') || ' por produto; a lista não traz a marca.'
                when not c then 'Parcial: cruzado com a lista de estoque de ' || to_char(foto_data, 'DD/MM') || ', com ' || com || ' de ' || total || ' dias do caixa com produtos.'
                else 'Pronto: caixa do mês cruzado com a lista de estoque de ' || to_char(foto_data, 'DD/MM') || '.' end;
  t_cli := case when cli > 0 then 'Pronto pelo caixa: a cliente de cada venda vem do caixa (' || cli || ' ' || case when cli = 1 then 'dia' else 'dias' end || ').'
                when fila > 0 then 'O Hub está lendo as clientes dos arquivos do caixa do mês (' || fila || ' na fila).' end;
  e := jsonb_build_object(
    'mais_vendidos', case when p then jsonb_build_object('estado', case when c then 'derivado' else 'derivado_parcial' end, 'texto', t_prod) end,
    'lista_vendas', case when p then jsonb_build_object('estado', case when c then 'derivado' else 'derivado_parcial' end, 'texto', t_prod) end,
    'estoque_marca', case when p then jsonb_build_object('estado', case when c and coalesce(marcas, 0) > 0 then 'derivado' else 'derivado_parcial' end, 'texto', t_est) end,
    'vendas_cliente', case when cli > 0 or fila > 0 then jsonb_build_object('estado', case when cli > 0 then 'derivado' else 'derivado_parcial' end, 'texto', t_cli) end);
  return jsonb_build_object('mes', p_mes, 'dias_caixa', total, 'dias_com_produtos', com, 'completo', c, 'na_fila', fila, 'foto_estoque', foto_data, 'itens', jsonb_strip_nulls(e));
end $$;
grant execute on function public.relatorios_derivados(uuid, text, text) to authenticated;
