"use client";

// Combinados da loja: o que ela se comprometeu a começar a fazer (reunião de entrega ou qualquer reunião individual).
// A equipe registra; a loja vê no Início e marca como feito; a CS acompanha pelo prazo.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";

export type Quem = "loja" | "claudia" | "camilla" | "sistema";

/** Dono executável primeiro; a Camilla é exceção consciente (marcada na hora). "O Hub": o próprio Hub faz ou confere. */
export const QUEM_OPCOES: { v: Quem; rotulo: string }[] = [
  { v: "loja", rotulo: "A loja" }, { v: "claudia", rotulo: "A Claudia" }, { v: "sistema", rotulo: "O Hub" }, { v: "camilla", rotulo: "A Camilla (exceção)" },
];
export const nomeQuem = (q: string) => ({ loja: "Loja", claudia: "Claudia", camilla: "Camilla", sistema: "Hub" } as Record<string, string>)[q] ?? q;

/** Entregas do Hub que podem fechar um combinado sozinhas quando liberadas ("O que você recebeu"). */
export const VINCULOS: { v: string; rotulo: string }[] = [
  { v: "material", rotulo: "Um material" }, { v: "leitura", rotulo: "A leitura da semana" }, { v: "plano", rotulo: "O retorno do plano do mês" },
  { v: "diagnostico", rotulo: "O Diagnóstico" }, { v: "perfil", rotulo: "A análise do Instagram" }, { v: "reuniao", rotulo: "O resumo da reunião" },
  { v: "gestao", rotulo: "A gestão estratégica" }, { v: "planner", rotulo: "O planner de gestão" }, { v: "historia", rotulo: "Nossa história" },
  { v: "consultoria", rotulo: "Uma entrega da consultoria" },
];

export type Historico = { em: string; por: string; acao: string; prazo_antes?: string | null; prazo_novo?: string | null; motivo?: string; entrega?: string };
export type Combinado = {
  id: string; portal_id: string; texto: string; quem: Quem; prazo: string | null;
  status: "aberto" | "feito" | "rascunho" | "substituido" | "cancelado"; origem: string; criado_por: string | null; created_at: string; feito_em: string | null;
  excecao_camilla?: boolean; vinculo_origem?: string | null; vinculo_id?: string | null; evidencia?: string | null; historico?: Historico[];
  /** Onde se resolve (página do Hub ou link). */
  link?: string | null;
  /** Esse passo vira o resultado? true: a CS acompanha. false: rotina, só o Hub lembra a loja. null: ainda não decidido (a CS acompanha). */
  impacta?: boolean | null;
};
export type NovoCombinado = { texto: string; quem: Quem; prazo: string | null; impacta?: boolean | null; excecao_camilla?: boolean; vinculo_origem?: string | null };

/** Regra de origem: o que falta para o combinado poder ser salvo aberto (null = pode). */
export function faltaNoCombinado(c: { quem: string; impacta?: boolean | null; excecao_camilla?: boolean }): string | null {
  if (c.quem === "loja" && c.impacta == null) return "Responda se impacta o resultado";
  if (c.quem === "camilla" && !c.excecao_camilla) return "Marque que é você mesma quem faz (exceção) ou escolha outro dono";
  return null;
}

/** Refazer: novo prazo, com o antigo guardado no histórico. Sai da pauta da próxima reunião. */
export async function refazerCombinado(c: Combinado, prazo: string, por: string) {
  const h: Historico = { em: new Date().toISOString(), por, acao: "refeito", prazo_antes: c.prazo, prazo_novo: prazo };
  const { data, error } = await sb().from("loja_combinados").update({ prazo, historico: [...(c.historico ?? []), h] }).eq("id", c.id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
}
/** Cancelar: só com o motivo escrito, que fica no histórico. Nada é cancelado sozinho. */
export async function cancelarCombinado(c: Combinado, motivo: string, por: string) {
  if (!motivo.trim()) throw new Error("Escreva o motivo do cancelamento.");
  const h: Historico = { em: new Date().toISOString(), por, acao: "cancelado", motivo: motivo.trim(), prazo_antes: c.prazo };
  const { data, error } = await sb().from("loja_combinados").update({ status: "cancelado", historico: [...(c.historico ?? []), h] }).eq("id", c.id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
}

const sb = () => supabaseBrowser();

/** O próximo sábado (ou o de hoje, se hoje for sábado): fecha a semana do caixa. */
export function proximoSabado(de = hoje()) {
  const dow = new Date(`${de}T12:00:00Z`).getUTCDay();
  return somarDias(de, (6 - dow + 7) % 7);
}
/** O próximo dia 20 (prazo do plano do mês seguinte). */
export function proximoDia20(de = hoje()) {
  const [a, m, d] = de.split("-").map(Number);
  const alvo = d <= 20 ? new Date(Date.UTC(a, m - 1, 20)) : new Date(Date.UTC(a, m, 20));
  return alvo.toISOString().slice(0, 10);
}

/** As opções mais comuns, para a Camilla tocar no fim da reunião. O prazo é só uma sugestão: dá para mudar. */
export const SUGESTOES: { texto: string; prazo: () => string }[] = [
  { texto: "Lançar o caixa todos os dias, completo até o sábado", prazo: () => proximoSabado() },
  { texto: "Mandar a mensagem de direção do dia no grupo do time", prazo: () => somarDias(hoje(), 1) },
  { texto: "Dar o check na missão da semana todos os dias", prazo: () => somarDias(hoje(), 7) },
  { texto: "Cadastrar toda cliente nova com telefone e aniversário", prazo: () => somarDias(hoje(), 7) },
  { texto: "Registrar os números da semana no Hub", prazo: () => proximoSabado() },
  { texto: "Planejar o mês seguinte e enviar para a Camilla até o dia 20", prazo: () => proximoDia20() },
];

export async function buscarCombinados(portalId: string): Promise<Combinado[]> {
  const { data } = await sb().from("loja_combinados").select("*").eq("portal_id", portalId).order("status", { ascending: true }).order("prazo", { ascending: true });
  return (data ?? []) as Combinado[];
}

/** Registra os combinados e já passa a loja para o acompanhamento da CS. */
export async function liberarAcompanhamento(portalId: string, itens: NovoCombinado[], criadoPor: string, origem = "entrega") {
  if (itens.length) {
    const falta = itens.map((i) => faltaNoCombinado(i)).find(Boolean);
    if (falta) throw new Error(`${falta} em todos os combinados antes de salvar.`);
    const { error } = await sb().from("loja_combinados").insert(itens.map((i) => ({ portal_id: portalId, texto: i.texto.trim(), quem: i.quem, prazo: i.prazo || null, origem, criado_por: criadoPor || null,
      impacta: i.quem === "loja" ? i.impacta ?? null : null, excecao_camilla: i.quem === "camilla" && !!i.excecao_camilla, vinculo_origem: i.vinculo_origem || null })));
    if (error) throw new Error(error.message);
  }
  const { error } = await sb().from("portais").update({ cs_acompanha: true }).eq("id", portalId);
  if (error) throw new Error(error.message);
}

export const marcarCombinado = (id: string, feito: boolean) => sb().rpc("combinado_marcar", { p_id: id, p_feito: feito });
/** A pergunta de todo combinado da loja: vira o resultado (a CS acompanha) ou é rotina (o Hub lembra a loja)? */
export const marcarImpacto = (id: string, impacta: boolean) => sb().from("loja_combinados").update({ impacta }).eq("id", id).select("id");
export const excluirCombinado = (id: string) => sb().from("loja_combinados").delete().eq("id", id);

/** Quem acompanha a loja (a CS): nome e, se cadastrado, o WhatsApp. */
export async function buscarCs(): Promise<{ nome: string; whatsapp: string | null }> {
  const { data } = await sb().from("metodo").select("dados").eq("chave", "cs").maybeSingle();
  const d = (data?.dados ?? {}) as { nome?: string; whatsapp?: string };
  return { nome: d.nome || "Claudia", whatsapp: d.whatsapp ?? null };
}
