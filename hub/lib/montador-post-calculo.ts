// Montador de conteúdo ↔ Conteúdo da semana (Etapa F). Contas puras, sem banco: entram no teste de unidade.
// O post fala em Atrair, Conectar e Vender; a biblioteca de modelos, em novidade, desejo, prova e vender.
// Correspondência aprovada pela Camilla (22/12/2026): Atrair = novidade e desejo; Conectar = prova; Vender = vender.

export type ObjetivoPost = "Atrair" | "Conectar" | "Vender";
export type ObjetivoModelo = "vender" | "desejo" | "prova" | "novidade";

export const MODELOS_DO_POST: Record<ObjetivoPost, ObjetivoModelo[]> = {
  Atrair: ["novidade", "desejo"],
  Conectar: ["prova"],
  Vender: ["vender"],
};

/** O objetivo do post que um modelo da biblioteca cumpre (modelo sem objetivo conta como Atrair). */
export function postDoModelo(o?: string | null): ObjetivoPost {
  if (o === "vender") return "Vender";
  if (o === "prova") return "Conectar";
  return "Atrair";
}

/** O post pede este modelo? (filtro da biblioteca quando o Montador abre de um post) */
export const modeloServeAoPost = (objetivoPost: ObjetivoPost, objetivoModelo?: string | null) =>
  MODELOS_DO_POST[objetivoPost].includes((objetivoModelo ?? "") as ObjetivoModelo);

/** Data = agendamento: a peça com data entra no Conteúdo da semana já como Programado.
 *  Sem data, a peça fica pronta (baixar) e não entra na semana. Devolve o erro em texto, ou "" se está tudo certo. */
export function conferirAgendamento(data: string, hora: string): string {
  if (!data) return "Coloque a data da postagem para a peça entrar no Conteúdo da semana. Sem data, use “Só baixar”.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(`${data}T12:00:00Z`))) return "A data da postagem não está certa.";
  if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return "O horário precisa ser no formato 18:30.";
  return "";
}

/** "qua, 24/12": como o dia do post aparece no aviso do Montador. */
export function diaCurto(data: string) {
  const d = new Date(`${data}T12:00:00Z`);
  const sem = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][d.getUTCDay()];
  return `${sem}, ${data.slice(8, 10)}/${data.slice(5, 7)}`;
}
