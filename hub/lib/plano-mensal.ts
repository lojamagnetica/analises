"use client";

// Plano Mensal: o plano da loja vive no ciclo do mês (uma página por mês), no lugar do "Meu plano 2026".
// Foco = Contrato de Foco (fichas). Meta = loja_plano_mes (a mesma do Início, Placar e Resultado).
// Marcos e tarefas do mês = plano_mensal_itens, pelas 4 frentes. O Plano de ação antigo (plano_itens) é o histórico 2026.
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";

const sb = () => supabaseBrowser();

export type Frente = "estoque" | "pessoas" | "clientes" | "conteudo";
export const FRENTES_PLANO: { id: Frente; nome: string; cor: string }[] = [
  { id: "estoque", nome: "Estoque", cor: "var(--red)" },
  { id: "pessoas", nome: "Pessoas", cor: "var(--purple)" },
  { id: "clientes", nome: "Clientes", cor: "var(--green)" },
  { id: "conteudo", nome: "Conteúdo", cor: "var(--blue)" },
];
export type StatusItem = "aberto" | "feito" | "decidir" | "reagendado" | "mudado" | "encerrado";
export type ItemMes = {
  id: string; portal_id: string; mes: string; frente: Frente | null; tipo: "marco" | "tarefa"; texto: string;
  responsavel: string | null; prazo: string | null; ordem: number; status: StatusItem; origem: string;
  vindo_do_plano_anterior: boolean; veio_de: string | null; bloco_2026: number | null; decisao_obs: string | null; feito_em: string | null;
  /** Loja do portal (portal com mais de uma loja); null = das lojas juntas. */
  loja?: string | null;
};
export type Decisao = "reagendar" | "mudar" | "encerrar";
export type ItemChecklist = { chave: string; ok: boolean };

export const TEXTO_CHECKLIST: Record<string, string> = {
  foco: "Foco vindo do Contrato de Foco",
  meta: "Meta do mês definida no plano do mês",
  frentes: "Pelo menos um marco ou tarefa em cada uma das 4 frentes",
  donos: "Todo item aberto com responsável e prazo",
  sem_frente: "Nenhum item sem frente",
  decisoes: "Nenhuma decisão pendente dos meses anteriores",
};

const CAMPOS = "id, portal_id, mes, frente, tipo, texto, responsavel, prazo, ordem, status, origem, vindo_do_plano_anterior, veio_de, bloco_2026, decisao_obs, feito_em, loja";

// ───── Contas sem banco (testáveis) ─────

/** Mês aberto agora ("AAAA-MM"), no fuso da loja. */
export const mesAberto = () => hoje().slice(0, 7);
/** Mês que já passou fica somente leitura. */
export const mesPassado = (mes: string) => mes < mesAberto();

/** Itens do mês por frente; o que não tem frente vai para "sem frente" (a equipe classifica). */
export function porFrente(itens: ItemMes[]) {
  const vivos = itens.filter((i) => i.status !== "decidir");
  return {
    frentes: FRENTES_PLANO.map((f) => ({ ...f, itens: vivos.filter((i) => i.frente === f.id).sort(ordenar) })),
    semFrente: vivos.filter((i) => !i.frente).sort(ordenar),
  };
}
const ordenar = (a: ItemMes, b: ItemMes) =>
  (a.tipo === b.tipo ? 0 : a.tipo === "marco" ? -1 : 1) || (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") || a.ordem - b.ordem;

/** O que entra na lista da semana do Início: tarefas e marcos abertos do mês aberto com prazo até o fim da semana (ou vencidos). */
export function itensDaSemana(itens: ItemMes[], hj: string, fimSemana: string) {
  return itens.filter((i) => i.status === "aberto" && i.mes <= hj.slice(0, 7) && (!i.prazo || i.prazo <= fimSemana))
    .sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999"));
}

/** Resumo do fechamento: feito × não feito × resultado contra a meta. */
export function resumoFechamento(itens: ItemMes[], meta: number | null, vendido: number | null) {
  const contam = itens.filter((i) => i.origem !== "decisao" || i.status !== "encerrado");
  const feitos = contam.filter((i) => i.status === "feito").length;
  const naoFeitos = contam.filter((i) => ["aberto", "decidir", "reagendado", "mudado"].includes(i.status)).length;
  const pct = meta && vendido != null ? Math.round((vendido / meta) * 100) : null;
  return { feitos, naoFeitos, encerrados: contam.filter((i) => i.status === "encerrado").length, meta, vendido, pct };
}

/** Decisões em grupos: do plano 2026 por bloco da jornada; as dos meses fechados, por mês. */
export function gruposDeDecisao(itens: ItemMes[], nomeDoMes: (m: string) => string) {
  const grupos = new Map<string, { chave: string; titulo: string; itens: ItemMes[] }>();
  for (const i of itens) {
    const chave = i.origem === "plano_2026" ? `b${i.bloco_2026 ?? 0}` : `m${i.mes}`;
    const titulo = i.origem === "plano_2026" ? (i.bloco_2026 ? `Plano 2026 · mês ${i.bloco_2026} da jornada` : "Plano 2026") : `De ${nomeDoMes(i.mes)}`;
    if (!grupos.has(chave)) grupos.set(chave, { chave, titulo, itens: [] });
    grupos.get(chave)!.itens.push(i);
  }
  return [...grupos.values()];
}

// ───── Chave: quem já vê o Plano Mensal ─────

type Config = { ligado?: boolean; lojas_teste?: string[] };
let configCache: Promise<Config> | null = null;
export function buscarConfig(): Promise<Config> {
  configCache ??= Promise.resolve(sb().from("hub_config").select("valor").eq("chave", "plano_mensal").maybeSingle())
    .then((r) => (r.data?.valor ?? {}) as Config).catch(() => ({}));
  return configCache;
}
export const ativoPara = (c: Config, portalId: string | null | undefined) => !!portalId && (!!c.ligado || !!c.lojas_teste?.includes(portalId));
/** true quando esta loja já está no Plano Mensal (chave ligada ou loja de teste). Antes disso, nada muda na tela. */
export function usePlanoMensal(portalId: string | null | undefined) {
  const [ativo, setAtivo] = useState(false);
  useEffect(() => {
    let vivo = true;
    buscarConfig().then((c) => { if (vivo) setAtivo(ativoPara(c, portalId)); });
    return () => { vivo = false; };
  }, [portalId]);
  return ativo;
}

/** O Plano Mensal da loja já foi montado (Bloco 9)? A área "plano_mensal" liberada no mapa de estados;
 *  loja sem mapa de estados: algum mês com o plano liberado. Antes disso a loja vê "em montagem". */
export async function planoMontado(portalId: string) {
  const [{ data: est }, { data: meses }] = await Promise.all([
    sb().from("loja_area_estado").select("area, estado").eq("portal_id", portalId),
    sb().from("loja_plano_mes").select("mes").eq("portal_id", portalId).not("plano_liberado_em", "is", null).limit(1),
  ]);
  const estados = (est ?? []) as { area: string; estado: string }[];
  if (estados.length) return estados.some((e) => e.area === "plano_mensal" && e.estado === "liberada");
  return !!meses?.length;
}

// ───── Banco ─────

/** Com a loja marcada no topo: os itens dela e os das lojas juntas (sem loja). Sem loja: todos. */
const daLoja = (itens: ItemMes[], loja: string) => (loja ? itens.filter((i) => !i.loja || i.loja === loja) : itens);
export async function buscarItens(portalId: string, mes: string, loja = "") {
  const { data, error } = await sb().from("plano_mensal_itens").select(CAMPOS).eq("portal_id", portalId).eq("mes", mes).order("ordem");
  if (error) throw new Error(error.message);
  return daLoja((data ?? []) as ItemMes[], loja);
}
/** Decisões pendentes (itens não feitos de meses que fecharam, ou trazidos do plano 2026) até este mês. */
export async function buscarDecisoes(portalId: string, ateMes: string, loja = "") {
  const { data, error } = await sb().from("plano_mensal_itens").select(CAMPOS).eq("portal_id", portalId).eq("status", "decidir").lte("mes", ateMes).order("mes").order("ordem");
  if (error) throw new Error(error.message);
  return daLoja((data ?? []) as ItemMes[], loja);
}
/** Tarefas abertas do mês aberto (para a Início). Sem a tabela (antes da migração), volta vazio. */
export async function buscarAbertosDoMes(portalId: string, mes: string) {
  const { data, error } = await sb().from("plano_mensal_itens").select(CAMPOS).eq("portal_id", portalId).eq("mes", mes).eq("status", "aberto");
  return error ? [] : ((data ?? []) as ItemMes[]);
}
export async function buscarMesDoPlano(portalId: string, mes: string) {
  const { data } = await sb().from("loja_plano_mes").select("mes, dados, status, fechado_em, fechamento, plano_liberado_por, plano_liberado_em").eq("portal_id", portalId).eq("mes", mes).maybeSingle();
  return data as null | { mes: string; dados: Record<string, unknown>; status: string; fechado_em: string | null; fechamento: Record<string, number> | null; plano_liberado_por: string | null; plano_liberado_em: string | null };
}

export async function incluirItem(i: { portal_id: string; mes: string; frente: Frente; tipo: "marco" | "tarefa"; texto: string; responsavel: string; prazo: string | null; criado_por: string; origem?: string; loja?: string | null }) {
  const { data, error } = await sb().from("plano_mensal_itens").insert({ ...i, loja: i.loja || null, texto: i.texto.trim(), responsavel: i.responsavel.trim() || null }).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para incluir. Tente de novo.");
}
export async function mudarItem(id: string, campos: Partial<Pick<ItemMes, "texto" | "responsavel" | "prazo" | "frente" | "tipo">>) {
  const { data, error } = await sb().from("plano_mensal_itens").update(campos).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Nada mudou. Confira se o mês ainda está aberto.");
}
export async function marcarFeito(id: string, feito: boolean, quem: string) {
  const { data, error } = await sb().from("plano_mensal_itens")
    .update(feito ? { status: "feito", feito_em: new Date().toISOString(), feito_por: quem } : { status: "aberto", feito_em: null, feito_por: null })
    .eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Nada mudou. Confira se o mês ainda está aberto.");
}
export async function apagarItem(id: string) {
  const { data, error } = await sb().from("plano_mensal_itens").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para tirar este item.");
}
export async function decidir(id: string, decisao: Decisao, o: { texto?: string; prazo?: string | null; responsavel?: string; obs?: string; quem: string }) {
  const { error } = await sb().rpc("plano_mensal_decidir", {
    p_item: id, p_decisao: decisao, p_texto: o.texto ?? null, p_prazo: o.prazo || null, p_responsavel: o.responsavel || null, p_obs: o.obs || null, p_quem: o.quem,
  });
  if (error) throw new Error(error.message);
}
export async function fecharMes(portalId: string, mes: string) {
  const { data, error } = await sb().rpc("plano_mensal_fechar", { p_portal: portalId, p_mes: mes });
  if (error) throw new Error(error.message);
  return data as Record<string, number>;
}
export async function checklistDoMes(portalId: string, mes: string) {
  const { data, error } = await sb().rpc("plano_mensal_checklist", { p_portal: portalId, p_mes: mes });
  if (error) throw new Error(error.message);
  return (data ?? []) as ItemChecklist[];
}
export async function liberarMes(portalId: string, mes: string, quem: string) {
  const { error } = await sb().rpc("plano_mensal_liberar", { p_portal: portalId, p_mes: mes, p_quem: quem });
  if (error) throw new Error(error.message);
}


// ───── Execução: a ação da semana ↔ os posts da Programação da semana ─────

/** Dias (no mês) que a semana N do plano cobre: 1–7, 8–14, 15–21 e 22 até o fim. */
export function janelaDaSemana(item: Pick<ItemMes, "mes" | "ordem" | "prazo">) {
  const de = `${item.mes}-${String((Math.max(1, item.ordem) - 1) * 7 + 1).padStart(2, "0")}`;
  return { de, ate: item.prazo ?? de };
}

/** A ação do plano que cai na semana (segunda a domingo), da loja em foco: a que contém a quinta-feira. */
export async function acaoDaSemana(portalId: string, segunda: string, loja = "") {
  const quinta = new Date(Date.parse(`${segunda}T12:00:00Z`) + 3 * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await sb().from("plano_mensal_itens").select(CAMPOS).eq("portal_id", portalId).eq("origem", "semana").eq("mes", quinta.slice(0, 7));
  if (error) throw new Error(error.message);
  const itens = ((data ?? []) as ItemMes[]).filter((i) => !loja || !i.loja || i.loja === loja);
  return itens.find((i) => { const j = janelaDaSemana(i); return j.de <= quinta && quinta <= j.ate; }) ?? null;
}

/** O mês já tem as semanas do método liberadas (itens origem "semana")? Sem elas, vale o foco do Planeje antigo. */
export async function semanasLiberadasNoMes(portalId: string, mes: string, loja = "") {
  const { data, error } = await sb().from("plano_mensal_itens").select("id, loja").eq("portal_id", portalId).eq("origem", "semana").eq("mes", mes);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { loja: string | null }[]).some((i) => !loja || !i.loja || i.loja === loja);
}

/** Liga os posts à ação do plano (a única ligação nova: loja_posts.plano_item_id). */
export async function ligarPosts(ids: string[], itemId: string) {
  if (!ids.length) return 0;
  const { data, error } = await sb().from("loja_posts").update({ plano_item_id: itemId }).in("id", ids).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não ligou: nada mudou no banco.");
  return data.length;
}

export type Execucao = { publicados: number; programados: number; gravados: number; porFazer: number; total: number };
/** O que a Programação da semana fez de cada ação: publicado = feito; o resto ainda não. */
export async function execucaoDasAcoes(itemIds: string[]): Promise<Record<string, Execucao>> {
  if (!itemIds.length) return {};
  const { data, error } = await sb().from("loja_posts").select("plano_item_id, status").in("plano_item_id", itemIds);
  if (error) throw new Error(error.message);
  const out: Record<string, Execucao> = {};
  for (const p of (data ?? []) as { plano_item_id: string; status: string }[]) {
    const e = (out[p.plano_item_id] ??= { publicados: 0, programados: 0, gravados: 0, porFazer: 0, total: 0 });
    e.total++;
    if (p.status === "Publicado") e.publicados++; else if (p.status === "Programado") e.programados++; else if (p.status === "Gravado") e.gravados++; else e.porFazer++;
  }
  return out;
}
