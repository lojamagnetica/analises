// Legenda sugerida das peças do Montador (pedido da Camilla, 27/12/2026). A de cada modelo mora no banco (coluna `legenda`
// de modelos_design e modelos_carrossel); modelo novo, ainda sem a dele, abre com a do objetivo. Contas puras, com teste.
// Regra do texto: sem preço, sem tamanho, sem gênero marcado para "você".
export const LIMITE_LEGENDA = 2200; // Instagram

const DO_OBJETIVO: Record<string, string> = {
  vender: "Essa peça está na loja, esperando por você.\n\nQuer saber os detalhes? Me chama no WhatsApp que eu te mostro de perto e já separo a sua.\n\nTe mando as fotos ou você vem provar?",
  prova: "É por isso que a gente ama o que faz.\n\nCada pessoa que passa por aqui deixa um pouco da história dela com a gente.\n\nUsou uma peça nossa? Marca a loja, adoramos ver.",
  novidade: "Tem novidade na loja.\n\nChegou agora e já está esperando por você.\n\nO que você achou? Me conta aqui.\n\nTe mando as fotos no WhatsApp ou você vem ver de perto?",
  desejo: "Para salvar e se inspirar.\n\nUma ideia simples, fácil de usar no dia a dia e com a sua cara.\n\nOnde você usaria? Me conta aqui.\n\nSe quiser ver de perto, me chama no WhatsApp.",
};

/** A legenda com que o modelo abre. */
export const legendaSugerida = (m: { legenda?: string | null; objetivo?: string | null }): string =>
  m.legenda?.trim() || DO_OBJETIVO[m.objetivo ?? ""] || DO_OBJETIVO.desejo;

/** Aberto de um post que já tem legenda, vale a do post; senão, a sugerida. */
export const legendaInicial = (doPost: string | null | undefined, sugerida: string): string => (doPost?.trim() ? doPost : sugerida);

export type FormatoDaPeca = "Post" | "Stories" | "Reels";
/** Capa de Reels é do tamanho do story, mas é outro post: leva legenda e ainda espera o vídeo. */
export function formatoDaPeca(m: { nome: string; colecao: string; largura: number; altura: number }): FormatoDaPeca {
  if (m.altura <= m.largura * 1.5) return "Post";
  return /^reels\b/i.test(m.nome) || /^reels\b/i.test(m.colecao) ? "Reels" : "Stories";
}

/** Por que a legenda não pode ser salva ("" = pode). */
export const erroDaLegenda = (t: string | undefined): string =>
  (t ?? "").length > LIMITE_LEGENDA ? `A legenda passou do limite do Instagram (${LIMITE_LEGENDA} letras). Encurte o texto e salve de novo.` : "";
