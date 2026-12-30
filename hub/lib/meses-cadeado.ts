// Cadeado dos meses em "Campanhas por mês" (pedido da Camilla, 27/12/2026): o mês cujas campanhas ainda não foram
// atualizadas aparece com cadeado para a loja; a equipe continua entrando para montar. Fica em hub_config
// "montador_meses_cadeado": { mês: "AAAA-MM-DD" a partir de quando está fechado }. Mês fora da lista está aberto.
export type MesesComCadeado = Record<string, string>;
export const CHAVE_MESES = "montador_meses_cadeado";

export const mesFechado = (c: MesesComCadeado, mes: string | null, hoje: string) => !!mes && !!c[mes] && c[mes] <= hoje;
/** Fecha (a partir de hoje) ou abre um mês, sem mexer nos outros. */
export function comCadeado(c: MesesComCadeado, mes: string, fechar: boolean, hoje: string): MesesComCadeado {
  const novo = { ...c };
  if (fechar) novo[mes] = hoje; else delete novo[mes];
  return novo;
}
