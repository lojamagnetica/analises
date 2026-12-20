// REGRA UNIVERSAL: toda lista de campeões / mais vendidos agrega por CATEGORIA do cadastro do produto (nunca por item,
// código ou SKU), ordena por peças e desempata pelo valor. Fonte única: campeoes_por_categoria no banco (migração 0317),
// a mesma que a Leitura usa. A categoria vem do relatório do sistema da loja; nunca é deduzida pelo nome.
import { supabaseBrowser } from "@/lib/supabase/client";

export type Categoria = { categoria: string; pecas: number; valor: number };
export type Campeoes = { categorias: Categoria[]; sem_categoria: { pecas: number; valor: number }; pecas_total: number };

/** Ranking só com a maior parte das peças vendidas categorizada (abaixo disso, o topo seria peça isolada). */
export const COBERTURA_MINIMA = 0.7;

export const LINHA_DA_FONTE = "Análise de números de peças por categoria";

export async function buscarCampeoes(portalId: string, de: string, ate: string, loja = ""): Promise<Campeoes> {
  const { data, error } = await supabaseBrowser().rpc("campeoes_por_categoria", { p_portal: portalId, p_de: de, p_ate: ate, p_loja: loja });
  if (error) throw new Error(error.message);
  const d = (data ?? {}) as Partial<Campeoes>;
  return { categorias: (d.categorias ?? []).map((c) => ({ ...c, pecas: Number(c.pecas), valor: Number(c.valor) })), sem_categoria: { pecas: Number(d.sem_categoria?.pecas ?? 0), valor: Number(d.sem_categoria?.valor ?? 0) }, pecas_total: Number(d.pecas_total ?? 0) };
}
