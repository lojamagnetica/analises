// Montador com IA: confere o que a IA devolveu antes de virar slide. Conta pura, com teste (montador-ia-calculo.test.ts).
type Campo = { chave: string; rotulo: string; tipo: string; valor: string };
export type ModeloIA = { id: string; nome: string; campos: Campo[] };
export type RespostaIA = {
  slides: { modelo: string; fotos: { foto: number; x: number; y: number }[]; textos: { chave: string; valor: string }[] }[];
  legenda: string; aviso: string;
};
/** O slide montado: `fotos` diz qual foto (a partir de 0) entra em cada lugar. */
export type Montado = { modeloId: string; textos: Record<string, string>; fotos: Record<string, { foto: number; ajuste: string }> };

const pct = (n: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 50)));
const lugares = (m: ModeloIA) => m.campos.filter((c) => c.tipo === "foto");

/** Modelo que não existe ou slide sem foto sai; lugar sem foto recebe uma que ainda não entrou (senão fica para a loja pôr);
 *  texto de campo que o modelo não tem é ignorado e campo esquecido fica vazio, nunca com o texto de exemplo. */
export function arrumarSlides(r: RespostaIA, modelos: ModeloIA[], nFotos: number): Montado[] {
  const usadas = new Set(r.slides.flatMap((s) => s.fotos.map((f) => f.foto - 1)));
  const sobra = Array.from({ length: nFotos }, (_, i) => i).filter((i) => !usadas.has(i));
  return r.slides.slice(0, 10).flatMap((s): Montado[] => {
    const m = modelos.find((x) => x.nome === s.modelo);
    if (!m) return [];
    const fotos: Montado["fotos"] = {};
    lugares(m).forEach((c, i) => {
      const f = s.fotos[i], n = f ? f.foto - 1 : -1;
      if (Number.isInteger(n) && n >= 0 && n < nFotos) fotos[c.chave] = { foto: n, ajuste: `${pct(f.x)},${pct(f.y)},1` };
      else { const outra = sobra.shift(); if (outra !== undefined) fotos[c.chave] = { foto: outra, ajuste: "50,50,1" }; }
    });
    if (lugares(m).length && !Object.keys(fotos).length) return [];
    const textos = Object.fromEntries(m.campos.filter((c) => c.tipo !== "foto").map((c) => [c.chave, (s.textos.find((t) => t.chave === c.chave)?.valor ?? "").trim().slice(0, 160)]));
    return [{ modeloId: m.id, textos, fotos }];
  });
}

/** O caminho de volta, para o pedido de ajuste: a montagem como está na tela agora. */
export function comoResposta(slides: Montado[], modelos: ModeloIA[]) {
  return slides.map((s) => {
    const m = modelos.find((x) => x.id === s.modeloId)!;
    return { modelo: m.nome, fotos: lugares(m).map((c) => (s.fotos[c.chave] ? s.fotos[c.chave].foto + 1 : null)), textos: s.textos };
  });
}
