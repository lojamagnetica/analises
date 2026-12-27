// Extrator único de estoque (decisão da Camilla, 26/12/2026): todo arquivo de estoque (xlsx, csv, pdf) é lido por este
// código, linha por linha. Um caminho só para todas as lojas: a diferença nasce das colunas que o arquivo traz, nunca de
// regra escrita por loja. Nenhum modelo de IA recebe o arquivo. Teste: node --experimental-strip-types (estoque-extrator.test.ts).
//
// Completude provada: cada linha do arquivo é classificada (produto, variação, título, total, rodapé de página, texto).
// Linha com número na coluna de quantidade que não se encaixa em nada é "não explicada"; com uma delas, a leitura é parcial.

export type Papel = "produto" | "codigo" | "quantidade" | "custo" | "custo_total" | "venda" | "venda_total" | "categoria" | "marca" | "fornecedor" | "ultima_entrada" | "vendidos" | "unidade" | "outro";
export type Item = { x: number; r: number; s: string };
export type LinhaPos = { pagina: number; y: number; it: Item[] };
export type Registro = { produto: string; codigo: string; quantidade: number; custo: number | null; venda: number | null; custo_total: number | null; venda_total: number | null; categoria: string; marca: string; fornecedor: string; ultima_entrada: string; vendidos: number | null; unidade: string };
export type Totais = { produtos: number | null; pecas: number | null; custo: number | null; venda: number | null };

const sem = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// A ordem importa: o mais específico primeiro. "outro" = coluna conhecida que não entra na conta (não pode confundir).
const NOMES: [Papel, RegExp][] = [
  ["outro", /^(qtd|quant|quantidade|estoque) (min|minima|minimo|max|maxima|pendente|reservad[ao]|saldo)$|^total disponivel$|^(margem|markup)|^(cor|tam|tamanho|grade|tamanho cor|ncm|atacado|resv .*|ult mov|ultimo movimento|dias( est)?|genero|segmento|cor .*|tam grade|cnpj.*|cod(igo)? (de )?barras?.*|ean|gtin)$/],
  ["vendidos", /^(vendidos|(qtd?|pecas|quantidade) vendid[ao]s?)$/],
  ["custo_total", /^(total (a |de |do )?(preco de |p )?custo( r)?|(preco )?custo total( r)?|valor (total )?(de |do |a )?custo( total)?( r)?|vl?r? custo total|pr compra total)$/],
  ["venda_total", /^(total (a |de |do |da )?(preco de |p )?(re)?venda( r)?|(re)?venda total( r)?|valor (total )?(de |da |a )?(re)?venda( total)?( r)?|vl?r? (re)?venda total|pr venda total|valor total( r)?)$/],
  ["ultima_entrada", /^(ultima|ult|dt|data)( da| de)?( ultima| ult)? (entrada|compra)$/],
  ["custo", /^(preco (de )?custo( r)?|custo( r| unit| unitario| medio| un)?( r)?|vl?r? (de )?custo( unit(ario)?)?|p custo|pr custo|pr compra( unitario)?)$/],
  ["venda", /^(preco( de venda| venda| de revenda| revenda| unit(ario)?| medio)?( r)?|(re)?venda( unit(ario)?| r)?|vl?r? (de )?(re)?venda( unit(ario)?)?|p venda|pr venda( unitario)?|pv|tabela( \d+)?)$/],
  ["quantidade", /^(qtde?( est| estoque| atual| disponivel)?|quant(idade)?( estoque)?|estoque( atual| fisico| final)?|saldo( atual| estoque)?|(qtd )?em estoque|disponivel|pecas)$/],
  ["codigo", /^(cod(igo)?( do produto| produto| ref)?|ref(erencia)?|sku|id)$/],
  ["produto", /^((id )?descricao( do produto| produto| do artigo)?|nome( do produto)?|produto|item|mercadoria|desc|artigo)$/],
  ["unidade", /^(un|und|unid|unidade)$/],
  ["categoria", /^(categoria|grupo|subgrupo|departamento|secao|linha|tipo|familia|classe)$/],
  ["marca", /^(marca|grife)$/],
  ["fornecedor", /^(fornecedor|fabricante)$/],
];
const NUMERICOS: Papel[] = ["quantidade", "custo", "custo_total", "venda", "venda_total", "vendidos"];
export const papelDe = (t: unknown): Papel | null => { const s = sem(t); if (!s || s.length > 40) return null; for (const [p, re] of NOMES) if (re.test(s)) return p; return null; };

/** Número como o sistema escreve: 1.234,56 · 1234.56 · R$ 1.234 · (12) negativo. Texto que não é número = null. */
export function numero(v: unknown): number | null {
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v ?? "").trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^(R\$\s*)?-/.test(s);
  s = s.replace(/[()R$\s]/g, "").replace(/^-/, "");
  if (!/^[\d.,]*\d$/.test(s)) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return isFinite(n) ? (neg ? -n : n) : null;
}
const r2 = (x: number) => Math.round(x * 100) / 100;

function dataIso(v: unknown): string {
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  const br = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
}
/** A data que o próprio relatório declara (emissão, "estoque em", "gerado em"); sem ela, a do nome do arquivo. */
export function dataDoRelatorio(topo: string[], nome: string, limite: string): { data: string; origem: "relatorio" | "nome" } | null {
  const vale = (d: string) => (d && d >= "2020-01-01" && d <= limite ? d : "");
  // Relatório de período com "Estoque final": a posição é a do último dia do período, não a do dia em que foi impresso.
  const per = topo.map((t) => /per[ií]odo\s*:?\s*[\d/]+\s*(?:à|a|até|-)\s*(\d{2}\/\d{2}\/\d{4})/i.exec(t)?.[1]).find(Boolean);
  if (per && vale(dataIso(per))) return { data: dataIso(per), origem: "relatorio" };
  const comPalavra = topo.filter((t) => /emiss|emit|existente|estoque em|gerad|impress|\bdata\b|posi[cç][aã]o em/i.test(t));
  for (const t of [...comPalavra, ...topo]) { const d = vale(dataIso(t)); if (d) return { data: d, origem: "relatorio" }; }
  const dmy = /(\d{2})-(\d{2})-(20\d{2})/.exec(nome);
  const n = /(20\d{2}-\d{2}-\d{2})/.exec(nome)?.[1] ?? (dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : "");
  return vale(n) ? { data: n, origem: "nome" } : null;
}
/** De qual estoque é o arquivo, quando a loja tem mais de um: o CNPJ ou, sem ele, o depósito escrito no cabeçalho. */
export const estoqueDe = (topo: string[]) => cnpjDe(topo) ?? (/(?:armazenador|dep[oó]sito|local de estoque)\s*:\s*([^:]{2,60}?)\s*$/i.exec(topo.find((l) => /(?:armazenador|dep[oó]sito|local de estoque)\s*:/i.test(l)) ?? "")?.[1].trim() || null);
export const cnpjDe = (topo: string[]) => /\d{2}\.?\d{3}\.?\d{3}\/\d{4}-?\d{2}/.exec(topo.join(" "))?.[0].replace(/\D/g, "") ?? null;

/** Relatório só de movimento (entradas e saídas de um período) não é posição do estoque: não troca a posição atual. */
export function ehMovimento(cabecalho: unknown[]) {
  const t = cabecalho.map(sem);
  return t.some((x) => /^saldo anterior|^saldoanterior/.test(x)) && t.some((x) => /entrada/.test(x)) && t.some((x) => /saida/.test(x));
}

const ehTotal = (t: string) => /^(total|totais|soma|total geral)\b/.test(sem(t));
const vazio = (): Registro => ({ produto: "", codigo: "", quantidade: 0, custo: null, venda: null, custo_total: null, venda_total: null, categoria: "", marca: "", fornecedor: "", ultima_entrada: "", vendidos: null, unidade: "" });
/** "Não classificado", "sem marca" e parecidos são campo vazio no sistema da loja, não uma categoria. */
const limpo = (s: string) => (/^(nao classificad[oa]|nao informad[oa]|sem (marca|grupo|categoria|fornecedor|linha)|n a|padrao)$/.test(sem(s)) ? "" : s.trim());
/** Unitário e total da linha se completam: o que o arquivo não traz sai da conta quantidade × unitário. */
function fechar(g: Registro): Registro {
  g.categoria = limpo(g.categoria); g.marca = limpo(g.marca); g.fornecedor = limpo(g.fornecedor);
  if (g.custo_total == null && g.custo != null) g.custo_total = g.custo * g.quantidade;
  if (g.venda_total == null && g.venda != null) g.venda_total = g.venda * g.quantidade;
  if (g.custo == null && g.custo_total != null && g.quantidade) g.custo = g.custo_total / g.quantidade;
  if (g.venda == null && g.venda_total != null && g.quantidade) g.venda = g.venda_total / g.quantidade;
  return g;
}

// ───── Planilha (xlsx, csv) ─────
export type ResultadoPlanilha = { aba: string; topo: string[]; colunas: Partial<Record<Papel, string>>; linhas_total: number; linhas_lidas: number; nao_explicadas: string[]; registros: Registro[]; total: Totais | null; movimento: boolean; total_zerado: boolean };
export function acharColunas(linhas: unknown[][]): { i: number; mapa: Partial<Record<Papel, number>> } | null {
  let melhor: { i: number; mapa: Partial<Record<Papel, number>>; n: number } | null = null;
  for (let i = 0; i < Math.min(40, linhas.length); i++) {
    const mapa: Partial<Record<Papel, number>> = {};
    (linhas[i] ?? []).forEach((c, j) => { const p = papelDe(c); if (p && p !== "outro" && mapa[p] == null) mapa[p] = j; });
    const n = Object.keys(mapa).length;
    if (mapa.quantidade != null && (mapa.produto != null || mapa.codigo != null || mapa.categoria != null) && n >= 3 && (!melhor || n > melhor.n)) melhor = { i, mapa, n };
  }
  return melhor && { i: melhor.i, mapa: melhor.mapa };
}
export function lerPlanilha(aba: string, linhas: unknown[][], dado?: { i: number; mapa: Partial<Record<Papel, number>> } | null): ResultadoPlanilha | null {
  const cab = dado ?? acharColunas(linhas);
  if (!cab) { const h = linhas.slice(0, 40).find((l) => ehMovimento(l ?? [])); return h ? { aba, topo: [], colunas: {}, linhas_total: linhas.length, linhas_lidas: 0, nao_explicadas: [], registros: [], total: null, movimento: true, total_zerado: false } : null; }
  const m = cab.mapa, cabecalho = linhas[cab.i] ?? [];
  const movimento = ehMovimento(cabecalho);
  const v = (r: unknown[], p: Papel) => (m[p] == null ? undefined : r[m[p]!]);
  const txt = (r: unknown[], p: Papel) => String(v(r, p) ?? "").trim();
  const registros: Registro[] = [], nao: string[] = [];
  let lidas = 0, cheias = 0, total: Totais | null = null, zerado = false;
  for (let i = cab.i + 1; i < linhas.length; i++) {
    const r = linhas[i] ?? [];
    if (!r.some((x) => String(x ?? "").trim())) continue;
    cheias++;
    const nome = txt(r, "produto"), cod = txt(r, "codigo"), cat = txt(r, "categoria");
    const bruto = v(r, "quantidade"), q = numero(bruto);
    if (ehTotal(nome) || ehTotal(cod) || ehTotal(cat) || ehTotal(String(r[0] ?? "")) || (!nome && !cod && !cat && q != null)) {
      const t = { produtos: null, pecas: q, custo: numero(v(r, "custo_total")), venda: numero(v(r, "venda_total")) };
      // Linha de total que o sistema exporta zerada não serve de prova.
      if ((t.pecas ?? 0) === 0 && !t.custo && !t.venda) zerado = true; else total = t;
      lidas++; continue;
    }
    if (!nome && !cod && !cat) { if (q != null) nao.push(`linha ${i + 1}`); else lidas++; continue; }
    // Quantidade em branco = produto cadastrado sem saldo. Texto no lugar do número = linha não explicada.
    if (q == null && String(bruto ?? "").trim()) { nao.push(`linha ${i + 1}`); continue; }
    lidas++;
    registros.push(fechar({ ...vazio(), produto: nome || cod || [cat, String(r[(m.categoria ?? 0) + 1] ?? "")].filter(Boolean).join(" · "), codigo: cod, quantidade: q ?? 0, custo: numero(v(r, "custo")), venda: numero(v(r, "venda")),
      custo_total: q == null ? null : numero(v(r, "custo_total")), venda_total: q == null ? null : numero(v(r, "venda_total")), categoria: cat, marca: txt(r, "marca"), fornecedor: txt(r, "fornecedor"), ultima_entrada: dataIso(v(r, "ultima_entrada")),
      vendidos: m.vendidos == null ? null : numero(v(r, "vendidos")) ?? 0, unidade: txt(r, "unidade") }));
  }
  return { aba, topo: linhas.slice(0, cab.i).map((r) => (r ?? []).join(" ").trim()).filter(Boolean), colunas: Object.fromEntries(Object.entries(m).map(([p, j]) => [p, String(cabecalho[j as number] ?? "").trim()])), linhas_total: cheias, linhas_lidas: lidas, nao_explicadas: nao, registros, total, movimento, total_zerado: zerado };
}

// ───── PDF: cada coluna é lida pela posição na página ─────
type Coluna = { papel: Papel; x: number; r: number; nome: string };
export type EstadoPdf = { colunas: Coluna[] | null; detalheCategoria: number | null; topo: string[]; categoria: string; marca: string; titulo: string; tituloFornecedor: boolean; ultimo: { produto: string; codigo: string } | null; total: Totais; soma: number; produtos: number; variacoes: number; vendaEhCustoTotal: boolean | null; nao: string[]; linhas: number; explicadas: number };
export const estadoInicial = (): EstadoPdf => ({ colunas: null, detalheCategoria: null, topo: [], categoria: "", marca: "", titulo: "", tituloFornecedor: false, ultimo: null, total: { produtos: null, pecas: null, custo: null, venda: null }, soma: 0, produtos: 0, variacoes: 0, vendaEhCustoTotal: null, nao: [], linhas: 0, explicadas: 0 });

/** Junta os pedaços de texto da página em linhas (mesma altura, com folga de 2,6 pontos), da esquerda para a direita. */
export function linhasDaPagina(pagina: number, itens: { str?: string; transform?: number[]; width?: number }[]): LinhaPos[] {
  const it = itens.filter((i) => i.str?.trim() && i.transform).map((i) => ({ x: i.transform![4], r: i.transform![4] + (i.width ?? 0), y: i.transform![5], s: i.str!.trim() })).sort((a, b) => b.y - a.y);
  const L: LinhaPos[] = [];
  for (const i of it) {
    let c = L[L.length - 1];
    if (!c || c.y - i.y > 2.6) L.push(c = { pagina, y: i.y, it: [] });
    c.it.push({ x: i.x, r: i.r, s: i.s });
  }
  for (const l of L) l.it.sort((a, b) => a.x - b.x);
  return L;
}

const texto = (l: LinhaPos) => l.it.map((i) => i.s).join(" ");

/** Título de coluna escrito em duas ou três linhas ("Pr Venda" / "Total", "Total R$" / "(Preço de custo)"): junta o que está na
 *  mesma altura da folha e na mesma coluna. Só muda a coluna quando o nome inteiro é conhecido. */
function juntarTitulo(cols: Coluna[], l: LinhaPos, acima?: LinhaPos, abaixo?: LinhaPos) {
  const vizinha = (v?: LinhaPos) => (v && v.pagina === l.pagina && Math.abs(v.y - l.y) <= 16 && !v.it.some((i) => /\d/.test(i.s)) ? v.it : []);
  const cima = vizinha(acima), baixo = vizinha(abaixo);
  const cruza = (a: { x: number; r: number }, b: { x: number; r: number }) => Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0;
  const papelDeTudo = (...s: string[]) => papelDe(s.join(" ").replace(/R\$/g, " "));
  const usados = new Set<Item>();
  for (const c of cols) {
    const a = cima.find((i) => cruza(i, c)), b = baixo.find((i) => cruza(i, c));
    for (const i of [a, b]) if (i) usados.add(i);
    if (!a && !b) continue;
    const p = papelDeTudo(a?.s ?? "", c.nome, b?.s ?? "");
    if (p) { c.papel = p; c.nome = [a?.s, c.nome, b?.s].filter(Boolean).join(" "); }
  }
  for (const a of cima) {
    const b = baixo.find((i) => cruza(i, a));
    if (usados.has(a) || !b || usados.has(b)) continue;
    const p = papelDeTudo(a.s, b.s);
    if (p) cols.push({ papel: p, x: Math.min(a.x, b.x), r: Math.max(a.r, b.r), nome: `${a.s} ${b.s}` });
  }
  cols.sort((a, b) => a.x - b.x);
}

function cabecalhoPdf(l: LinhaPos, topo: string, acima?: LinhaPos, abaixo?: LinhaPos): Coluna[] | null {
  const cel: Item[] = [];
  for (const i of l.it) {
    const a = cel[cel.length - 1];
    if (a && i.x - a.r <= 6 && !papelDe(i.s)) { a.s += ` ${i.s}`; a.r = i.r; } else cel.push({ ...i });
  }
  // "Unitário" e "Total" sozinhos: o relatório diz no alto qual tabela usou (ex.: "Tabela: CUSTO").
  const base = /tabela\s*:?\s*custo/i.test(topo) ? "custo" : /tabela\s*:?\s*venda/i.test(topo) ? "venda" : null;
  const cols = cel.map((c): Coluna => {
    const s = sem(c.s);
    const p: Papel = papelDe(c.s) ?? (base && /^(valor )?(unit|unitario)$/.test(s) ? base : base && s === "total" ? `${base}_total` as Papel : "outro");
    return { papel: p, x: c.x, r: c.r, nome: c.s };
  });
  juntarTitulo(cols, l, acima, abaixo);
  const tem = (p: Papel) => cols.some((c) => c.papel === p);
  if (cols.length < 3 || !tem("quantidade") || !(tem("produto") || tem("codigo"))) return null;
  // Papel repetido (dois "Estoque"): vale o primeiro.
  const vistos = new Set<Papel>();
  return cols.map((c) => { if (c.papel === "outro") return c; if (vistos.has(c.papel)) return { ...c, papel: "outro" as Papel }; vistos.add(c.papel); return c; });
}

/** Coluna de cada pedaço: a mais perto na horizontal. Texto nunca cai em coluna de número. */
function porColuna(l: LinhaPos, cols: Coluna[]) {
  const m = new Map<Coluna, Item[]>();
  const it = l.it.flatMap((i) => { // "POLIAMIDA 42,4000" num pedaço só: o número do fim é da coluna de número
    const k = i.s.lastIndexOf(" ");
    if (k < 0 || /R\$/.test(i.s) || numero(i.s.slice(k + 1)) == null) return [i];
    const alvo = cols.find((c) => NUMERICOS.includes(c.papel) && Math.abs(c.r - i.r) <= 3 && i.x < c.x - 15);
    return alvo ? [{ x: i.x, r: alvo.x - 1, s: i.s.slice(0, k) }, { x: alvo.x, r: i.r, s: i.s.slice(k + 1) }] : [i];
  });
  for (const i of it) {
    const ehNum = numero(i.s) != null;
    let alvo: Coluna | null = null, d = Infinity;
    for (const c of cols) {
      if (!ehNum && NUMERICOS.includes(c.papel)) continue;
      const dist = Math.max(0, c.x - i.r, i.x - c.r) + Math.min(Math.abs(c.r - i.r), Math.abs(c.x - i.x)) / 1000;
      if (dist < d) { d = dist; alvo = c; }
    }
    if (alvo) (m.get(alvo) ?? m.set(alvo, []).get(alvo)!).push(i);
  }
  const de = (p: Papel) => { const c = cols.find((x) => x.papel === p); return c ? m.get(c) ?? [] : []; };
  return { txt: (p: Papel) => de(p).map((i) => i.s).join(" ").trim(), num: (p: Papel) => { const v = de(p).map((i) => numero(i.s)).filter((x) => x != null); return v.length ? v[v.length - 1] as number : null; }, tem: (p: Papel) => cols.some((c) => c.papel === p) };
}

const RODAPE = /p[aá]gina\s*:?\s*\d+|p[aá]g\.?\s*:?\s*\d+|folha\.?\s*:|https?:\/\/|transporte/i;

/** Lê uma faixa de páginas a partir do estado da faixa anterior. Devolve os produtos e o estado novo. */
export function lerFaixaPdf(linhas: LinhaPos[], e: EstadoPdf): Registro[] {
  const saida: (Registro & { _l: LinhaPos })[] = [];
  const soltas: LinhaPos[] = [];
  for (let k = 0; k < linhas.length; k++) {
    const l = linhas[k], t = texto(l);
    e.linhas++;
    const cab = cabecalhoPdf(l, e.topo.join(" "), linhas[k - 1], linhas[k + 1]);
    if (cab) {
      e.colunas = cab; e.explicadas++;
      // Segunda linha do título ("nome / marca · categoria · cód. barras"): diz onde está a categoria na linha de detalhe.
      const prox = linhas[k + 1] ? texto(linhas[k + 1]) : "";
      const i = prox.split("·").findIndex((x) => sem(x) === "categoria");
      if (i >= 0) e.detalheCategoria = i;
      continue;
    }
    if (e.topo.length < 25 && (!e.colunas || l.pagina === 1)) e.topo.push(t);
    const grupo = /^(grupo|categoria|departamento|se[cç][aã]o|marca|fornecedor)\s*\.*\s*:\s*(.+)$/i.exec(t);
    if (grupo && l.it.length <= 6 && !/total/i.test(t)) {
      const nome = grupo[2].replace(/^\d+\s*-\s*/, "").trim();
      if (!/^tod[oa]s\b/i.test(nome)) { if (/^(marca|fornecedor)/i.test(grupo[1])) e.marca = nome; else e.categoria = nome; }
      e.explicadas++; continue;
    }
    if (!e.colunas) { e.explicadas++; continue; }
    const c = porColuna(l, e.colunas);
    const q = c.num("quantidade");
    // Totais do próprio relatório: a prova da soma.
    const rotulo = sem(t);
    // Linha com código e quantidade é produto, mesmo que o nome tenha a palavra "total" ou "transporte".
    const ehProduto = q != null && /\d/.test(c.txt("codigo")) && !/:/.test(c.txt("codigo"));
    if (!ehProduto && /\btota(l|is)\b|saldo estoque|quantidade de produtos/.test(rotulo)) {
      e.explicadas++;
      if (/\bgrupo\b|subtotal|sub total/.test(rotulo)) continue;
      const nums = l.it.flatMap((i) => numero(i.s) != null ? [numero(i.s)!] : (/:\s*(R\$\s*)?-?[\d.,]+$/.test(i.s) ? [numero(i.s.split(":").pop())!] : [])).filter((x) => x != null);
      const ult = nums[nums.length - 1];
      if (ult == null) continue;
      if (/listados|quantidade de produtos/.test(rotulo)) e.total.produtos = ult;
      else if (/tabela/.test(rotulo)) { if (/estoque/.test(rotulo)) e.total.venda = ult; }
      else if (/saldo estoque/.test(rotulo)) e.total.pecas = ult;
      else if (/custo/.test(rotulo)) e.total.custo = ult;
      else if (/venda/.test(rotulo)) e.total.venda = ult;
      else {
        if (/registros/.test(rotulo)) e.total.produtos = nums[0];
        if (q != null) e.total.pecas = q;
        const cu = c.num(c.tem("custo_total") ? "custo_total" : "custo"), ve = c.num(c.tem("venda_total") ? "venda_total" : "venda");
        if (cu != null) e.total.custo = cu;
        if (ve != null) e.total.venda = ve;
      }
      continue;
    }
    if (!ehProduto && RODAPE.test(t)) { e.explicadas++; continue; }
    if (q == null) {
      e.explicadas++;
      // Linha de detalhe do produto de cima (marca · categoria · código de barras).
      const ultimo = saida[saida.length - 1];
      if (e.detalheCategoria != null && ultimo && t.includes("·")) {
        const det = c.txt("produto").split("·").map((x) => x.trim());
        if (det[e.detalheCategoria] && !ultimo.categoria) ultimo.categoria = det[e.detalheCategoria];
        const nome = `${ultimo.produto} ${det[0] ?? ""}`.split("/").map((x) => x.trim());
        // "nome / marca - ref. / cor / tamanho": a marca é a parte antes de cor e tamanho; cortada no papel ("...") fica sem marca.
        if (nome.length >= 4 && !/\.\.\.|…/.test(ultimo.produto)) ultimo.marca = nome[nome.length - 3].replace(/\s*-?\s*\S*\d\S*$/, "").replace(/^-\s*/, "").trim();
        continue;
      }
      // Título de grupo no meio da lista: texto sozinho, alinhado com a coluna do código.
      const cod = e.colunas.find((x) => x.papel === "codigo");
      if (cod && Math.abs(l.it[0].x - cod.x) < 2 && !l.it.some((i) => numero(i.s) != null) && t.length < 60) { if (/fornecedor/i.test(t)) e.tituloFornecedor = true; e.titulo = /^sem fornecedor$/i.test(t.trim()) ? "" : t; }
      else soltas.push(l);
      continue;
    }
    const codigo = c.txt("codigo");
    let produto = c.txt("produto");
    if (c.tem("codigo") && !codigo) {
      // Sem código embaixo de um produto: é a grade dele (cor, tamanho); o produto já trouxe a soma.
      if (e.ultimo) { e.variacoes++; e.explicadas++; } else e.nao.push(`página ${l.pagina}: ${t.slice(0, 80)}`);
      continue;
    }
    if (!c.tem("codigo") && !produto) {
      // Linha só de números igual à soma até aqui: é o total sem rótulo. Senão, é mais um tamanho do produto de cima.
      if (e.produtos > 5 && Math.abs(q - e.soma) < 0.01) { e.total.pecas = q; e.explicadas++; continue; }
      if (!e.ultimo) { e.nao.push(`página ${l.pagina}: ${t.slice(0, 80)}`); continue; }
      produto = e.ultimo.produto;
    }
    const g = { ...vazio(), produto, codigo, quantidade: q, custo: c.num("custo"), venda: c.num("venda"), custo_total: c.num("custo_total"), venda_total: c.num("venda_total"), vendidos: c.num("vendidos"), unidade: c.txt("unidade"),
      categoria: c.txt("categoria") || e.categoria, marca: c.txt("marca") || e.marca, fornecedor: c.txt("fornecedor") || (e.tituloFornecedor ? e.titulo : ""), ultima_entrada: dataIso(c.txt("ultima_entrada")), _l: l };
    // Nome comprido que invade a coluna da unidade ("5% ELASTANO MT"): a unidade é a última palavra; o resto é do nome.
    const invadiu = /^(.+)\s(mts?|kgs?|unid?|un|pcs?|p[çc]|par|cx|rl|m|g)\.?$/i.exec(g.unidade);
    if (invadiu) { g.produto = `${g.produto} ${invadiu[1]}`.trim(); g.unidade = invadiu[2].toUpperCase(); }
    e.ultimo = { produto: g.produto, codigo: g.codigo }; e.soma += q; e.produtos++; e.explicadas++;
    saida.push(g);
  }
  // Nome que quebrou em duas linhas: fica acima e abaixo da linha dos números.
  for (const g of saida) if (!g.produto) {
    const perto = soltas.filter((s) => s.pagina === g._l.pagina && Math.abs(s.y - g._l.y) <= 9);
    g.produto = perto.map(texto).join(" ").trim() || g.codigo;
  }
  // A coluna diz "Venda", mas a conta prova que é quantidade × custo: vale a conta (o título do sistema está trocado).
  if (e.vendaEhCustoTotal == null) {
    const t = saida.filter((g) => Math.abs(g.quantidade) > 1 && g.custo && g.venda != null);
    if (t.length >= 10) e.vendaEhCustoTotal = t.filter((g) => Math.abs(g.venda! - g.custo! * g.quantidade) < 0.02 * Math.max(1, Math.abs(g.quantidade))).length >= 0.95 * t.length;
  }
  if (e.vendaEhCustoTotal && e.total.venda != null && e.total.custo == null) { e.total.custo = e.total.venda; e.total.venda = null; }
  return saida.map(({ _l, ...g }) => { if (e.vendaEhCustoTotal) { g.custo_total = g.venda; g.venda = null; } return fechar(g); });
}

// ───── Prova e totais (valem para todo tipo de arquivo) ─────
export type Somas = { linhas: number; pecas: number; custo: number | null; venda: number | null; negativas: number; pecas_pos: number; custo_pos: number | null; venda_pos: number | null };
export function somar(rs: Registro[], s: Somas = { linhas: 0, pecas: 0, custo: null, venda: null, negativas: 0, pecas_pos: 0, custo_pos: null, venda_pos: null }): Somas {
  for (const g of rs) {
    s.linhas++; s.pecas += g.quantidade;
    if (g.custo_total != null) s.custo = (s.custo ?? 0) + g.custo_total;
    if (g.venda_total != null) s.venda = (s.venda ?? 0) + g.venda_total;
    if (g.quantidade < 0) s.negativas++;
    else { s.pecas_pos += g.quantidade; if (g.custo_total != null) s.custo_pos = (s.custo_pos ?? 0) + g.custo_total; if (g.venda_total != null) s.venda_pos = (s.venda_pos ?? 0) + g.venda_total; }
  }
  return s;
}
export type Prova = { completa: boolean; pecas: number; custo: number | null; venda: number | null; soma_custo: number | null; soma_venda: number | null; negativos: "abatem" | "fora"; motivos: string[] };
/** Total oficial = o do arquivo, quando ele traz; a soma das linhas é a prova (folga de arredondamento: 1 centavo por produto). */
export function provar(s: Somas, total: Totais | null, unidades: { nome: string; total: number; lidas: number }, nao: number): Prova {
  const motivos: string[] = [];
  if (unidades.lidas < unidades.total) motivos.push(`faltam ${unidades.total - unidades.lidas} de ${unidades.total} ${unidades.nome}`);
  if (nao > 0) motivos.push(`${nao} ${nao === 1 ? "linha não foi entendida" : "linhas não foram entendidas"}`);
  if (!s.linhas) motivos.push("nenhum produto encontrado");
  // PDF não tem células: sem o total do próprio arquivo não há como provar a soma.
  else if (unidades.nome === "páginas" && ![total?.pecas, total?.custo, total?.venda].some((x) => x != null)) motivos.push("o arquivo não traz total para conferir a soma");
  const folga = Math.max(0.02, s.linhas * 0.01), perto = (a: number | null, b: number | null | undefined, f: number) => a == null || b == null || Math.abs(a - b) <= f;
  const bate = (p: number, c: number | null, v: number | null) => perto(p, total?.pecas, 0.01) && perto(c, total?.custo, folga) && perto(v, total?.venda, folga);
  const comTotal = !!total && [total.pecas, total.custo, total.venda].some((x) => x != null);
  // Estoque negativo: o total do arquivo diz se o sistema abate; sem total, fica fora da soma (furo não é estoque).
  const abate = comTotal && s.negativas > 0 && bate(s.pecas, s.custo, s.venda) || !s.negativas;
  const [p, c, v] = abate ? [s.pecas, s.custo, s.venda] : [s.pecas_pos, s.custo_pos, s.venda_pos];
  if (comTotal && !bate(p, c, v)) motivos.push(`a soma das linhas não fecha com o total do arquivo (${[total!.pecas != null ? `peças ${r2(p)} × ${total!.pecas}` : "", total!.custo != null && c != null ? `custo ${r2(c)} × ${total!.custo}` : "", total!.venda != null && v != null ? `venda ${r2(v)} × ${total!.venda}` : ""].filter(Boolean).join("; ")})`);
  if (total?.produtos != null && total.produtos !== s.linhas) motivos.push(`${s.linhas} produtos lidos de ${total.produtos}`);
  return { completa: !motivos.length, pecas: r2(total?.pecas ?? p), custo: c == null ? null : r2(total?.custo ?? c), venda: v == null ? null : r2(total?.venda ?? v), soma_custo: c == null ? null : r2(c), soma_venda: v == null ? null : r2(v), negativos: abate ? "abatem" : "fora", motivos };
}
