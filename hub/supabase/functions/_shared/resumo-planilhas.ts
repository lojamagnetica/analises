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

export type ResumoClientes = {
  linhas: number; reais: number; com_telefone: number; excluidos: number;
  /** Só quando o cadastro traz a coluna: situação, CPF, cidade, WhatsApp distintos e nomes repetidos. */
  ativos?: number; inativos?: number; com_cpf?: number; com_cidade?: number; whatsapp_distintos?: number; nomes_repetidos?: number;
};
/** Cadastro de clientes: total, as reais (sem "Cliente Deletado" e sem nome) e as com telefone. */
export function resumoClientes(linhas: unknown[][]): ResumoClientes | null {
  const c = cabecalho(linhas, { nome: /^(nome|cliente|nome do cliente|razao social|razao social nome)$/, telefone: /(telefone|celular|whats|fone)/ });
  if (!c) return null;
  const cols = (linhas[c.linha] ?? []).map(sem);
  const j = (re: RegExp) => cols.findIndex((n) => re.test(n));
  const jSit = j(/^(situacao|status|ativo)$/), jCpf = j(/(cpf|cnpj)/), jCid = j(/^(cidade|municipio)$/);
  let total = 0, reais = 0, tel = 0, ativos = 0, inativos = 0, cpf = 0, cid = 0;
  const fones = new Set<string>(), nomes = new Map<string, number>();
  for (const r of linhas.slice(c.linha + 1)) {
    if (!(r ?? []).some((x) => String(x ?? "").trim())) continue;
    total++;
    const nome = String(r[c.mapa.nome] ?? "").trim();
    // "Cliente Padrão" é o cadastro genérico do sistema (venda sem cliente): não é cliente real.
    if (!nome || /^cliente (deletado|excluido|removido|padrao)$/i.test(sem(nome))) continue;
    reais++;
    const fone = String(r[c.mapa.telefone] ?? "").replace(/\D/g, "");
    if (fone.length >= 8) { tel++; fones.add(fone.replace(/^0+/, "").replace(/^55(?=\d{10,11}$)/, "")); }
    if (jSit >= 0) { if (/inativ|bloque/.test(sem(r[jSit]))) inativos++; else ativos++; }
    if (jCpf >= 0 && String(r[jCpf] ?? "").replace(/\D/g, "").length >= 11) cpf++;
    if (jCid >= 0 && String(r[jCid] ?? "").trim()) cid++;
    const k = sem(nome); nomes.set(k, (nomes.get(k) ?? 0) + 1);
  }
  return {
    linhas: total, reais, com_telefone: tel, excluidos: total - reais,
    ...(jSit >= 0 ? { ativos, inativos } : {}), ...(jCpf >= 0 ? { com_cpf: cpf } : {}), ...(jCid >= 0 ? { com_cidade: cid } : {}),
    whatsapp_distintos: fones.size, nomes_repetidos: [...nomes.values()].filter((n) => n > 1).length,
  };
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
  const c = cabecalho(linhas, { produto: /^(produto|descricao|nome|item)( do produto)?$/, qtd: /(qtd|quantidade|qtde)/, fat: /^((faturamento|valor|total|valor total|vendido|receita)( vendido| bruto| liquido)?|valor tot(al)? venda( r)?)$/ });
  if (!c) return null;
  const nomes = (linhas[c.linha] ?? []).map(sem);
  const j = (re: RegExp) => nomes.findIndex((n) => re.test(n));
  const jc = j(/^(custo( total)?|valor tot(al)? custo)( r)?$/), jl = j(/^lucro( bruto)?( r)?$/);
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

/** Data "dd/mm/aaaa" (ou número de série do Excel) em "aaaa-mm-dd". */
export function dataIso(v: unknown): string | null {
  if (typeof v === "number" && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const m = String(v ?? "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? String(v).slice(0, 10) : null;
}

export type ResumoPedidos = {
  vendas: number; faturamento: number; subtotal: number | null; desconto: number | null; desconto_pct: number | null; ticket: number | null;
  de: string | null; ate: string | null; por_mes: { mes: string; faturamento: number; vendas: number }[];
  crediario_puro: number | null; crediario_misto: number | null; modalidades: Record<string, number>;
};
/** Pedidos (uma linha por venda): faturamento, vendas, ticket, desconto sobre o subtotal, o mês a mês e o crediário. */
export function resumoPedidos(linhas: unknown[][]): ResumoPedidos | null {
  const c = cabecalho(linhas, { data: /^(data|data da venda|emissao)$/, total: /^(total|total r|valor total|total liquido)$/ });
  if (!c) return null;
  const cols = (linhas[c.linha] ?? []).map(sem);
  const j = (re: RegExp) => cols.findIndex((n) => re.test(n));
  const jSub = j(/^sub ?total( r)?$/), jDesc = j(/^desconto( r)?$/), jForma = j(/^forma(s)? de pag(to|amento)$/), jMod = j(/^modalidade( de venda)?$/);
  let vendas = 0, fat = 0, sub = 0, desc = 0, puro = 0, misto = 0, de: string | null = null, ate: string | null = null;
  const meses = new Map<string, { faturamento: number; vendas: number }>(), mods: Record<string, number> = {};
  for (const r of linhas.slice(c.linha + 1)) {
    const d = dataIso(r?.[c.mapa.data]); const v = valor(r?.[c.mapa.total]);
    if (!d || v == null) continue;
    vendas++; fat += v;
    if (jSub >= 0) sub += valor(r[jSub]) ?? 0;
    if (jDesc >= 0) desc += valor(r[jDesc]) ?? 0;
    if (jForma >= 0) { const f = String(r[jForma] ?? "").split(",").map(sem).filter(Boolean); if (f.includes("crediario")) { if (f.length === 1) puro += v; else misto += v; } }
    if (jMod >= 0) { const m = String(r[jMod] ?? "").trim() || "(sem)"; mods[m] = (mods[m] ?? 0) + 1; }
    const k = d.slice(0, 7); const x = meses.get(k) ?? { faturamento: 0, vendas: 0 }; x.faturamento += v; x.vendas++; meses.set(k, x);
    if (!de || d < de) de = d; if (!ate || d > ate) ate = d;
  }
  return {
    vendas, faturamento: r2(fat), subtotal: jSub >= 0 ? r2(sub) : null, desconto: jDesc >= 0 ? r2(desc) : null,
    desconto_pct: jSub >= 0 && jDesc >= 0 && sub ? r2((desc / sub) * 100) : null, ticket: vendas ? r2(fat / vendas) : null, de, ate,
    por_mes: [...meses].sort(([a], [b]) => a.localeCompare(b)).map(([mes, x]) => ({ mes, faturamento: r2(x.faturamento), vendas: x.vendas })),
    crediario_puro: jForma >= 0 ? r2(puro) : null, crediario_misto: jForma >= 0 ? r2(misto) : null, modalidades: mods,
  };
}

export type ResumoReceber = {
  a_receber: number; titulos: number; clientes: number; total_do_relatorio: number | null;
  vencidos: number; vencidos_pct: number | null; faixas: { faixa: string; valor: number; titulos: number }[]; data_base: string;
};
/** Contas a receber (uma linha por parcela): o que está em aberto, títulos, clientes e os vencidos por faixa de atraso. */
export function resumoReceber(linhas: unknown[][], hoje: string): ResumoReceber | null {
  const c = cabecalho(linhas, { cliente: /^(razao social|cliente|nome|sacado)$/, venc: /^(data vencto|vencimento|data de vencimento|vencto)$/ });
  if (!c) return null;
  const cols = (linhas[c.linha] ?? []).map(sem);
  const j = (re: RegExp) => cols.findIndex((n) => re.test(n));
  const jDev = j(/^(valor devido|saldo|em aberto|valor em aberto)$/), jTot = j(/^(valor total|valor|valor vencto)$/);
  if (jDev < 0 && jTot < 0) return null;
  const FAIXAS: [string, number, number][] = [["1 a 30 dias", 1, 30], ["31 a 60 dias", 31, 60], ["61 a 90 dias", 61, 90], ["91 a 180 dias", 91, 180], ["mais de 180 dias", 181, 1e9]];
  const fx = FAIXAS.map(([faixa]) => ({ faixa, valor: 0, titulos: 0 }));
  let soma = 0, tit = 0, venc = 0, rodape: number | null = null;
  const clientes = new Set<string>();
  const h = Date.parse(hoje);
  for (const r of linhas.slice(c.linha + 1)) {
    const cli = String(r?.[c.mapa.cliente] ?? "").trim();
    const v = (jDev >= 0 ? valor(r?.[jDev]) : null) ?? (jTot >= 0 ? valor(r?.[jTot]) : null);
    // A linha do total do sistema (sem cliente) fica guardada para conferir a soma.
    if (!cli) { if (jTot >= 0 && valor(r?.[jTot]) != null) rodape = r2(valor(r[jTot])!); continue; }
    if (v == null || v <= 0) continue;
    tit++; soma += v; clientes.add(sem(cli));
    const d = dataIso(r[c.mapa.venc]);
    if (!d) continue;
    const dias = Math.floor((h - Date.parse(d)) / 864e5);
    if (dias < 1) continue;
    venc += v;
    const i = FAIXAS.findIndex(([, a, b]) => dias >= a && dias <= b);
    fx[i].valor += v; fx[i].titulos++;
  }
  return {
    a_receber: r2(soma), titulos: tit, clientes: clientes.size, total_do_relatorio: rodape,
    vencidos: r2(venc), vencidos_pct: soma ? r2((venc / soma) * 100) : null, faixas: fx.map((x) => ({ ...x, valor: r2(x.valor) })), data_base: hoje,
  };
}

export type ResumoVendedoras = { pessoas: { nome: string; vendas: number; pct: number; comissao_pct: number | null }[]; total: number; comissao_toda_zero: boolean | null };
/** Vendas por vendedora (relatório de comissão): quanto cada uma vendeu, a parte da loja e a comissão configurada. */
export function resumoVendedoras(linhas: unknown[][]): ResumoVendedoras | null {
  const c = cabecalho(linhas, { nome: /^(nome|vendedor|vendedora|colaborador)$/, total: /^(total de vendas|total vendido|vendas|total)$/ });
  if (!c) return null;
  const cols = (linhas[c.linha] ?? []).map(sem);
  const jPct = cols.findIndex((n) => /^% ?com$|^comissao %$|^% comissao$/.test(n));
  // O relatório pode repetir o cabeçalho e as linhas (duas páginas): cada nome entra uma vez.
  const vistos = new Map<string, { nome: string; vendas: number; comissao_pct: number | null }>();
  for (const r of linhas.slice(c.linha + 1)) {
    const nome = String(r?.[c.mapa.nome] ?? "").trim(); const v = valor(r?.[c.mapa.total]);
    if (!nome || v == null || sem(nome) === sem(linhas[c.linha][c.mapa.nome])) continue;
    vistos.set(sem(nome), { nome, vendas: r2(v), comissao_pct: jPct >= 0 ? valor(r[jPct]) : null });
  }
  const total = r2([...vistos.values()].reduce((s, x) => s + x.vendas, 0));
  const pessoas = [...vistos.values()].sort((a, b) => b.vendas - a.vendas).map((x) => ({ ...x, pct: total ? r2((x.vendas / total) * 100) : 0 }));
  return { pessoas, total, comissao_toda_zero: jPct >= 0 ? pessoas.every((x) => !x.comissao_pct) : null };
}
