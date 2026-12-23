// Resumo por código (regra 1 da Camilla: extração é código, não modelo) de três relatórios que os sistemas das lojas
// exportam em planilha: cadastro de clientes, saldo do crediário (fiado) por cliente e produtos vendidos no período.
// Acha as colunas pelo nome; o modelo nunca lê a planilha, só recebe estes totais.
// Teste: deno run supabase/functions/_shared/resumo-planilhas.test.ts

const sem = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();

/** Número em formato brasileiro ou do Excel ("R$ 1.234,56", "1234.56", 1234.56). */
export function valor(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v ?? "").replace(/R\$|\s/g, "");
  if (!s) return null;
  const neg = /^-|\(.*\)$/.test(s);
  s = s.replace(/[()-]/g, "");
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

/** A linha do cabeçalho: a primeira, entre as 15 de cima, que tem todas as colunas pedidas. */
function cabecalho(linhas: unknown[][], pedidas: Record<string, RegExp>) {
  for (let i = 0; i < Math.min(15, linhas.length); i++) {
    const nomes = (linhas[i] ?? []).map(sem);
    const mapa: Record<string, number> = {};
    for (const [k, re] of Object.entries(pedidas)) { const j = nomes.findIndex((n) => re.test(n)); if (j >= 0) mapa[k] = j; }
    if (Object.keys(pedidas).every((k) => k in mapa)) return { linha: i, mapa };
  }
  return null;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

export type ResumoClientes = { linhas: number; reais: number; com_telefone: number; excluidos: number };
/** Cadastro de clientes: total, as reais (sem "Cliente Deletado" e sem nome) e as com telefone. */
export function resumoClientes(linhas: unknown[][]): ResumoClientes | null {
  const c = cabecalho(linhas, { nome: /^(nome|cliente|nome do cliente|razao social)$/, telefone: /(telefone|celular|whats|fone)/ });
  if (!c) return null;
  let total = 0, reais = 0, tel = 0;
  for (const r of linhas.slice(c.linha + 1)) {
    if (!(r ?? []).some((x) => String(x ?? "").trim())) continue;
    total++;
    const nome = String(r[c.mapa.nome] ?? "").trim();
    if (!nome || /^cliente (deletado|excluido|removido)$/i.test(sem(nome))) continue;
    reais++;
    if (String(r[c.mapa.telefone] ?? "").replace(/\D/g, "").length >= 8) tel++;
  }
  return { linhas: total, reais, com_telefone: tel, excluidos: total - reais };
}

export type ResumoSaldo = { clientes: number; com_saldo: number; saldo_total: number; saldo_negativo: number };
/** Saldo do crediário por cliente: soma dos saldos (negativos descontam, como o sistema soma) e quantas têm saldo. */
export function resumoSaldo(linhas: unknown[][]): ResumoSaldo | null {
  const c = cabecalho(linhas, { cliente: /^(cliente|nome)$/, saldo: /^(saldo|saldo devedor|em aberto|valor em aberto|valor)$/ });
  if (!c) return null;
  let n = 0, com = 0, soma = 0, neg = 0;
  for (const r of linhas.slice(c.linha + 1)) {
    if (!String(r?.[c.mapa.cliente] ?? "").trim()) continue;
    const v = valor(r[c.mapa.saldo]) ?? 0;
    n++; soma += v;
    if (v > 0) com++;
    if (v < 0) neg += v;
  }
  return { clientes: n, com_saldo: com, saldo_total: r2(soma), saldo_negativo: r2(neg) };
}

export type ResumoProdutos = {
  produtos: number; linhas: number; pecas: number; faturamento: number; custo: number | null; lucro: number | null;
  /** O sistema grava a quantidade multiplicada por 100 (2 peças = 200): o código detecta e divide. */
  quantidade_x100: boolean; tem_categoria: boolean; tem_data: boolean; colunas: string[];
};
/** Produtos vendidos no período: quantos produtos, peças, faturamento, custo e lucro (e se veio categoria e data). */
export function resumoProdutos(linhas: unknown[][]): ResumoProdutos | null {
  const c = cabecalho(linhas, { produto: /^(produto|descricao|nome|item)( do produto)?$/, qtd: /(qtd|quantidade|qtde)/, fat: /^(faturamento|valor|total|valor total|vendido|receita)( vendido| bruto| liquido)?$/ });
  if (!c) return null;
  const nomes = (linhas[c.linha] ?? []).map(sem);
  const j = (re: RegExp) => nomes.findIndex((n) => re.test(n));
  const jc = j(/^custo( total)?$/), jl = j(/^lucro( bruto)?$/);
  const rows = linhas.slice(c.linha + 1).filter((r) => String(r?.[c.mapa.produto] ?? "").trim() && valor(r[c.mapa.qtd]) != null);
  const qs = rows.map((r) => valor(r[c.mapa.qtd]) ?? 0);
  // Quantidade inteira em centenas em todas as linhas (100, 200, 1300…) com preço que só fecha se for peça × 100.
  const x100 = qs.length > 10 && qs.every((q) => q % 100 === 0);
  const soma = (k: number) => rows.reduce((s, r) => s + (valor(r[k]) ?? 0), 0);
  return {
    produtos: new Set(rows.map((r) => sem(r[c.mapa.produto]))).size, linhas: rows.length,
    pecas: r2(qs.reduce((s, q) => s + q, 0) / (x100 ? 100 : 1)), faturamento: r2(soma(c.mapa.fat)),
    custo: jc >= 0 ? r2(soma(jc)) : null, lucro: jl >= 0 ? r2(soma(jl)) : null, quantidade_x100: x100,
    tem_categoria: j(/(categoria|grupo|departamento|secao|familia)/) >= 0, tem_data: j(/^(data|dia|data da venda|emissao)$/) >= 0,
    colunas: (linhas[c.linha] ?? []).map((x) => String(x ?? "")).filter(Boolean),
  };
}
