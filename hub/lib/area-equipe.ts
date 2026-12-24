"use client";

// Área da equipe (administração da gestora/lojista): pendências do caixa (venda sem vendedora), leitura do time
// (funil da Lista da vez, mensagem × compra, carteira) e as mensagens prontas que as vendedoras mandam.
// As contas ficam no banco (caixa_sem_vendedora, equipe_leitura, mensagem_da_loja); aqui só busca e formata.
import { supabaseBrowser } from "@/lib/supabase/client";
import { somarDias } from "@/lib/acoes-mes";
import { segundaDa } from "@/lib/rotina";
import { hoje } from "@/lib/formato";

const sb = () => supabaseBrowser();

// ───── B1. Venda sem vendedora identificada ─────
export type SemVendedora = { caixa_id: string; dia: string; loja: string; situacao: "sem_vendedora" | "sem_identificar"; valor: number; nomes: string[] };
export async function buscarSemVendedora(portalId: string, de: string, ate: string): Promise<SemVendedora[]> {
  const { data, error } = await sb().rpc("caixa_sem_vendedora", { p_portal: portalId, p_de: de, p_ate: ate });
  if (error) throw new Error(error.message);
  return ((data ?? []) as SemVendedora[]).map((x) => ({ ...x, valor: Number(x.valor) }));
}
/** A frase da pendência, para a gestora corrigir (no Fechamento de caixa daquele dia). */
export const textoSemVendedora = (x: SemVendedora) =>
  x.situacao === "sem_vendedora" ? "Caixa sem a venda por vendedora: ninguém do time vê esta venda nos números"
    : `Venda que não chegou a ninguém do time: ${x.nomes.join(", ")}. Ligue cada nome à pessoa certa no Fechamento de caixa`;

// ───── C. Leitura do time ─────
export type TipoMensagem = "pos_venda" | "resgate" | "aniversario";
export type LinhaMensagem = { para_chamar: number; chamadas: number; compras: number };
export type LeituraVendedora = {
  id: string; nome: string; loja: string;
  funil: { atendimentos: number; vendas: number; conversao: number | null; motivo: string | null };
  mensagens: Record<TipoMensagem, LinhaMensagem>;
  /** A missão DELA na semana (individual ou a do time) e o andamento. */
  missao: { enviadas: number; respostas: number; vendas: number; foco?: string | null; individual?: boolean | null } | null;
};
export async function buscarLeituraTime(portalId: string, de: string, ate: string, loja?: string): Promise<LeituraVendedora[]> {
  const { data, error } = await sb().rpc("equipe_leitura", { p_portal: portalId, p_de: de, p_ate: ate, p_loja: loja || null });
  if (error) throw new Error(error.message);
  return (data ?? []) as LeituraVendedora[];
}
export const NOME_MENSAGEM: Record<TipoMensagem, string> = { pos_venda: "Pós-venda", resgate: "Resgate (sumidas)", aniversario: "Aniversário" };

/** Soma da carteira de uma pessoa (todas as mensagens juntas). */
export function carteira(v: LeituraVendedora) {
  const t = { para_chamar: 0, chamadas: 0, compras: 0 };
  for (const k of Object.keys(NOME_MENSAGEM) as TipoMensagem[]) {
    const m = v.mensagens?.[k];
    if (!m) continue;
    // Chamada no período de lista que nasceu antes dele também conta como "para chamar" (nunca passa de 100%).
    t.para_chamar += Math.max(m.para_chamar, m.chamadas); t.chamadas += m.chamadas; t.compras += m.compras;
  }
  return t;
}

/** Quem não está cuidando da carteira: tinha cliente para chamar e não chamou ninguém (ou chamou menos da metade). */
export function cuidaDaCarteira(v: LeituraVendedora): "zerada" | "metade" | "ok" | "sem_lista" {
  const c = carteira(v);
  if (!c.para_chamar) return c.chamadas ? "ok" : "sem_lista";
  if (!c.chamadas) return "zerada";
  return c.chamadas * 2 < c.para_chamar ? "metade" : "ok";
}

/** A frase de Pessoas (a mesma regra da tela da gestora, da Leitura da semana e da visão por loja da equipe). */
export function frasePessoas(lista: LeituraVendedora[]) {
  if (!lista.length) return null;
  const at = lista.reduce((s, v) => s + v.funil.atendimentos, 0);
  const vd = lista.reduce((s, v) => s + v.funil.vendas, 0);
  const zeradas = lista.filter((v) => cuidaDaCarteira(v) === "zerada").map((v) => v.nome);
  const compras = lista.reduce((s, v) => s + carteira(v).compras, 0);
  const partes: string[] = [];
  if (at) partes.push(`${at} atendimentos na Lista da vez, ${vd} vendas (${Math.round((100 * vd) / at)}%)`);
  if (compras) partes.push(`${compras} ${compras === 1 ? "compra veio" : "compras vieram"} de mensagem do time`);
  if (zeradas.length) partes.push(`${zeradas.join(", ")} não ${zeradas.length === 1 ? "chamou" : "chamaram"} ninguém da carteira`);
  return partes.length ? partes.join(" · ") : "Sem atendimento na Lista da vez nem cliente chamada no período";
}

export type Periodo = { id: string; nome: string; de: string; ate: string };
export function periodos(hj = hoje()): Periodo[] {
  const seg = segundaDa(hj);
  return [
    { id: "semana", nome: "Esta semana", de: seg, ate: hj },
    { id: "passada", nome: "Semana passada", de: somarDias(seg, -7), ate: somarDias(seg, -1) },
    { id: "mes", nome: "Este mês", de: `${hj.slice(0, 7)}-01`, ate: hj },
    { id: "30", nome: "Últimos 30 dias", de: somarDias(hj, -29), ate: hj },
  ];
}

// ───── D2. Mensagens prontas da loja ─────
export type TipoPronta = "pos_venda" | "resgate" | "aniversario" | "missao_semana";
export const MENSAGENS_PRONTAS: { tipo: TipoPronta; nome: string; quando: string; padrao: string }[] = [
  { tipo: "pos_venda", nome: "Pós-venda", quando: "No dia da compra, para cada cliente que comprou com a vendedora.",
    padrao: "Oi, {nome}! Aqui é a {consultora}, da {loja}. Foi um prazer te receber. Salva o meu número que eu te aviso das novidades e te ajudo no que precisar ✨" },
  { tipo: "resgate", nome: "Resgate (clientes sumidas)", quando: "As 10 clientes que não compram há mais de 60 dias, todo dia.",
    padrao: "Oi, {nome}! Aqui é a {consultora}, da {loja}. Lembrei de você: chegou coleção nova com muita coisa no seu estilo. Te mando as fotos ou você já consegue vir na loja ver tudo e provar?" },
  { tipo: "aniversario", nome: "Aniversário", quando: "No dia do aniversário da cliente (só o parabéns, sem vender).",
    padrao: "Oi, {nome}! Aqui é a {consultora}, da {loja}. Feliz aniversário! 🎉 Que o seu novo ano venha leve e cheio de bons dias." },
  { tipo: "missao_semana", nome: "Missão da semana", quando: "A mensagem que abre a missão da semana nova (dá para ajustar em cada missão).",
    padrao: "Oi, {nome}! Aqui é a {consultora}, da {loja}. Lembrei de você com as novidades. Separei umas peças que combinam com o que você já levou. Já posso te mandar as fotos no tamanho certo? Ou, se você conseguir vir aqui na loja, vai ser um prazer te receber." },
];
export type MensagemDaLoja = { tipo: TipoPronta; texto: string; atualizado_por: string | null; atualizado_em: string };
export async function buscarMensagens(portalId: string): Promise<MensagemDaLoja[]> {
  const { data } = await sb().from("loja_mensagens").select("tipo, texto, atualizado_por, atualizado_em").eq("portal_id", portalId);
  return (data ?? []) as MensagemDaLoja[];
}
/** Salva a mensagem da loja (texto igual ao modelo ou vazio = volta ao modelo do método). Fica no registro. */
export async function salvarMensagem(portalId: string, tipo: TipoPronta, texto: string) {
  const { error } = await sb().rpc("mensagem_salvar", { p_portal: portalId, p_tipo: tipo, p_texto: texto });
  if (error) throw new Error(error.message);
}
/** Como a vendedora vai ver (exemplo com nomes de mentira). */
export const exemplo = (texto: string, loja: string) => texto.replaceAll("{nome}", "Ana").replaceAll("{consultora}", "Bia").replaceAll("{loja}", loja || "sua loja");

// ───── D3. Quem nunca entrou ─────
export const nuncaEntrou = (p: { ultimo_acesso: string | null; ativo?: boolean }) => p.ativo !== false && !p.ultimo_acesso;
