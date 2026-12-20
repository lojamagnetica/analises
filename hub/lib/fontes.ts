"use client";

// Mapa de fontes de cada loja (interligação dos dados): de onde vem o número de cada frente naquela loja.
// A equipe registra na ativação (Editar portal). Sem registro, o Hub deduz pelo que a loja já mandou.
import { supabaseBrowser } from "@/lib/supabase/client";

export type Frente = "vendas" | "produtos" | "estoque" | "crediario" | "clientes";
export type EstadoFonte = "automatico" | "parcial" | "manual" | "sem_fonte" | "nao_se_aplica";
export type Fonte = { frente: Frente; estado: EstadoFonte; alternativa: string | null; sistema: string | null; registrado: boolean; atualizado_por?: string | null;
  /** Dia da semana em que o relatório semanal vence (1 = segunda … 7 = domingo). Sem valor = sábado. */
  dia_semana?: number | null;
  /** Quem manda: a dona ou o operador (acesso Envios e caixa). Sem valor = o operador, se a loja tem um. */
  quem_envia?: "dono" | "operador" | null };

export const FRENTES: { id: Frente; nome: string; relatorio: string; alternativa: string; manual: string; ativar: string }[] = [
  { id: "vendas", nome: "Vendas", relatorio: "Fechamento de caixa do dia (arquivo do sistema ou lançado à mão)", alternativa: "Caixa lançado à mão no Fechamento", manual: "Venda da semana (R$)", ativar: "Lançar o caixa do dia no Fechamento de caixa." },
  { id: "produtos", nome: "Produtos vendidos", relatorio: "Vendas por produto (no Fechamento ou o \"Mais vendidos\" do mês)", alternativa: "\"Mais vendidos\" do mês, quando não há o detalhe do dia", manual: "—", ativar: "Anexar o relatório de vendas por produto no Fechamento de caixa." },
  { id: "estoque", nome: "Estoque", relatorio: "Estoque atual por produto (toda semana)", alternativa: "Estoque por categoria ou por marca (sem o detalhe do produto)", manual: "Valor total do estoque hoje (R$)", ativar: "Mandar o estoque atualizado no sábado (Rotina › relatórios da semana)." },
  { id: "crediario", nome: "Crediário", relatorio: "Contas a receber do crediário (toda semana)", alternativa: "Crediário lançado no Loja na mão", manual: "Total a receber hoje (R$)", ativar: "Mandar o crediário atualizado no sábado (Rotina › relatórios da semana)." },
  { id: "clientes", nome: "Carteira de clientes", relatorio: "Cadastro de clientes / vendas por cliente", alternativa: "Lista de vendas do Fechamento (cliente e vendedora por venda)", manual: "—", ativar: "Anexar a lista de vendas com o nome da cliente no Fechamento de caixa." },
];
export const NOME_ESTADO: Record<EstadoFonte, string> = {
  automatico: "Automático", parcial: "Parcial", manual: "Manual mínimo", sem_fonte: "Sem fonte", nao_se_aplica: "Não se aplica",
};
export const AJUDA_ESTADO: Record<EstadoFonte, string> = {
  automatico: "O relatório chega e o número sai sozinho.",
  parcial: "Falta o relatório próprio; o número vem de outra fonte.",
  manual: "Sem relatório: a loja dá um número por semana.",
  sem_fonte: "Ainda não há de onde tirar o número.",
  nao_se_aplica: "A loja não tem esta frente: ela não aparece.",
};

const sb = () => supabaseBrowser();

/** O que a loja já mandou, para deduzir o estado quando a equipe ainda não registrou o mapa. */
async function evidencias(portalId: string) {
  const desde = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
  const conta = async (t: string, col: string) => {
    const { count } = await sb().from(t).select("*", { count: "exact", head: true }).eq("portal_id", portalId).gte(col, desde);
    return count ?? 0;
  };
  const [caixa, itens, estoque, cred, clientes] = await Promise.all([
    conta("loja_caixa", "dia"), conta("loja_itens_vendidos", "dia"), conta("loja_estoque_foto", "data"), conta("loja_crediario_foto", "data"),
    sb().from("loja_clientes").select("*", { count: "exact", head: true }).eq("portal_id", portalId).then((r) => r.count ?? 0),
  ]);
  return { caixa, itens, estoque, cred, clientes };
}

export async function buscarFontes(portalId: string): Promise<Record<Frente, Fonte>> {
  const [{ data }, ev, { data: agenda }] = await Promise.all([sb().from("loja_fontes").select("*").eq("portal_id", portalId), evidencias(portalId),
    // O dia e quem envia (lista de obrigações): à parte, para não mudar o estado deduzido de cada frente.
    sb().from("loja_obrigacoes_agenda").select("frente, dia_semana, quem_envia").eq("portal_id", portalId).then((r) => r, () => ({ data: null }))]);
  const ag = new Map(((agenda ?? []) as { frente: Frente; dia_semana: number | null; quem_envia: "dono" | "operador" | null }[]).map((a) => [a.frente, a]));
  const reg = new Map(((data ?? []) as (Fonte & { frente: Frente })[]).map((f) => [f.frente, f]));
  const deduz: Record<Frente, EstadoFonte> = {
    vendas: ev.caixa ? "automatico" : "sem_fonte",
    produtos: ev.itens ? "automatico" : "sem_fonte",
    estoque: ev.estoque ? "automatico" : "sem_fonte",
    crediario: ev.cred ? "automatico" : "sem_fonte",
    clientes: ev.clientes ? "parcial" : "sem_fonte",
  };
  const out = {} as Record<Frente, Fonte>;
  for (const f of FRENTES) {
    const r = reg.get(f.id);
    const a = ag.get(f.id);
    out[f.id] = { ...(r ? { ...r, registrado: true } : { frente: f.id, estado: deduz[f.id], alternativa: null, sistema: null, registrado: false }), dia_semana: a?.dia_semana ?? null, quem_envia: a?.quem_envia ?? null };
  }
  return out;
}

export async function salvarFonte(portalId: string, f: { frente: Frente; estado: EstadoFonte; alternativa?: string | null; sistema?: string | null }, por: string) {
  const { data, error } = await sb().from("loja_fontes").upsert({ portal_id: portalId, frente: f.frente, estado: f.estado, alternativa: f.alternativa?.trim() || null, sistema: f.sistema?.trim() || null, atualizado_por: por, atualizado_em: new Date().toISOString() }, { onConflict: "portal_id,frente" }).select("frente");
  if (error || !data?.length) throw new Error(error?.message ?? "Não salvou: nada mudou no banco.");
}

/** Segunda-feira da semana (o número manual é um por semana). */
export function semanaDe(d: string) {
  const x = new Date(`${d}T12:00:00Z`); const w = x.getUTCDay();
  x.setUTCDate(x.getUTCDate() - ((w + 6) % 7));
  return x.toISOString().slice(0, 10);
}
export async function buscarManual(portalId: string, frente: Frente) {
  const { data } = await sb().from("loja_manual_semana").select("semana, valor, por").eq("portal_id", portalId).eq("frente", frente).order("semana", { ascending: false }).limit(2);
  return (data ?? []) as { semana: string; valor: number; por: string | null }[];
}
export async function salvarManual(portalId: string, frente: Frente, semana: string, valor: number, por: string) {
  const { data, error } = await sb().from("loja_manual_semana").upsert({ portal_id: portalId, frente, semana, valor, por, em: new Date().toISOString() }, { onConflict: "portal_id,frente,semana" }).select("semana");
  if (error || !data?.length) throw new Error(error?.message ?? "Não salvou: nada mudou no banco.");
}

/** Que frente cada relatório da rotina alimenta. */
const SLOT_FRENTE: Record<string, Frente> = { estoque_linha: "estoque", estoque_marca: "estoque", crediario_semana: "crediario", contas_receber: "crediario", mais_vendidos: "produtos", lista_vendas: "clientes", vendas_cliente: "clientes" };
/** O Hub deixa de cobrar o relatório quando o mapa diz que a loja não terá: "manual mínimo" (ela dá um número por semana)
 *  ou "não se aplica". "Sem fonte" continua pedindo o relatório: é o caminho de ativação da frente. Sem registro, espera todos.
 *  REGRA GERAL: relatório que o caixa já trouxe (derivados: mais vendidos, produtos vendidos, estoque por marca) nunca se cobra. */
export function esperaRelatorio(fontes: Record<Frente, Fonte> | null | undefined, slot: string, derivados?: { itens?: Record<string, unknown> } | null) {
  if (derivados?.itens?.[slot]) return false;
  // Relatório que repete outro que a loja já manda não se cobra (o contas a receber do mês = o crediário da semana).
  if (REPETE[slot]) return false;
  // O que depende do detalhe de produto só se espera onde o sistema da loja produz esse detalhe (mapa de fontes):
  // nas outras, é fonte parcial (o Hub lê o que o caixa traz), nunca pendência.
  if (fonteParcialDeProduto(fontes, slot)) return false;
  const f = SLOT_FRENTE[slot];
  if (!f || !fontes) return true;
  const fo = fontes[f];
  return !fo.registrado || (fo.estado !== "manual" && fo.estado !== "nao_se_aplica");
}
/** Relatórios do mês que repetem um da semana: atendidos por ele, nunca cobrados de novo. */
export const REPETE: Record<string, string> = { contas_receber: "Crediário atualizado (o da semana)" };
/** Relatórios que só existem com o detalhe de produto (o que vendeu, item a item, e o estoque por marca). */
export const SLOTS_DE_PRODUTO = ["mais_vendidos", "lista_vendas", "estoque_marca"];
/** A loja não tem o detalhe de produto (o mapa não diz "automático" em Produtos vendidos): esses relatórios ficam como
 *  fonte parcial, sem cobrança. Vale para a semana, o checklist, a Rotina e a visão da equipe. */
export function fonteParcialDeProduto(fontes: Record<Frente, Fonte> | null | undefined, slot: string) {
  return !!fontes && SLOTS_DE_PRODUTO.includes(slot) && fontes.produtos?.estado !== "automatico";
}
/** A frente de cada relatório (para o dia e quem envia, na lista de obrigações). */
export const frenteDoSlot = (slot: string): Frente | null => SLOT_FRENTE[slot] ?? null;
/** O dia da semana em que o relatório semanal vence nesta loja (1 = segunda … 7 = domingo). Padrão: sábado. */
export const diaDoRelatorio = (fontes: Record<Frente, Fonte> | null | undefined, slot: string) => {
  const f = SLOT_FRENTE[slot];
  const d = f ? fontes?.[f]?.dia_semana : null;
  return d && d >= 1 && d <= 7 ? d : 6;
};
export const NOME_DIA = ["", "segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
/** Salva o dia e quem envia de uma frente (a dona ou a equipe), sem mexer no resto do mapa de fontes. */
export async function salvarAgendaFonte(portalId: string, frente: Frente, dia: number | null, quem: "dono" | "operador" | null) {
  const { error } = await sb().rpc("fonte_agenda_salvar", { p_portal: portalId, p_frente: frente, p_dia: dia, p_quem: quem });
  if (error) throw new Error(error.message);
}

/** As frentes que a loja informa à mão, um número por semana. */
export const frentesManuais = (fontes: Record<Frente, Fonte> | null | undefined) =>
  FRENTES.filter((f) => f.manual !== "—" && fontes?.[f.id]?.registrado && fontes[f.id].estado === "manual");
