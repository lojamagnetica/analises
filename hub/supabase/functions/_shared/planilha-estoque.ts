// Extração é código, não modelo (regra 1 da Camilla, 23/12/2026): a planilha de estoque é lida linha por linha
// por este script, que soma peças, preço de custo e preço de venda e conta as referências. O modelo nunca lê a
// planilha inteira: no máximo recebe o cabeçalho e umas linhas para dizer qual coluna é qual, quando o script
// não reconhece os nomes das colunas sozinho.

export type Coluna = "produto" | "codigo" | "quantidade" | "custo" | "custo_total" | "venda" | "venda_total" | "categoria" | "marca" | "ultima_entrada";
export type Mapa = Partial<Record<Coluna, number>>;
export type Linha = { produto: string; codigo: string; quantidade: number | null; custo: number | null; venda: number | null; ultima_entrada: string; marca: string; categoria: string };
export type Extracao = {
  aba: string; cabecalho: number; mapa: Mapa; linhas_lidas: number; linhas_produto: number; negativas: number;
  pecas: number; valor_custo: number | null; valor_venda: number | null; referencias: number;
  produtos: Linha[]; total_da_planilha: { pecas: number | null; custo: number | null; venda: number | null } | null;
  /** Quando o relatório abate o estoque negativo do total (PDF do sistema): quanto ele abate a preço de custo. */
  custo_negativo?: number;
  /** PDF: páginas lidas e páginas do arquivo (a nota diz "X de Y páginas"). */
  paginas_lidas?: number; paginas_total?: number;
};

const sem = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// Nomes de coluna que os sistemas das lojas usam (sem acento, minúsculo). A ordem importa: o mais específico primeiro.
const NOMES: [Coluna, RegExp][] = [
  ["custo_total", /^(total (a |de |do )?(preco de )?custo|custo total|valor (total )?(de |do |a )?custo( total)?|vl?r? custo total|subtotal custo)$/],
  ["venda_total", /^(total (a |de |do |da )?(preco de )?(re)?venda|(re)?venda total|valor (total )?(de |da |a )?(re)?venda( total)?|vl?r? (re)?venda total|subtotal (re)?venda)$/],
  ["ultima_entrada", /(ultima|ult|dt|data) (de )?(entrada|compra)|entrada$/],
  ["custo", /^(preco (de )?custo|custo( unit(ario)?| medio| un)?|vl?r? (de )?custo( unit(ario)?)?|p custo|pr custo|custo r)$/],
  ["venda", /^(preco( de venda| venda| de revenda| revenda| unit(ario)?)?|(re)?venda( unit(ario)?)?|vl?r? (de )?(re)?venda( unit(ario)?)?|p venda|pr venda|pv|preco r)$/],
  ["quantidade", /^(qtd?e?|quant(idade)?|estoque( atual| fisico)?|saldo( atual| estoque)?|qtd? (em )?estoque|qtd? atual|disponivel|pecas)$/],
  ["codigo", /^(cod(igo)?( do produto| produto| barras| de barras)?|ref(erencia)?|sku|ean|gtin|id)$/],
  ["produto", /^(produto|descricao( do produto)?|nome( do produto)?|item|mercadoria|desc)$/],
  ["categoria", /^(categoria|grupo|subgrupo|departamento|secao|linha|tipo|familia|colecao)$/],
  ["marca", /^(marca|fornecedor|fabricante|grife)$/],
];

/** Número como o sistema escreve: 1.234,56 · 1234.56 · R$ 1.234 · (12) negativo. Texto que não é número = null. */
export function numero(v: unknown): number | null {
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v ?? "").trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s);
  s = s.replace(/[()R$\s]/g, "").replace(/^-/, "");
  if (!/^[\d.,]+$/.test(s)) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return isFinite(n) ? (neg ? -n : n) : null;
}

function dataIso(v: unknown): string {
  if (typeof v === "number" && v > 20000 && v < 80000) { // data do Excel (dias desde 1899-12-30)
    return new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10);
  }
  const s = String(v ?? "").trim();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
  if (br) { const a = br[3].length === 2 ? `20${br[3]}` : br[3]; return `${a}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`; }
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
}

/** Reconhece as colunas pelo nome. Devolve o mapa e a linha do cabeçalho (procura nas 40 primeiras linhas). */
export function acharCabecalho(linhas: unknown[][]): { cabecalho: number; mapa: Mapa } | null {
  let melhor: { cabecalho: number; mapa: Mapa; n: number } | null = null;
  for (let i = 0; i < Math.min(40, linhas.length); i++) {
    const mapa: Mapa = {};
    (linhas[i] ?? []).forEach((c, j) => {
      const t = sem(c);
      if (!t || t.length > 40) return;
      for (const [col, re] of NOMES) if (mapa[col] == null && re.test(t)) { mapa[col] = j; break; }
    });
    const n = Object.keys(mapa).length;
    if (n >= 2 && (!melhor || n > melhor.n)) melhor = { cabecalho: i, mapa, n };
  }
  return melhor ? { cabecalho: melhor.cabecalho, mapa: melhor.mapa } : null;
}

/** O mapa serve para somar o estoque? Precisa da quantidade e de um preço (unitário ou total). */
export function mapaServe(m: Mapa | null | undefined) {
  return !!m && m.quantidade != null && (m.produto != null || m.codigo != null) && (m.custo != null || m.custo_total != null || m.venda != null || m.venda_total != null);
}

const ehTotal = (t: string) => /^(total|totais|subtotal|soma|total geral)\b/.test(sem(t));

/** Soma a planilha inteira com o mapa de colunas. Linha de total do sistema não entra na soma: vira a conferência. */
export function extrair(aba: string, linhas: unknown[][], cabecalho: number, mapa: Mapa): Extracao {
  const v = (r: unknown[], c?: number) => (c == null ? undefined : r[c]);
  const produtos: Linha[] = [];
  let pecas = 0, custo = 0, venda = 0, temCusto = false, temVenda = false, negativas = 0, lidas = 0;
  let totalPlanilha: Extracao["total_da_planilha"] = null;
  for (let i = cabecalho + 1; i < linhas.length; i++) {
    const r = linhas[i] ?? [];
    if (!r.some((x) => String(x ?? "").trim())) continue;
    lidas++;
    const nome = String(v(r, mapa.produto) ?? "").trim();
    const cod = String(v(r, mapa.codigo) ?? "").trim();
    const q = numero(v(r, mapa.quantidade));
    const cu = numero(v(r, mapa.custo)), ct = numero(v(r, mapa.custo_total));
    const vu = numero(v(r, mapa.venda)), vt = numero(v(r, mapa.venda_total));
    // Linha de total do sistema (ou sem produto e sem código, só com números): é a conferência, não um produto.
    if (ehTotal(nome) || ehTotal(cod) || ehTotal(String(r[0] ?? "")) || (!nome && !cod && q != null)) {
      if (q != null || ct != null || vt != null) totalPlanilha = { pecas: q, custo: ct ?? null, venda: vt ?? null };
      continue;
    }
    if ((!nome && !cod) || q == null) continue;
    const custoLinha = ct ?? (cu != null ? cu * q : null);
    const vendaLinha = vt ?? (vu != null ? vu * q : null);
    if (q < 0) negativas++;
    // Peças negativas (furo de estoque) não abatem o total: entram na nota da leitura.
    if (q > 0) {
      pecas += q;
      if (custoLinha != null) { custo += custoLinha; temCusto = true; }
      if (vendaLinha != null) { venda += vendaLinha; temVenda = true; }
    }
    produtos.push({
      produto: nome || cod, codigo: cod, quantidade: q,
      custo: cu ?? (ct != null && q ? ct / q : null), venda: vu ?? (vt != null && q ? vt / q : null),
      ultima_entrada: dataIso(v(r, mapa.ultima_entrada)), marca: String(v(r, mapa.marca) ?? "").trim(), categoria: String(v(r, mapa.categoria) ?? "").trim(),
    });
  }
  const refs = new Set(produtos.map((p) => p.codigo || p.produto)).size;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    aba, cabecalho, mapa, linhas_lidas: lidas, linhas_produto: produtos.length, negativas,
    pecas: r2(pecas), valor_custo: temCusto ? r2(custo) : null, valor_venda: temVenda ? r2(venda) : null, referencias: refs,
    // Lista inteira, a de maior valor parado primeiro (preço de custo × peças).
    produtos: produtos.sort((a, b) => (b.quantidade ?? 0) * (b.custo ?? b.venda ?? 0) - (a.quantidade ?? 0) * (a.custo ?? a.venda ?? 0)),
    total_da_planilha: totalPlanilha,
  };
}

/** Frase da nota de cada envio: o que foi lido × os totais calculados (e a conferência com o total do sistema). */
export function notaDaExtracao(e: Extracao, mapaPelaIa: boolean) {
  const br = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const conf = e.total_da_planilha
    ? ` Total do próprio relatório: ${[e.total_da_planilha.pecas != null ? `${e.total_da_planilha.pecas} peças` : "", e.total_da_planilha.custo != null ? `R$ ${br(e.total_da_planilha.custo)} a custo` : "", e.total_da_planilha.venda != null ? `R$ ${br(e.total_da_planilha.venda)} a venda` : ""].filter(Boolean).join(", ")}.`
    : "";
  return `Lido por código (sem IA${mapaPelaIa ? " nos números; a IA só disse qual coluna é qual" : ""}): ${e.paginas_total != null ? `${e.paginas_lidas ?? e.paginas_total} de ${e.paginas_total} páginas lidas${(e.paginas_lidas ?? e.paginas_total) < e.paginas_total ? " (LEITURA PARCIAL)" : " (o arquivo inteiro)"}, ${e.linhas_lidas} linhas` : `${e.linhas_lidas} de ${e.linhas_lidas} linhas lidas (o arquivo inteiro) da aba "${e.aba}"`}, ${e.linhas_produto} produtos (${e.referencias} referências), ${e.pecas} peças; preço de custo ${e.valor_custo != null ? `R$ ${br(e.valor_custo)}` : "não veio"} · preço de venda ${e.valor_venda != null ? `R$ ${br(e.valor_venda)}` : "não veio"}.${e.negativas ? (e.custo_negativo != null ? ` ${e.negativas} produtos com estoque negativo (furo de estoque) abatem R$ ${br(Math.abs(e.custo_negativo))} do total, como o sistema da loja soma.` : ` ${e.negativas} linhas com peças negativas ficaram fora da soma.`) : ""}${conf}`;
}
