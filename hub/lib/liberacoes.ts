"use client";

// Liberações: o padrão (dez/2026). Uma porteira, três naturezas, e nenhuma muda sozinha:
// - assinatura: só a Camilla libera, pelos fluxos próprios (Diagnóstico, Leitura, Análise do Instagram…);
// - operacional: a Claudia libera quando o checklist que o Hub confere está completo; a Camilla vê depois e pode recolher;
// - rotina: nasce pronta (resumo de reunião gravada se libera sozinho em 48h), nada a liberar.
// Decisões (pedidos da CS) e combinados têm as filas deles. Nenhum contador soma naturezas diferentes.
import { supabaseBrowser } from "@/lib/supabase/client";
import { diasUteis } from "@/lib/diagnostico-preparo";
import { chavesExcluidas } from "@/lib/excluidas";

export type Natureza = "assinatura" | "operacional" | "rotina" | "decisao" | "combinado";

/** A natureza de cada tipo de item (decisão da Camilla em 18/12/2026). Tipo novo sem natureza = assinatura (nunca desce sozinho). */
export const NATUREZA: Record<string, Natureza> = {
  "Preparação do Diagnóstico": "assinatura",
  "Preparação do Diagnóstico (montagem)": "operacional",
  "Diagnóstico": "assinatura",
  "Gestão estratégica": "assinatura",
  "Análise do Instagram": "assinatura",
  "Plano do mês": "assinatura",
  "Nossa história": "assinatura",
  "Leitura da semana": "assinatura",
  "Ação do Mês": "assinatura",
  "Pauta quente": "assinatura",
  "Modelos para revisar": "assinatura",
  "Campanha planejada pela loja": "operacional",
  "Reunião de gestão": "operacional",
  "Reunião gravada": "rotina",
  "Pedido da CS": "decisao",
  "Decisão": "decisao",
  "Combinados para revisar": "combinado",
  "Meu compromisso": "combinado",
};
export const naturezaDe = (tipo: string): Natureza => NATUREZA[tipo] ?? "assinatura";

/** Idade em dias úteis: 3 = destaque; 5 = estouro de prazo (vai para o topo do Meu dia). */
export function idadeUtil(desde: string | null | undefined) {
  const n = diasUteis(desde);
  return { n, texto: n === 0 ? "de hoje" : `há ${n} ${n === 1 ? "dia útil" : "dias úteis"}`, destaque: n >= 3, estouro: n >= 5 };
}

// ───── Operacional: checklist conferido pelo Hub (no banco), liberar e recolher ─────

export type TipoOperacional = "placar" | "campanha" | "reuniao_gestao";
export const NOME_OPERACIONAL: Record<TipoOperacional, string> = { placar: "Placar dos 90 dias", campanha: "Campanha", reuniao_gestao: "Reunião de gestão" };

const sb = () => supabaseBrowser();

/** O que falta no checklist (lista vazia = pode liberar). A mesma conta que o banco faz antes de liberar. */
export async function checklist(tipo: TipoOperacional, id: string): Promise<string[]> {
  const { data, error } = await sb().rpc("checklist_operacional", { p_tipo: tipo, p_id: id });
  if (error) throw new Error(error.message);
  return (data ?? []) as string[];
}

/** Libera (a Claudia ou a Camilla). O banco recusa se o checklist não estiver completo; fica registrado. */
export async function liberarOperacional(tipo: TipoOperacional, id: string) {
  const { data, error } = await sb().rpc("liberar_operacional", { p_tipo: tipo, p_id: id });
  if (error) throw new Error(error.message.replace(/^Checklist incompleto: /, "Falta completar: "));
  if (!data) throw new Error("Não liberou: nada mudou no banco.");
  return data as string;
}

/** Recolher (só a Camilla): volta para rascunho, nenhum texto é apagado. */
export async function recolherLiberacao(registro: string, motivo?: string) {
  const { error } = await sb().rpc("recolher_liberacao", { p_registro: registro, p_motivo: motivo ?? null });
  if (error) throw new Error(error.message);
}

export type Liberacao = {
  id: string; tipo: string; item_id: string; portal_id: string | null; titulo: string | null;
  liberado_por_nome: string | null; liberado_em: string; recolhido_em: string | null; motivo_recolher: string | null;
};

/** O que foi liberado pela trilha operacional (o quê, em qual loja, quando, por quem): o resumo da Camilla. */
export async function buscarLiberacoes(dias = 30): Promise<Liberacao[]> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  const { data, error } = await sb().from("liberacoes_registro").select("id, tipo, item_id, portal_id, titulo, liberado_por_nome, liberado_em, recolhido_em, motivo_recolher")
    .eq("natureza", "operacional").gte("liberado_em", desde).order("liberado_em", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Liberacao[];
}

export type ItemOperacional = {
  chave: string; tipo: TipoOperacional; id: string; portal: string; titulo: string; quando: string | null;
  /** Onde a Claudia completa o que falta. */ destino?: string; href?: string;
};

/** A fila da Claudia: tudo o que é operacional e ainda não foi liberado. */
export async function buscarOperacionais(): Promise<{ itens: ItemOperacional[]; ativos: Map<string, string> }> {
  const s = sb();
  const [fora, portais, ciclos, camp, reun] = await Promise.all([
    chavesExcluidas(),
    s.from("portais").select("id, loja").eq("ativo", true),
    s.from("loja_ciclo").select("portal_id, updated_at").eq("liberado", false),
    s.from("loja_campanhas").select("id, portal_id, nome, inicio, planejada, updated_at").eq("status", "rascunho"),
    s.from("loja_reunioes").select("id, portal_id, tipo, data, dados").neq("tipo", "planejamento").gte("data", new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10)),
  ]);
  const ativos = new Map((portais.data ?? []).map((p) => [p.id as string, p.loja as string]));
  const da = (id: string) => ativos.has(id);
  const NOMES: Record<string, string> = { analise_semana: "Análise da semana", feedback_time: "Feedback do time", mensal: "Reunião do mês", analise: "Análise do mês" };
  const itens: ItemOperacional[] = [
    ...((ciclos.data ?? []) as { portal_id: string; updated_at: string }[]).filter((c) => da(c.portal_id)).map((c) => ({
      chave: `pl${c.portal_id}`, tipo: "placar" as const, id: c.portal_id, portal: c.portal_id, titulo: "Placar dos 90 dias", quando: c.updated_at, destino: "/ciclo",
    })),
    ...((camp.data ?? []) as { id: string; portal_id: string; nome: string; inicio: string | null; planejada: boolean | null; updated_at: string }[]).filter((c) => da(c.portal_id)).map((c) => ({
      chave: `cp${c.id}`, tipo: "campanha" as const, id: c.id, portal: c.portal_id, quando: c.updated_at,
      titulo: `${c.planejada ? "Campanha planejada pela loja" : "Campanha"}: ${c.nome}`,
      destino: c.planejada ? `/campanha/planejar?id=${c.id}` : `/campanha?id=${c.id}`,
    })),
    ...((reun.data ?? []) as { id: string; portal_id: string; tipo: string; data: string; dados: { validado?: boolean } | null }[])
      .filter((r) => !r.dados?.validado && da(r.portal_id) && NOMES[r.tipo]).map((r) => ({
        chave: `rg${r.id}`, tipo: "reuniao_gestao" as const, id: r.id, portal: r.portal_id, quando: r.data, titulo: `${NOMES[r.tipo]} (reunião de gestão)`, destino: "/consultoria/reunioes",
      })),
  ];
  // O que a Camilla excluiu em Revisar e liberar sai também da fila da Claudia.
  return { itens: itens.filter((i) => !fora.has(i.chave)), ativos };
}

// ───── Estado por área (item 5) ─────

export type EstadoArea = "nao_montada" | "em_montagem" | "liberada" | "nao_se_aplica";
export const NOME_ESTADO_AREA: Record<EstadoArea, string> = { nao_montada: "Não montada", em_montagem: "Em montagem", liberada: "Liberada", nao_se_aplica: "Não se aplica" };
export type AreaEstado = { portal_id: string; area: string; estado: EstadoArea; evidencia: string | null; falta: string | null; falta_de: "equipe" | "loja" | null; passo_loja: string | null };

/** As áreas do portal, na ordem do menu (os ids são as "áreas" do Menu). */
export const AREAS_PORTAL: { id: string; nome: string }[] = [
  { id: "loja", nome: "Minha loja e Diagnóstico" }, { id: "marca", nome: "Marca" }, { id: "gestao", nome: "Caixa e resultado" },
  { id: "estoque", nome: "Estoque e compras" }, { id: "pessoas", nome: "Pessoas" }, { id: "vendas", nome: "Campanhas" },
  { id: "clientes", nome: "Clientes" }, { id: "conteudo", nome: "Conteúdo" }, { id: "jornada", nome: "Minha mentoria" }, { id: "consultoria", nome: "Minha consultoria" },
  { id: "plano_mensal", nome: "Plano Mensal" },
];

/** Libera uma área (trilha de montagem): o banco recusa se a fonte registrada da área está "sem fonte". */
export async function liberarArea(portalId: string, area: string) {
  const { data, error } = await sb().rpc("liberar_area", { p_portal: portalId, p_area: area });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Não liberou: nada mudou no banco.");
}

/** Que frente do mapa de fontes alimenta cada área (área sem fonte não é liberada). */
export const FRENTE_DA_AREA: Record<string, ("vendas" | "estoque" | "clientes")[]> = { gestao: ["vendas"], estoque: ["estoque"], clientes: ["clientes"] };

/** O estado da área COMO VALE NO PORTAL (regra única da ficha e do portal): com cadeado (portais.menu_trancado),
 *  a área está fechada para a loja, qualquer que seja o estado gravado; sem cadeado, vale o estado. */
export function estadoNoPortal(e: Pick<AreaEstado, "area" | "estado">, trancados: string[]): { rotulo: string; aberta: boolean; cadeado: boolean } {
  if (trancados.includes(e.area)) return { rotulo: "Com cadeado (a loja vê bloqueada)", aberta: false, cadeado: true };
  return { rotulo: NOME_ESTADO_AREA[e.estado], aberta: e.estado === "liberada", cadeado: false };
}

/** Tira o cadeado de uma área já liberada (a ficha e o portal passam a dizer "Liberada"). Confere o retorno. */
export async function tirarCadeado(portalId: string, area: string) {
  const { data: p, error: e1 } = await sb().from("portais").select("menu_trancado").eq("id", portalId).maybeSingle();
  if (e1) throw new Error(e1.message);
  const lista = ((p?.menu_trancado ?? []) as string[]).filter((x) => x !== area);
  const { data, error } = await sb().from("portais").update({ menu_trancado: lista }).eq("id", portalId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não tirou o cadeado: nada mudou no banco.");
}

export async function buscarEstadosDaLoja(portalId: string): Promise<AreaEstado[]> {
  const { data, error } = await sb().from("loja_area_estado").select("portal_id, area, estado, evidencia, falta, falta_de, passo_loja").eq("portal_id", portalId);
  if (error) throw new Error(error.message);
  return (data ?? []) as AreaEstado[];
}

/** Onde a loja dá o passo de cada área (o cartão leva para lá; essa página nunca fica atrás do cartão). */
export const PASSO_DA_AREA: Record<string, { href: string; botao: string }> = {
  loja: { href: "/personalizacao", botao: "Preencher os Dados da loja" },
  gestao: { href: "/gestao/caixa", botao: "Abrir o Fechamento de caixa" },
  clientes: { href: "/gestao/caixa", botao: "Abrir o Fechamento de caixa" },
  pessoas: { href: "/pessoas", botao: "Cadastrar o time" },
  estoque: { href: "/estoque-compras/relatorios#relatorios", botao: "Mandar o estoque" },
  marca: { href: "/marca", botao: "Abrir a Marca" },
  conteudo: { href: "/conteudo", botao: "Abrir o Conteúdo" },
};
export const paginaDoPasso = (caminho: string) => Object.values(PASSO_DA_AREA).some((p) => caminho === p.href || caminho.startsWith(p.href + "/"));

/** No portal da loja: a área está fechada por estado? "loja" = cartão com o passo dela; "some" = a loja não vê (falta da equipe ou não se aplica). */
export function fechadaPorEstado(e: AreaEstado | undefined): "loja" | "some" | null {
  if (!e || e.estado === "liberada") return null;
  if (e.estado === "nao_se_aplica") return "some";
  return e.falta_de === "loja" ? "loja" : "some";
}
