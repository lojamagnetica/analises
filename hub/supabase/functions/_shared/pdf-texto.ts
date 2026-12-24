// Texto do PDF por código (regra 1): as palavras de cada página são juntadas em linhas pela altura (y) e ordenadas
// da esquerda para a direita. Sem modelo: o que o PDF tem de texto, o script lê.
import { getDocumentProxy } from "npm:unpdf@1.9.1";

export type LinhaPdf = { pagina: number; texto: string; partes: string[] };

/** As linhas levam junto quantas páginas o PDF tem (paginas) e quantas foram lidas (lidas), para a nota dizer "X de Y". */
export async function linhasDoPdf(buf: Uint8Array, maxPaginas = 2000): Promise<LinhaPdf[] & { paginas?: number; lidas?: number }> {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const linhas: LinhaPdf[] & { paginas?: number; lidas?: number } = [];
  linhas.paginas = pdf.numPages;
  linhas.lidas = Math.min(pdf.numPages, maxPaginas);
  for (let p = 1; p <= Math.min(pdf.numPages, maxPaginas); p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const porY = new Map<number, { x: number; s: string }[]>();
    for (const it of tc.items as { str: string; transform: number[] }[]) {
      if (!it.str?.trim()) continue;
      const y = Math.round(it.transform[5] / 2) * 2; // tolerância de 2 pontos na mesma linha
      (porY.get(y) ?? porY.set(y, []).get(y)!).push({ x: it.transform[4], s: it.str.trim() });
    }
    for (const y of [...porY.keys()].sort((a, b) => b - a)) {
      const partes = porY.get(y)!.sort((a, b) => a.x - b.x).map((x) => x.s);
      linhas.push({ pagina: p, texto: partes.join(" "), partes });
    }
  }
  return linhas;
}
