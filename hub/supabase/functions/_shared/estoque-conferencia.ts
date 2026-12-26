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
  ler(new RegExp(`(?<![\\d.,])${NUM}\\s*(?:mil\\s+)?(?:peças?|pecas?|produtos?|itens|metros?|quilos?|kg|unidades?)(?![\\p{L}])`, "giu"));
  return achados;
}

/** O que o texto diz e o resumo não tem. */
export function naoConferidos(texto: string, resumo: unknown): string[] {
  const nums = numerosDe(resumo);
  return [...new Set(citados(texto).filter((c) => !nums.some((n) => Math.abs(n - c.valor) < c.passo + 1e-9)).map((c) => c.texto))];
}
/** Itens citados que não estão no resumo (nome exato, sem acento e sem diferença de maiúscula). */
export function itensDesconhecidos(itens: string[], resumo: unknown): string[] {
  const nomes = new Set(textosDe(resumo).map(sem));
  return [...new Set(itens.filter((i) => i.trim() && !nomes.has(sem(i))))];
}
