// Fotos de uma vez no carrossel: em que lugar cada foto entra. Conta pura, com teste (carrossel-lote.test.ts).
export type EstadoDaFoto = "sua" | "exemplo" | "vazia" | "fora";
export type LugarDeFoto = { chave: string; rotulo: string; estado: EstadoDaFoto; /** Peça solta, recortada (bolsa, calçado). */ peca?: boolean };

/** O cenário que repete a foto da capa: acompanha a capa, a loja não escolhe de novo. */
export const repeteACapa = (l: { rotulo: string }) => /a mesma da capa/i.test(l.rotulo);
/** Lugar que recebe foto na subida de várias. Ficam de fora o fundo (já vem na cor da marca), a logo, a foto de perfil,
 *  a peça recortada (cada uma tem o seu lugar certo) e o que a loja tirou do card. */
export const entraNoLote = (l: LugarDeFoto) =>
  l.estado !== "fora" && !l.peca && !repeteACapa(l) && l.chave !== "fundo" && !/^(logo|av|fotocli)$/.test(l.chave) && !/^fundo\b/i.test(l.rotulo);

export type Destino = { slide: number; chave: string; rotulo: string };
/** Os lugares, na ordem dos slides: primeiro os que ainda não têm foto da loja; com todos preenchidos, recomeça do primeiro. */
export function destinos(slides: { fotos: LugarDeFoto[] }[]): { livres: Destino[]; todos: Destino[] } {
  const l = slides.flatMap((s, slide) => s.fotos.filter(entraNoLote).map((f) => ({ slide, chave: f.chave, rotulo: f.rotulo, estado: f.estado })));
  const limpo = (x: typeof l) => x.map(({ slide, chave, rotulo }) => ({ slide, chave, rotulo }));
  return { livres: limpo(l.filter((f) => f.estado !== "sua")), todos: limpo(l) };
}

type Mapa = Record<string, string>;
/** Só o que a loja mudou em cima do modelo (null = tirou): o rascunho fica leve e acompanha o modelo se a equipe ajustar. */
export function diferenca(base: Mapa, v: Mapa): Record<string, string | null> {
  const d: Record<string, string | null> = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(v)])) if (v[k] !== base[k]) d[k] = v[k] ?? null;
  return d;
}
export function comDiferenca(base: Mapa, d: Record<string, string | null>): Mapa {
  const v = { ...base };
  for (const [k, x] of Object.entries(d)) if (x === null) delete v[k]; else v[k] = x;
  return v;
}
