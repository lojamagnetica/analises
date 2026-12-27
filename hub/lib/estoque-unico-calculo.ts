// A fonte única do estoque (regra de 26/12/2026): o que o código leu do relatório inteiro, com a completude provada
// (tabela estoque_extracoes, função estoque_unico no banco). Aqui só se junta e se dá a forma que as telas usam:
// nenhuma tela refaz conta do arquivo.
import type { FotoVigente, ResumoEstoque } from "./numeros-calculo.ts";

export type GrupoUnico = { nome: string; produtos: number; pecas: number; valor: number | null; custo: number | null; venda: number | null; pct: number | null; parado_pecas: number | null; parado_valor: number | null; vendidas: number | null; dias_de_estoque: number | null };
export type ProdutoUnico = { produto: string; codigo: string | null; pecas: number; custo: number | null; venda: number | null; valor: number | null; categoria: string | null; marca: string | null; dias?: number | null };
export type ResumoUnico = {
  valor_em: string; valor_total: number | null; produtos_com_saldo: number; produtos_sem_saldo: number;
  tem: { categoria: boolean; marca: boolean; fornecedor: boolean; entrada: boolean };
  vendas: { tem: boolean; motivo?: string; base?: string; de?: string | null; ate?: string | null; dias?: number | null; dias_com_venda?: number | null; dias_cobertos?: number | null; janela_curta?: boolean; sem_inicio?: boolean; casadas?: number | null };
  por_categoria: GrupoUnico[]; por_marca: GrupoUnico[]; por_fornecedor: GrupoUnico[];
  idade?: { faixa: string; pecas: number; valor: number | null; pct: number | null }[];
  entradas_30?: { nome: string; pecas: number; valor: number | null; ate: string }[];
  parados?: { produtos: number; pecas: number | null; valor: number | null; custo: number | null; venda: number | null; pct: number | null };
  parados_lista?: ProdutoUnico[];
  repor?: { produto: string; codigo: string | null; vendidas: number; pecas: number; categoria: string | null; marca: string | null }[];
  maiores: ProdutoUnico[];
  cobertura: { meses: number | null; motivo?: string; venda_media_mes?: number; meses_de_caixa?: number };
};
type Item = { nome: string; texto: string };
export type AnaliseUnica = { saude: { veredito: "saudavel" | "atencao" | "critico" | "sem_base"; porque: string }; parado: { texto: string; onde: Item[] }; encalhadas: Item[]; marca: { texto: string; itens: Item[] };
  repor: { texto: string; itens: Item[] }; acoes: { movimento: "exposicao" | "desejo" | "oferta"; itens: string[]; acao: string }[]; limites: string[]; avisos?: string[] };
export type ExtracaoUnica = {
  id: string; loja: string; cnpj: string | null; nome: string; data: string; data_origem: string; colunas: Record<string, string>;
  unidade_leitura: string; unidades_total: number; unidades_lidas: number; produtos: number; pecas: number | null; custo: number | null; venda: number | null; soma_custo: number | null; soma_venda: number | null;
  total_arquivo: { produtos: number | null; pecas: number | null; custo: number | null; venda: number | null } | null; negativos: number; negativos_regra: string | null;
  unidades: { unidade: string; quantidade: number; produtos: number; custo: number | null; venda: number | null }[] | null;
  resumo: ResumoUnico; analise: AnaliseUnica | null; analise_status: string | null; analise_motivo: string | null; analise_em: string | null;
};
export type OutraLeitura = { nome: string; loja: string; data: string; status: "lendo" | "parcial" | "segurada" | "nao_lida"; motivo: string | null; unidade_leitura: string; unidades_total: number; unidades_lidas: number };
export type EstoqueUnico = { vigentes: ExtracaoUnica[]; outras: OutraLeitura[] };

const somaDe = (v: (number | null | undefined)[]) => { const x = v.filter((n) => n != null).map(Number); return x.length ? Math.round(x.reduce((t, n) => t + n, 0) * 100) / 100 : null; };

/** O preço que faltou em parte dos estoques: o total daquele preço é só dos que trouxeram, e isso fica escrito. */
export function notaDosPrecos(v: ExtracaoUnica[]): string | null {
  const falta = (k: "custo" | "venda") => v.length > 1 && v.some((x) => x[k] == null) && v.some((x) => x[k] != null);
  const n = (k: "custo" | "venda", nome: string) => falta(k) ? `O preço de ${nome} é de ${v.filter((x) => x[k] != null).length} dos ${v.length} estoques: ${v.filter((x) => x[k] == null).map((x) => x.nome).join(", ")} não traz esse preço.` : "";
  return [n("custo", "custo"), n("venda", "venda")].filter(Boolean).join(" ") || null;
}

/** A foto vigente no formato das telas. Sem extração completa: null ("sem base"). Unidades misturadas: sem total de peças. */
export function fotoUnica(u: EstoqueUnico): FotoVigente | null {
  const v = u.vigentes;
  if (!v.length) return null;
  return { data: v.map((x) => x.data).sort()[0], valor_custo: somaDe(v.map((x) => x.custo)), valor_venda: somaDe(v.map((x) => x.venda)), pecas: v.some((x) => x.pecas == null) ? null : somaDe(v.map((x) => x.pecas)),
    ids: [], lojas: v.map((x) => ({ loja: x.loja || x.nome, data: x.data })), suspeita: null, provada: true };
}

/** Meses de venda: a conta gravada na extração. Só soma quando todos os estoques têm preço de venda e venda média. */
export function mesesUnicos(u: EstoqueUnico): number | null {
  const v = u.vigentes;
  if (!v.length || v.some((x) => x.venda == null || !x.resumo.cobertura.venda_media_mes)) return null;
  const media = new Map(v.map((x) => [x.loja, x.resumo.cobertura.venda_media_mes!]));
  const m = [...media.values()].reduce((t, x) => t + x, 0);
  return m > 0 ? v.reduce((t, x) => t + Number(x.venda), 0) / m : null;
}

export function resumoUnico(u: EstoqueUnico): ResumoEstoque {
  const f = fotoUnica(u);
  if (!f) return { valor: null, base: null, meses: null, variacao: null, data: null, custo: null, venda: null, varCusto: null, varVenda: null };
  const base = f.valor_custo != null ? "custo" as const : "venda" as const;
  return { valor: f.valor_custo ?? f.valor_venda, base, meses: mesesUnicos(u), variacao: null, data: f.data, custo: f.valor_custo, venda: f.valor_venda, varCusto: null, varVenda: null };
}

/** Os parados no formato das telas (a lista traz os 40 de maior valor de cada estoque; n e somas são de todos). null = não há como afirmar. */
export function paradosUnicos(u: EstoqueUnico) {
  const v = u.vigentes.filter((x) => x.resumo.vendas.tem && x.resumo.parados);
  if (!v.length || v.length < u.vigentes.length) return null;
  const grupos = new Map<string, { categoria: string; produtos: number; pecas: number; custo: number | null; venda: number | null; diasParado: number | null }>();
  for (const x of v) for (const c of x.resumo.por_categoria) {
    if (!c.parado_pecas) continue;
    const g = grupos.get(c.nome) ?? { categoria: c.nome, produtos: 0, pecas: 0, custo: null, venda: null, diasParado: null };
    g.pecas += c.parado_pecas;
    const k = x.resumo.valor_em === "preço de custo" ? "custo" as const : "venda" as const;
    g[k] = (g[k] ?? 0) + Number(c.parado_valor ?? 0);
    grupos.set(c.nome, g);
  }
  const lista = v.flatMap((x) => x.resumo.parados_lista ?? []).map((p) => ({ produto: p.produto, codigo: p.codigo, quantidade: p.pecas, custo: p.custo, venda: p.venda, valor: Number(p.valor ?? 0), categoria: p.categoria, ultima_entrada: null as string | null })).sort((a, b) => b.valor - a.valor);
  const janelas = v.map((x) => x.resumo.vendas).filter((x) => x.base === "vendas por produto").map((x) => x.dias ?? 1);
  const diasVendas = janelas.length ? Math.min(...janelas) : 60;
  const periodos = [...new Set(v.map((x) => periodoDasVendas(x.resumo)))];
  return { n: v.reduce((t, x) => t + x.resumo.parados!.produtos, 0), lista, soma: somaDe(v.map((x) => x.resumo.parados!.valor)) ?? 0, somaCusto: somaDe(v.map((x) => x.resumo.parados!.custo)), somaVenda: somaDe(v.map((x) => x.resumo.parados!.venda)),
    base: v.every((x) => x.resumo.valor_em === "preço de custo") ? "custo" as const : "venda" as const, cobertura: 1, parcial: false, produtosLidos: v.reduce((t, x) => t + x.produtos, 0),
    porCategoria: [...grupos.values()].sort((a, b) => (b.custo ?? b.venda ?? 0) - (a.custo ?? a.venda ?? 0)), diasVendas, parcialDias: v.some((x) => x.resumo.vendas.janela_curta), periodo: periodos.join("; ") };
}

const dm = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "");
/** O período das vendas em que o parado se apoia. Sai em toda tela que mostra parado. */
export function periodoDasVendas(r: ResumoUnico): string {
  if (r.vendas.base === "coluna do relatório" || r.vendas.sem_inicio) return `vendas acumuladas no sistema da loja${r.vendas.ate ? ` até ${dm(r.vendas.ate)}` : ""}, sem a data de início no relatório`;
  // Histórico com buracos: a tela diz de quantos dias ele é de verdade.
  const c = r.vendas.dias_cobertos, falhas = c != null && !!r.vendas.dias && c < r.vendas.dias * 0.8;
  return `vendas de ${dm(r.vendas.de)} a ${dm(r.vendas.ate)}${r.vendas.dias ? ` (${falhas ? `o Hub só tem vendas por produto de ${c} desses ${r.vendas.dias} dias` : `${r.vendas.dias} dias`})` : ""}`;
}
/** Por que não há parado: a frase sai no lugar do número. */
export function motivoSemParado(u: EstoqueUnico): string | null {
  const x = u.vigentes.find((v) => !v.resumo.vendas.tem);
  return x ? `Não dá para afirmar o que está parado: ${x.resumo.vendas.motivo}.` : null;
}
/** Em que a palavra "parado" se apoia. */
export function baseDoParado(r: ResumoUnico): string {
  if (!r.vendas.tem) return `Não dá para afirmar o que está parado: ${r.vendas.motivo}.`;
  const indicio = r.vendas.sem_inicio ? " Sem saber desde quando o sistema conta, trate como indício, não como certeza." : r.vendas.janela_curta ? " É um período curto (menos de 60 dias): trate como indício, não como certeza." : "";
  return `Período comparado: ${periodoDasVendas(r)}. Parado = produto com saldo e sem nenhuma venda nesse período.${indicio}`;
}
