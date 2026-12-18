"use client";

// Contrato e renovação no portal: a loja vê plano, início, fim e situação (nunca valor ou condição).
import { supabaseBrowser } from "@/lib/supabase/client";
import { diasAte, hoje } from "@/lib/formato";

export type MeuContrato = { id: string; plano: string; tipo: string; meses: number | null; inicio: string | null; fim: string | null; status: string; renovacao_pedida: boolean; arquivo: string | null };

/** Quantos dias antes do fim aparece o aviso de renovação. */
export const AVISO_RENOVACAO = 45;

export async function buscarMeuContrato(portalId: string) {
  const { data, error } = await supabaseBrowser().rpc("meu_contrato", { p_portal: portalId });
  if (error) throw new Error(error.message);
  const todos = (data ?? []) as MeuContrato[];
  const atual = todos.find((c) => c.status === "Ativo") ?? null;
  return { atual, anteriores: todos.filter((c) => c !== atual), pedida: todos.some((c) => c.renovacao_pedida) };
}

/** "pedido" quando criou o lead; "ja_pedido" quando já havia um aberto. */
export async function pedirRenovacao(portalId: string) {
  const { data, error } = await supabaseBrowser().rpc("pedir_renovacao", { p_portal: portalId });
  if (error) throw new Error(error.message);
  return data as "pedido" | "ja_pedido";
}

const mesesEntre = (de: string, ate: string) => {
  const [a1, m1, d1] = de.split("-").map(Number), [a2, m2, d2] = ate.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1) + (d2 >= d1 ? 0 : -1);
};

/** Onde a loja está no contrato: mês X de Y, dias que faltam e quanto do tempo já passou. */
export function tempoDoContrato(c: Pick<MeuContrato, "inicio" | "fim" | "meses">) {
  if (!c.inicio || !c.fim) return null;
  const hj = hoje();
  // O total vem das datas do contrato (a fonte), não da duração padrão do plano: contrato prorrogado mostra o total certo.
  const total = Math.max(1, mesesEntre(c.inicio, c.fim) || (c.meses ?? 1));
  const mes = Math.min(total, Math.max(1, mesesEntre(c.inicio, hj) + 1));
  const faltam = Math.max(0, diasAte(c.fim));
  const dias = Math.max(1, (Date.parse(c.fim) - Date.parse(c.inicio)) / 86_400_000);
  const pct = Math.min(100, Math.max(0, Math.round(((Date.parse(hj) - Date.parse(c.inicio)) / 86_400_000 / dias) * 100)));
  return { mes, total, faltam, pct, comecou: hj >= c.inicio, acabou: hj > c.fim };
}

/** Mostra o aviso de renovação: contrato ativo a 45 dias ou menos do fim. */
export const pertoDoFim = (c: MeuContrato | null) => !!c?.fim && diasAte(c.fim) <= AVISO_RENOVACAO && diasAte(c.fim) >= 0;

/** Abre o contrato assinado (link que vale 5 minutos). */
export async function abrirContratoAssinado(caminho: string) {
  const { data } = await supabaseBrowser().storage.from("relatorios").createSignedUrl(caminho, 300);
  if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
}

/** Contrato para aceitar no Hub (aceite eletrônico): o que espera o aceite e os já aceitos. */
export type ContratoAceite = {
  id: string; texto: string; status: string; enviado_em: string | null; aceite_em: string | null; aceite_nome: string | null;
  aceite_email: string | null; aceite_ip: string | null; aceite_codigo: string | null;
};
export async function buscarParaAceite(portalId: string) {
  const { data, error } = await supabaseBrowser().rpc("contratos_para_aceite", { p_portal: portalId });
  if (error) return [] as ContratoAceite[]; // banco ainda sem a função: a página segue como antes
  return (data ?? []) as ContratoAceite[];
}
export async function aceitarContrato(id: string, nome: string) {
  const { data, error } = await supabaseBrowser().rpc("aceitar_contrato", { p_id: id, p_nome: nome, p_navegador: navigator.userAgent });
  if (error) throw new Error(error.message);
  return data as string;
}
/** As linhas do registro do aceite, que vão na última página do PDF. */
export function registroDoAceite(c: Pick<ContratoAceite, "aceite_em" | "aceite_nome" | "aceite_email" | "aceite_ip" | "aceite_codigo">) {
  if (!c.aceite_em) return [];
  const quando = new Date(c.aceite_em).toLocaleString("pt-BR", { timeZone: "America/Recife", dateStyle: "long", timeStyle: "medium" });
  return [
    `Aceito por: ${c.aceite_nome ?? "—"}`,
    `Conta usada no magnética.hub: ${c.aceite_email ?? "—"}`,
    `Data e hora: ${quando} (horário de Recife)`,
    `Endereço de internet (IP): ${c.aceite_ip ?? "não informado"}`,
    `Código do texto aceito (SHA-256): ${c.aceite_codigo ?? "—"}`,
    "A contratante leu o contrato acima no magnética.hub, marcou que leu e concorda com todas as cláusulas, escreveu o nome completo e confirmou o aceite com o acesso pessoal dela. Aceite eletrônico com validade jurídica (MP 2.200-2/2001, art. 10, § 2º). O código confere que o texto não mudou depois do aceite.",
  ];
}
