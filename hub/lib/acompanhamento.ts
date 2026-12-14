"use client";

// Plano de acompanhamento mentorados 2026 (Empresa). Só a equipe vê.
// Uma linha por loja (dor, desejo, entrega que garante, marcos) e um bloco geral de contexto.
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarCarteira, contratoAtual, type Loja } from "@/lib/carteira";
import { diasAte, hoje } from "@/lib/formato";

export type Marco = { id: string; data: string | null; quando: string; texto: string; feito: boolean };
export type PlanoLoja = { portal_id: string; dor: string | null; desejo: string | null; entrega: string | null; marcos: Marco[]; obs: string | null };
export type Geral = {
  titulo?: string;
  resumo?: string[];
  dores?: { dor: string; lojas: string; exemplos: string }[];
  desejos?: { desejo: string; lojas: string; voz: string }[];
  contrato?: { intro: string; colunas: string[]; linhas: string[][]; consultorias: string; alerta: string };
  rotina?: string[];
  decisoes?: { id: string; texto: string; feito: boolean }[];
  fonte?: string;
};
export type LinhaPlano = { loja: Loja; plano: string; fim: string | null; p: PlanoLoja | null };

export const ID_GERAL = "2026";

export async function buscarAcompanhamento() {
  const sb = supabaseBrowser();
  const [carteira, { data: linhas }, { data: geral }] = await Promise.all([
    buscarCarteira(),
    sb.from("acompanhamento_lojas").select("*"),
    sb.from("acompanhamento_geral").select("conteudo").eq("id", ID_GERAL).maybeSingle(),
  ]);
  const porLoja = new Map(((linhas ?? []) as PlanoLoja[]).map((x) => [x.portal_id, x]));
  const lojas: LinhaPlano[] = carteira.lojas
    .filter((l) => l.ativo && (l.fichas?.situacao ?? "Em andamento") !== "Finalizada")
    .map((l) => {
      const c = contratoAtual(l);
      const planoId = l.fichas?.plano_id ?? c?.plano_id ?? null;
      return { loja: l, plano: carteira.planos.find((p) => p.id === planoId)?.nome ?? "", fim: c?.fim ?? null, p: porLoja.get(l.id) ?? null };
    })
    // Quem acaba primeiro vem primeiro; sem data no fim.
    .sort((a, b) => (a.fim ?? "9999").localeCompare(b.fim ?? "9999"));
  return { lojas, geral: ((geral?.conteudo ?? {}) as Geral) };
}

export async function salvarPlanoLoja(portal_id: string, dados: Partial<Omit<PlanoLoja, "portal_id">>) {
  const { error } = await supabaseBrowser().from("acompanhamento_lojas")
    .upsert({ portal_id, ...dados, updated_at: new Date().toISOString() }, { onConflict: "portal_id" });
  if (error) throw error;
}

export async function salvarGeral(conteudo: Geral) {
  const { error } = await supabaseBrowser().from("acompanhamento_geral")
    .upsert({ id: ID_GERAL, conteudo, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw error;
}

/** Situação do marco: feito, atrasado (passou da data), da semana (até 7 dias) ou mais adiante. */
export function situacaoMarco(m: Marco): "feito" | "atrasado" | "semana" | "adiante" {
  if (m.feito) return "feito";
  if (!m.data) return "adiante";
  const d = diasAte(m.data);
  if (d < 0) return "atrasado";
  return d <= 7 ? "semana" : "adiante";
}

/** Momento do contrato: 60 dias antes = checkpoint; 30 dias antes = renovação. */
export function momentoContrato(fim: string | null) {
  if (!fim) return null;
  const d = diasAte(fim);
  if (d < 0) return { rotulo: "contrato venceu", classe: "erro" };
  if (d <= 30) return { rotulo: "conversa de renovação", classe: "erro" };
  if (d <= 60) return { rotulo: "checkpoint de 60 dias", classe: "alerta" };
  return null;
}

/** Esconde os valores em R$ de um texto (os números só aparecem com um clique). */
export function semValores(t: string | null | undefined) {
  return (t ?? "").replace(/R\$\s?[\d.,]+(\s?(mil|mi))?(\s?[–-]\s?[\d.,]+(\s?(mil|mi))?)?/g, "R$ •••••");
}

export const mesDe = (d: string | null) => d ? d.slice(0, 7) : "sem data";
export { hoje };
