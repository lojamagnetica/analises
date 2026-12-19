// Número digitado à mão no formato brasileiro: ponto no milhar, vírgula nos centavos (ex.: 416.594,94).
// O que não segue o formato é ambíguo ("416.59494", "1.2"): o Hub pede confirmação em vez de adivinhar.

const FORMATOS = [
  /^\d+$/, // 1576
  /^\d{1,3}(\.\d{3})+$/, // 1.576 · 392.566
  /^\d+,\d+$/, // 249,09
  /^\d{1,3}(\.\d{3})+,\d+$/, // 392.566,94
];

const limpar = (v: string) => v.trim().replace(/[R$\s]/g, "").replace(/^-/, "");

/** O texto segue o formato brasileiro (ou está vazio)? */
export function formatoBR(v: string): boolean {
  const t = limpar(v);
  return !t || FORMATOS.some((f) => f.test(t));
}

/** Lê o número só se estiver no formato brasileiro; ambíguo ou inválido devolve null (não adivinha). */
export function numeroBR(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = limpar(v);
  if (!t || !formatoBR(t)) return null;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? (v.trim().startsWith("-") ? -n : n) : null;
}

/** Como o Hub leria o texto fora do formato (ponto como decimal), para a pessoa confirmar ou corrigir. */
export function leituraProvavel(v: string): number | null {
  const t = limpar(v);
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : null;
}

/** Escreve o número no formato brasileiro (o que fica gravado depois de confirmado). */
export const escreverBR = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 6 });
