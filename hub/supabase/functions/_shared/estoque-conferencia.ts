// Conferência do Diagnóstico do estoque: todo número e todo item citado no texto precisa existir no resumo calculado.
// O que não existir fica anotado para a equipe ver; nada é refeito sozinho.

const sem = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Todos os números do resumo (valores, peças, percentuais). */
export function numerosDe(x: unknown, saida: number[] = []): number[] {
  if (typeof x === "number" && Number.isFinite(x)) saida.push(Math.abs(x));
  else if (Array.isArray(x)) x.forEach((y) => numerosDe(y, saida));
  else if (x && typeof x === "object") Object.values(x).forEach((y) => numerosDe(y, saida));
  return saida;
}
/** Todos os textos (nomes de produto, categoria, marca, fornecedor). */
export function textosDe(x: unknown, saida: string[] = []): string[] {
  if (typeof x === "string") saida.push(x);
  else if (Array.isArray(x)) x.forEach((y) => textosDe(y, saida));
  else if (x && typeof x === "object") Object.values(x).forEach((y) => textosDe(y, saida));
  return saida;
}

export type Citado = { texto: string; valor: number; passo: number };
/** Os números citados: R$, %, peças, produtos e as unidades de medida. */
export function citados(texto: string): Citado[] {
  const achados: Citado[] = [];
  const NUM = "(\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:,(\\d+))?";
  const ler = (re: RegExp) => {
    for (const m of texto.matchAll(re)) {
      const mult = /^milh/i.test(m[3] ?? "") ? 1e6 : /^mil/i.test(m[3] ?? "") ? 1e3 : 1;
      achados.push({ texto: m[0].trim(), valor: Number(`${m[1].replace(/\./g, "")}.${m[2] ?? "0"}`) * mult, passo: mult / 10 ** (m[2]?.length ?? 0) });
    }
  };
  ler(new RegExp(`R\\$\\s*${NUM}(?:\\s*(milhão|milhões|mil)(?![\\p{L}]))?`, "giu"));
  ler(new RegExp(`(?<![\\d.,])${NUM}\\s*%`, "gu"));
  ler(new RegExp(`(?<![\\d.,])${NUM}\\s*(?:mil\\s+)?(?:peças?|pecas?|produtos?|itens|metros?|quilos?|kg|mt|pc|un|unidades?)(?![\\p{L}])`, "giu"));
  return achados;
}

/** Guarda os nomes do resumo fora do texto enquanto fn mexe nele: "95% POLIESTER" no nome do tecido não é número da análise. */
function semOsNomes(texto: string, resumo: unknown, fn: (t: string) => string): string {
  const nomes = [...new Set(textosDe(resumo))].filter((n) => /\d/.test(n) && n.length >= 4 && !/^\d{4}-\d{2}-\d{2}$/.test(n)).sort((a, b) => b.length - a.length);
  const guardados: string[] = [];
  let t = texto;
  for (const n of nomes) t = t.replaceAll(n, () => `\uE000${String.fromCharCode(0xe100 + guardados.push(n))}\uE001`);
  return fn(t).replace(/\uE000(.)\uE001/g, (_, c: string) => guardados[c.charCodeAt(0) - 0xe101]);
}
/** Datas e números do texto no formato brasileiro: 96.3% vira 96,3%; 25113.353 MT vira 25.113,353 MT; 2026-11-10 vira 10/11/2026. */
export function emPortugues(texto: string, resumo: unknown): string {
  const milhar = (n: string) => n.replace(/\B(?=(\d{3})+$)/g, ".");
  return semOsNomes(texto, resumo, (t) => t
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1")
    .replace(/(?<![\d.,/])(\d+)\.(\d{1,2})(?![\d.,]*\d)/g, (_, a: string, b: string) => `${milhar(a)},${b}`)
    .replace(/(?<![\d.,/])(\d{4,})\.(\d+)(?![\d.,]*\d)/g, (_, a: string, b: string) => `${milhar(a)},${b}`)
    .replace(/(?<![\d.,/])(\d{4,})(?=\s+(?:peças?|produtos?|itens|MT|KG|PC|UN)(?![\p{L}]))/gu, (_, a: string) => milhar(a)));
}

/** O que o texto diz e o resumo não tem. */
export function naoConferidos(bruto: string, resumo: unknown): string[] {
  const nums = numerosDe(resumo);
  let texto = "";
  semOsNomes(bruto, resumo, (t) => (texto = t));
  return [...new Set(citados(texto).filter((c) => !nums.some((n) => Math.abs(n - c.valor) < c.passo + 1e-9)).map((c) => c.texto))];
}
/** Itens citados que não estão no resumo (nome exato, sem acento e sem diferença de maiúscula). */
export function itensDesconhecidos(itens: string[], resumo: unknown): string[] {
  const nomes = new Set(textosDe(resumo).map(sem));
  // "Peças de 181 a 365 dias": a faixa de idade é do resumo, só vem com "peças" na frente.
  const faixa = (i: string) => nomes.has((/^(?:pecas|itens|produtos)(?: com| de)? (.+? dias|mais de 1 ano|sem data)(?: desde a (?:ultima )?entrada)?$/.exec(sem(i))?.[1]) ?? "");
  return [...new Set(itens.filter((i) => i.trim() && !nomes.has(sem(i)) && !faixa(i)))];
}

/** Sem histórico de vendas que feche, nenhuma frase pode dar número de "parado" ou "encalhado" (nem "dinheiro parado em..."). Devolve as frases que dão. */
export function paradoSemBase(texto: string): string[] {
  return texto.split(/(?<=[.!?])\s+|\n+/).filter((f) => /\b(parad[oa]s?|encalhad[oa]s?)\b/i.test(f) && /\d/.test(f.replace(/[\d.]+ itens com saldo negativo|o Hub só tem \d+ dias? de vendas/gi, "")) && !/(^|\s)(não|sem)\s/i.test(f));
}
