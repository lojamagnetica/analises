// Formação Gerencial Presencial (área interna da empresa): o evento, o planejamento com dono e prazo e a prova da edição anterior.
// As inscritas vêm de formacao_inscritos (lib/iscas.ts), alimentada pelo Respondi (funil "presencial").
import { supabaseBrowser } from "@/lib/supabase/client";

export const EVENTO_PRESENCIAL = "Formação Gerencial Presencial · Recife";
export const ESTADOS_EVENTO = ["Planejamento", "Inscrições abertas", "Encerrado", "Realizado"] as const;
export const FRENTES = ["Programa do dia", "Produção", "Divulgação", "Comercial", "Pós-evento"] as const;
export const DONOS = ["Camilla", "Claudia"] as const;

export const AJUDA_FRENTE: Record<string, string> = {
  "Programa do dia": "Conteúdo e horários",
  "Produção": "Local, material, coffee, foto e vídeo",
  "Divulgação": "Conteúdo e stories com os feedbacks da edição anterior",
  "Comercial": "Inscrições, confirmações e pagamentos",
  "Pós-evento": "Feedbacks, vídeos e depoimentos",
};

export type Evento = {
  evento: string; data: string | null; cidade: string; local: string; vagas: number;
  lote1_nome: string; lote1_preco: number | null; lote2_nome: string; lote2_preco: number | null;
  estado: string; prova_feedbacks: string | null; prova_videos: string | null; prova_obs: string | null;
};
export type Tarefa = { id: string; evento: string; frente: string; texto: string; dono: string; prazo: string; feito: boolean; ordem: number };

const sb = () => supabaseBrowser();

function conferir(data: unknown[] | null, error: { message: string } | null, msg = "Não consegui salvar. Recarregue a página e tente de novo.") {
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error(msg);
}

export async function buscarEvento(evento = EVENTO_PRESENCIAL) {
  const { data } = await sb().from("formacao_eventos").select("*").eq("evento", evento).maybeSingle();
  return (data as Evento | null) ?? null;
}
export async function salvarEvento(evento: string, campos: Partial<Omit<Evento, "evento">>) {
  const { data, error } = await sb().from("formacao_eventos").update({ ...campos, updated_at: new Date().toISOString() }).eq("evento", evento).select("evento");
  conferir(data, error);
}

export async function buscarTarefas(evento = EVENTO_PRESENCIAL) {
  const { data } = await sb().from("formacao_tarefas").select("id, evento, frente, texto, dono, prazo, feito, ordem").eq("evento", evento).order("ordem").order("prazo");
  return (data ?? []) as Tarefa[];
}
export async function salvarTarefa(t: Partial<Tarefa> & { evento: string; frente: string; texto: string; dono: string; prazo: string }) {
  if (!t.texto.trim()) throw new Error("Escreva o que precisa ser feito.");
  if (!(DONOS as readonly string[]).includes(t.dono)) throw new Error("Escolha quem é a dona do item.");
  if (!t.prazo) throw new Error("Coloque o prazo.");
  const campos = { frente: t.frente, texto: t.texto.trim(), dono: t.dono, prazo: t.prazo, feito: t.feito ?? false };
  const { data, error } = t.id
    ? await sb().from("formacao_tarefas").update(campos).eq("id", t.id).select("id")
    : await sb().from("formacao_tarefas").insert({ ...campos, evento: t.evento, ordem: t.ordem ?? 99 }).select("id");
  conferir(data, error);
}
export async function marcarTarefa(id: string, feito: boolean) {
  const { data, error } = await sb().from("formacao_tarefas").update({ feito }).eq("id", id).select("id");
  conferir(data, error);
}
export async function excluirTarefa(id: string) {
  const { data, error } = await sb().from("formacao_tarefas").delete().eq("id", id).select("id");
  conferir(data, error, "Não consegui excluir. Recarregue a página e tente de novo.");
}

/** Mensagem pronta da Claudia para a inscrita (o link do InfinitePay vai colado no fim). */
export function mensagemInscrita(nome: string, ev: Evento | null) {
  const primeiro = (nome || "").trim().split(/\s+/)[0] || "";
  const quando = ev?.data ? ` no dia ${ev.data.slice(8, 10)}/${ev.data.slice(5, 7)}` : "";
  return `Oi, ${primeiro}! Aqui é a Claudia, da Loja Magnética. Recebi a sua inscrição na Formação — Gestão de Loja Magnética 2027.1${quando}, em Recife. Para garantir a sua vaga, é só fazer o pagamento por este link: `;
}

/** Inscrita incluída à mão (quem se inscreveu pelo WhatsApp, sem o formulário). */
export async function incluirInscrita(i: { nome: string; whatsapp?: string; loja?: string; cidade?: string; pessoas?: number | null }, evento = EVENTO_PRESENCIAL) {
  if (!i.nome.trim()) throw new Error("Escreva o nome.");
  const { data, error } = await sb().from("formacao_inscritos").insert({
    evento, nome: i.nome.trim(), whatsapp: i.whatsapp?.trim() || null, loja: i.loja?.trim() || null, cidade: i.cidade?.trim() || null, pessoas: i.pessoas ?? null,
  }).select("id");
  conferir(data, error);
}
