// Reconquista: a lista de clientes que a equipe tira da análise para a dona decidir, uma a uma,
// o que sabe da cliente, quem fala com ela (uma vendedora, ela mesma ou ninguém) e o que fazer.
import { supabaseBrowser as sb } from "@/lib/supabase/client";

export type ClienteReconquista = {
  id: string; portal_id: string; loja: string | null; lista: string; nome: string; situacao: string;
  valor: number | null; ultima: string | null; vendedora: string; gosta: string; tamanho: string; levou: string; ordem: number;
  conferido: boolean; sabe: string; quem: string; decisao: string; atualizado_em: string | null;
};

/** Quem fala com a cliente, além das vendedoras. */
export const EU = "Eu mesma";
export const NINGUEM = "Não falar com ela";

export async function buscarReconquista(portalId: string, loja = "") {
  let q = sb().from("loja_reconquista").select("*").eq("portal_id", portalId);
  if (loja) q = q.or(`loja.is.null,loja.eq.${JSON.stringify(loja)}`);
  const { data, error } = await q.order("lista").order("ordem");
  if (error) throw new Error(error.message);
  return (data ?? []) as ClienteReconquista[];
}

/** Grava a decisão da dona (só os campos dela). */
export async function salvarReconquista(id: string, p: Partial<Pick<ClienteReconquista, "conferido" | "sabe" | "quem" | "decisao">>) {
  const { error } = await sb().rpc("reconquista_salvar", {
    p_id: id, p_conferido: p.conferido ?? null, p_sabe: p.sabe ?? null, p_quem: p.quem ?? null, p_decisao: p.decisao ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Andamento das chamadas da lista com prazo (tipo resgate com "ate") por pessoa: quantas já chamou de quantas e até quando. */
export async function andamentoChamadas(portalId: string) {
  const { data, error } = await sb().from("loja_chamar").select("pessoa_id, chamado_em, ate").eq("portal_id", portalId).eq("tipo", "resgate").not("ate", "is", null);
  if (error) throw error;
  const por: Record<string, { feitas: number; total: number; ate: string | null }> = {};
  for (const r of (data ?? []) as { pessoa_id: string; chamado_em: string | null; ate: string | null }[]) {
    const p = (por[r.pessoa_id] ??= { feitas: 0, total: 0, ate: null });
    p.total++; if (r.chamado_em) p.feitas++;
    if (r.ate && (!p.ate || r.ate > p.ate)) p.ate = r.ate;
  }
  return por;
}
