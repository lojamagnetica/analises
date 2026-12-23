"use client";

// Situação das lojas para a equipe: UMA fonte (lojas_situacao no banco, migração 0347).
// Termômetro exibido = o da regra; o ajuste à mão só vale com motivo e por 7 dias, marcado como ajuste.
// Precisa de atenção = termômetro Vermelho/Amarelo, mais de 7 dias sem conversa ou 14+ dias sem entrar.
import { supabaseBrowser } from "@/lib/supabase/client";

export type SituacaoLoja = {
  portal_id: string; loja: string; cs_acompanha: boolean;
  termometro: "Verde" | "Amarelo" | "Vermelho" | string; termometro_origem: "regra" | "ajuste"; termometro_desde: string | null;
  ajuste_motivo: string | null; ajuste_ate: string | null;
  regra_cor: string; regra_desde: string | null; regra_motivos: unknown; manual: string | null;
  ultima_conversa: string | null; dias_sem_conversa: number | null; ultimo_acesso: string | null; dias_sem_acesso: number | null;
  precisa_atencao: boolean; motivos_atencao: string[];
};

export const REGRA_ATENCAO = "Termômetro Vermelho ou Amarelo, mais de 7 dias sem conversa ou 14 dias ou mais sem entrar no portal";

export async function buscarSituacao(): Promise<Map<string, SituacaoLoja>> {
  const { data, error } = await supabaseBrowser().rpc("lojas_situacao");
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as SituacaoLoja[]).map((s) => [s.portal_id, s]));
}

/** Texto curto de onde veio a cor: "pela regra" ou "ajuste à mão até 30/12: motivo". */
export function origemDoTermometro(s: SituacaoLoja | null | undefined) {
  if (!s) return "";
  if (s.termometro_origem === "ajuste") {
    const ate = s.ajuste_ate ? s.ajuste_ate.slice(8, 10) + "/" + s.ajuste_ate.slice(5, 7) : "";
    return `ajuste à mão${ate ? ` até ${ate}` : ""}${s.ajuste_motivo ? `: ${s.ajuste_motivo}` : ""}`;
  }
  return "pela regra";
}
