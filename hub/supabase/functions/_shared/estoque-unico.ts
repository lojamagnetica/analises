// A fonte única do estoque para os agentes (Leitura, Diagnóstico, Preparação): o mesmo resumo calculado que as telas mostram.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
type X = any;
const soma = (v: X[]) => { const x = v.filter((n) => n != null).map(Number); return x.length ? Math.round(x.reduce((t, n) => t + n, 0) * 100) / 100 : null; };

/** paraLoja: texto que a loja vai ler (Leitura, Diagnóstico) só usa a leitura nova depois da ativação ("na_loja"); antes, segue o número que ela já vê.
 *  null = a regra nova não vale para a loja (segue a foto antiga). { estoque: null } = vale e está sem base. */
export async function estoqueUnicoDe(admin: SupabaseClient, portalId: string, paraLoja = false): Promise<{ estoque: X; parados: X } | null> {
  const { data, error } = await admin.rpc("estoque_unico", { p_portal: portalId });
  if (error) throw new Error(`estoque: ${error.message}`);
  if (!data || (paraLoja && !data.na_loja)) return null;
  const v = (data.vigentes ?? []) as X[];
  if (!v.length) return { estoque: null, parados: null };
  const comVenda = v.filter((x) => x.resumo.vendas.tem);
  return {
    estoque: { data: v.map((x) => x.data).sort()[0], valor_custo: soma(v.map((x) => x.custo)), valor_venda: soma(v.map((x) => x.venda)), pecas: v.some((x) => x.pecas == null) ? null : soma(v.map((x) => x.pecas)), produtos: soma(v.map((x) => x.produtos)),
      leitura: "relatório inteiro lido por código, com a soma conferida", lojas: v.map((x) => ({ loja: x.loja || x.nome, data: x.data, valor_custo: x.custo, valor_venda: x.venda, pecas: x.pecas, unidades: x.unidades, cobertura: x.resumo.cobertura })), arquivo: v.length === 1 ? v[0].arquivo : null, em_leitura: [] },
    parados: comVenda.length < v.length ? { sem_detalhe_de_vendas: true, motivo: v.find((x) => !x.resumo.vendas.tem)?.resumo.vendas.motivo } : {
      analise_parcial: v.some((x) => x.resumo.vendas.janela_curta), cobertura_das_pecas: 100, produtos_parados: soma(v.map((x) => x.resumo.parados.produtos)),
      por_estoque: v.map((x) => ({ loja: x.loja || x.nome, vendas: x.resumo.vendas, valor_em: x.resumo.valor_em, parados: x.resumo.parados,
        por_categoria: x.resumo.por_categoria.filter((c: X) => c.parado_pecas).slice(0, 12).map((c: X) => ({ categoria: c.nome, pecas: c.parado_pecas, valor: c.parado_valor })) })) },
  };
}
