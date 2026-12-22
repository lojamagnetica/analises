// Decomposição do mês em semanas (método da Camilla). Dos 3 blocos do Plano Mensal o sistema PREPARA um rascunho:
// cada semana com foco, ação (CAMPANHA, PARADO, NOVIDADE ou VENDA/CARTEIRA) e categorias alvo. A Camilla edita e
// libera; só então cada semana vira item do Plano Mensal (plano_mensal_itens, origem "semana"), que alimenta a Sua
// semana e a Programação da semana. Rascunho e liberação ficam em loja_plano_mes.dados.semanas_metodo[loja].
import { supabaseBrowser } from "@/lib/supabase/client";
import { FRENTE_DA_ACAO, textoDaSemana, type SemanaMetodo, type SemanasDaLoja } from "@/lib/plano-semanas-calculo";
export * from "@/lib/plano-semanas-calculo";

const sb = () => supabaseBrowser();

async function lerDados(portalId: string, mes: string) {
  const { data, error } = await sb().from("loja_plano_mes").select("dados").eq("portal_id", portalId).eq("mes", mes).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Este mês ainda não tem plano. Comece pelo Planeje do mês.");
  return (data.dados ?? {}) as Record<string, unknown> & { semanas_metodo?: Record<string, SemanasDaLoja> };
}
async function gravarDados(portalId: string, mes: string, dados: Record<string, unknown>) {
  const { data, error } = await sb().from("loja_plano_mes").update({ dados, updated_at: new Date().toISOString() }).eq("portal_id", portalId).eq("mes", mes).select("mes");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não gravou: nada mudou no banco.");
}

/** Guarda o rascunho das semanas da loja (a loja não vê enquanto não for liberado). */
export async function salvarRascunhoSemanas(portalId: string, mes: string, loja: string, semanas: SemanaMetodo[]) {
  const dados = await lerDados(portalId, mes);
  const todas = { ...(dados.semanas_metodo ?? {}) };
  todas[loja] = { ...(todas[loja] ?? {}), semanas, editado_em: new Date().toISOString() };
  await gravarDados(portalId, mes, { ...dados, semanas_metodo: todas });
}

/** Libera: cada semana vira (ou atualiza) o item do Plano Mensal, com o prazo no fim da semana. */
export async function liberarSemanas(portalId: string, mes: string, loja: string, quem: string) {
  const dados = await lerDados(portalId, mes);
  const s = dados.semanas_metodo?.[loja];
  if (!s?.semanas?.length) throw new Error("Prepare as semanas antes de liberar.");
  let q = sb().from("plano_mensal_itens").select("id, ordem").eq("portal_id", portalId).eq("mes", mes).eq("origem", "semana");
  q = loja ? q.eq("loja", loja) : q.is("loja", null);
  const { data: ja, error: e1 } = await q;
  if (e1) throw new Error(e1.message);
  for (const sem of s.semanas) {
    const campos = { frente: FRENTE_DA_ACAO[sem.acao], tipo: "marco" as const, texto: textoDaSemana(sem), prazo: sem.ate };
    const existe = (ja ?? []).find((x) => x.ordem === sem.n);
    const r = existe
      ? await sb().from("plano_mensal_itens").update(campos).eq("id", existe.id).select("id")
      : await sb().from("plano_mensal_itens").insert({ ...campos, portal_id: portalId, mes, ordem: sem.n, origem: "semana", status: "aberto", loja: loja || null, criado_por: quem }).select("id");
    if (r.error) throw new Error(r.error.message);
    if (!r.data?.length) throw new Error("Não gravou a semana: nada mudou no banco.");
  }
  const todas = { ...(dados.semanas_metodo ?? {}) };
  todas[loja] = { ...s, liberada_em: new Date().toISOString(), liberada_por: quem };
  await gravarDados(portalId, mes, { ...dados, semanas_metodo: todas });
}
