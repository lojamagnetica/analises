// Estoque em PDF lido por código (regra 1): reconhece o layout do sistema pelo texto e soma linha a linha.
// Layout conhecido hoje: "POSIÇÃO DOS PRODUTOS" (código, código de barras, descrição, referência, estoque com
// 3 casas, custo, margem %, preço da tabela 01; o preço às vezes cai na linha de baixo; os produtos vêm agrupados
// por fornecedor; no fim, "Total CUSTO * ESTOQUE" e "Total TABELA 01 * ESTOQUE"). Layout desconhecido devolve null
// e a leitura segue o caminho antigo.
import { numero, type Extracao, type Linha } from "./planilha-estoque.ts";
import type { LinhaPdf } from "./pdf-texto.ts";

const QTD = /^-?[\d.]+,\d{3}$/;
const VALOR = /^-?[\d.]+,\d{2}$/;
const ehNumero = (s: string) => VALOR.test(s) || QTD.test(s);
const IGNORAR = /^(posi[cç][aã]o dos produtos|empresa:|fornecedor:|grupo|familia|c[oó]digo\b|p[aá]gina:|emiss[aã]o)/i;

/** Parte do meio do relatório não tem o título: reconhece pelo jeito das linhas (código + estoque com 3 casas + custo). */
export function pareceProdutos(linhas: LinhaPdf[]) {
  if (reconhecePosicaoDosProdutos(linhas)) return true;
  const comCodigo = linhas.filter((l) => /^\d{4,}$/.test(l.partes[0] ?? ""));
  const produto = comCodigo.filter((l) => { const qi = l.partes.findIndex((x, k) => k >= 2 && QTD.test(x)); return qi > 0 && VALOR.test(l.partes[qi + 1] ?? ""); });
  return produto.length >= 5 && produto.length >= 0.3 * linhas.length || linhas.some((l) => /Total\s+CUSTO\s*\*\s*ESTOQUE/i.test(l.texto));
}

export function reconhecePosicaoDosProdutos(linhas: LinhaPdf[]) {
  const topo = linhas.slice(0, 15).map((l) => l.texto.toUpperCase()).join(" ");
  return /POSI[CÇ][AÃ]O DOS PRODUTOS/.test(topo) && /ESTOQUE/.test(topo) && /CUSTO/.test(topo);
}

/** Soma o PDF "POSIÇÃO DOS PRODUTOS" do jeito que o próprio sistema soma (conferido com o rodapé de um relatório de
 *  977 páginas: 44.591 produtos, custo R$ 1.381.962,28): o estoque negativo (furo de estoque) abate do total.
 *  Quantos produtos estão negativos e quanto abatem vai na nota. */
export function estoquePosicaoDosProdutos(linhas: LinhaPdf[], aba = "PDF"): Extracao {
  const produtos: Linha[] = [];
  let fornecedor = "", pecas = 0, custo = 0, venda = 0, negativas = 0, lidas = 0, custoNegativo = 0;
  const total = { pecas: null as number | null, custo: null as number | null, venda: null as number | null };
  for (let i = 0; i < linhas.length; i++) {
    const p = linhas[i].partes;
    const t = linhas[i].texto;
    const tot = /Total\s+CUSTO\s*\*\s*ESTOQUE:\s*([\d.,]+)/i.exec(t);
    if (tot) { total.custo = numero(tot[1]); continue; }
    const totV = /Total\s+TABELA\s*\d*\s*\*\s*ESTOQUE:\s*([\d.,]+)/i.exec(t);
    if (totV) { total.venda = numero(totV[1]); continue; }
    if (/^Total\b/i.test(t)) continue;
    if (IGNORAR.test(t)) continue;
    // Linha de produto: começa pelo código; o estoque é o primeiro número com 3 casas.
    if (/^\d{4,}$/.test(p[0] ?? "")) {
      const qi = p.findIndex((x, k) => k >= 2 && QTD.test(x));
      if (qi < 0) continue;
      lidas++;
      const barras = /^\d{8,14}$/.test(p[1] ?? "") ? 1 : 0;
      const ini = 1 + barras;
      const ref = qi - 1 > ini ? p[qi - 1] : "";
      const desc = p.slice(ini, ref ? qi - 1 : qi).join(" ").replace(/\s+/g, " ").trim();
      const q = numero(p[qi]) ?? 0;
      const cu = VALOR.test(p[qi + 1] ?? "") ? numero(p[qi + 1]) : null;
      let pv = VALOR.test(p[qi + 3] ?? "") ? numero(p[qi + 3]) : null;
      // O preço que caiu sozinho na linha de baixo.
      const prox = linhas[i + 1]?.partes ?? [];
      if (pv == null && prox.length === 1 && VALOR.test(prox[0])) { pv = numero(prox[0]); i++; }
      if (q < 0) { negativas++; if (cu != null) custoNegativo += cu * q; }
      pecas += q; if (cu != null) custo += cu * q; if (pv != null) venda += pv * q;
      produtos.push({ produto: desc || p[0], codigo: p[0], quantidade: q, custo: cu, venda: pv, ultima_entrada: "", marca: fornecedor, categoria: "" });
      continue;
    }
    // Título de grupo (fornecedor): linha curta só com texto, que não é número.
    if (p.length <= 3 && !p.some(ehNumero) && t.length < 60) fornecedor = /^sem fornecedor$/i.test(t) ? "" : t;
  }
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    aba, cabecalho: 0, mapa: {}, linhas_lidas: lidas, linhas_produto: produtos.length, negativas,
    pecas: r2(pecas), valor_custo: r2(custo), valor_venda: venda !== 0 ? r2(venda) : null,
    referencias: new Set(produtos.map((x) => x.codigo)).size,
    produtos: produtos.sort((a, b) => (b.quantidade ?? 0) * (b.custo ?? 0) - (a.quantidade ?? 0) * (a.custo ?? 0)),
    total_da_planilha: total.custo != null || total.venda != null ? { pecas: null, custo: total.custo, venda: total.venda } : null,
    custo_negativo: r2(custoNegativo),
  };
}
