// Paleta única da marca (aprovada pela Camilla em 22/12/2026). Contas puras, sem banco (entram no teste).
// A paleta oficial do kit (loja_marca_kit.cores) é a ÚNICA cor editável. Os 4 papéis que as peças usam
// (fundo, apoio, destaque, texto) apontam para cores da paleta: a loja escolhe qual cor faz cada papel; sem escolha,
// vale a regra: fundo = a mais clara, texto = a mais escura, apoio = a segunda mais clara, destaque = a de tom
// mais forte entre as do meio. identidade.cores é só o resultado disso, gravado junto (nunca editado à parte).

export type Papel = "fundo" | "apoio" | "destaque" | "texto";
export const PAPEIS: { id: Papel; nome: string }[] = [
  { id: "fundo", nome: "Fundo" }, { id: "apoio", nome: "Apoio" }, { id: "destaque", nome: "Destaque" }, { id: "texto", nome: "Texto" },
];
export type CorDaPaleta = { nome: string; hex: string; papel?: Papel | null };
export type CoresPorPapel = Record<Papel, string>;

const rgb = (hex: string) => {
  const h = hex.replace("#", "").trim();
  const c = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.padEnd(6, "0").slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) || 0);
};
/** Claridade (0 a 1) e força do tom (saturação, 0 a 1). */
export const luz = (hex: string) => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
export const forca = (hex: string) => { const [r, g, b] = rgb(hex); return (Math.max(r, g, b) - Math.min(r, g, b)) / 255; };
export const hexValido = (hex: string) => /^#[0-9a-f]{6}$/i.test(hex.trim());

/** Completa os papéis que ninguém escolheu, pela regra; os escolhidos ficam. Cada cor faz no máximo um papel. */
export function comPapeis(paleta: CorDaPaleta[]): CorDaPaleta[] {
  const lista = paleta.filter((c) => hexValido(c.hex)).map((c) => ({ ...c, hex: c.hex.toUpperCase() }));
  const tem = (p: Papel) => lista.some((c) => c.papel === p);
  const livres = () => lista.filter((c) => !c.papel);
  const dar = (p: Papel, escolher: (l: CorDaPaleta[]) => CorDaPaleta | undefined) => { if (!tem(p)) { const c = escolher(livres()); if (c) c.papel = p; } };
  const porLuz = (l: CorDaPaleta[]) => [...l].sort((a, b) => luz(b.hex) - luz(a.hex));
  dar("fundo", (l) => porLuz(l)[0]);
  dar("texto", (l) => porLuz(l).at(-1));
  dar("apoio", (l) => porLuz(l)[0]);
  // "Do meio": nem quase branca nem quase preta; sem nenhuma assim, qualquer uma das que sobraram.
  dar("destaque", (l) => { const meio = l.filter((c) => luz(c.hex) > 0.2 && luz(c.hex) < 0.8); return [...(meio.length ? meio : l)].sort((a, b) => forca(b.hex) - forca(a.hex))[0]; });
  return lista;
}

/** As cores de cada papel, lidas da paleta (o que o Montador, as capas e as peças usam). Sem cor: null. */
export function coresDosPapeis(paleta: CorDaPaleta[]): CoresPorPapel | null {
  const p = comPapeis(paleta);
  const de = (x: Papel) => p.find((c) => c.papel === x)?.hex;
  const fundo = de("fundo"), texto = de("texto");
  if (!fundo || !texto) return null;
  const apoio = de("apoio") ?? fundo;
  return { fundo, apoio, destaque: de("destaque") ?? apoio, texto };
}

/** Migração (loja sem paleta, só com as 4 cores antigas): as 4 viram a paleta, cada uma no seu papel. */
export function paletaDasCoresAntigas(c: Partial<CoresPorPapel> | null | undefined): CorDaPaleta[] {
  return PAPEIS.filter((x) => c?.[x.id] && hexValido(c[x.id]!)).map((x) => ({ nome: x.nome, hex: c![x.id]!.toUpperCase(), papel: x.id }));
}
