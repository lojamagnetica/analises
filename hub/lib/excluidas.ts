"use client";

// "Excluir" em Revisar e liberar: o item sai das pendências de toda a equipe e a loja continua sem ver. Nenhum texto é
// apagado; fica guardado quem tirou e quando (liberacoes_excluidas), e dá para trazer de volta.
import { supabaseBrowser } from "@/lib/supabase/client";

export type Excluida = { chave: string; portal_id: string | null; tipo: string; titulo: string; por: string | null; em: string };
const sb = () => supabaseBrowser();

export async function buscarExcluidas(): Promise<Excluida[]> {
  const { data, error } = await sb().from("liberacoes_excluidas").select("chave, portal_id, tipo, titulo, por, em").is("desfeito_em", null).order("em", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Excluida[];
}
/** As chaves fora da lista. Se a consulta falhar, nada some: a pendência continua aparecendo. */
export const chavesExcluidas = async () => new Set((await buscarExcluidas().catch(() => [])).map((x) => x.chave));

export async function guardarExcluida(x: Omit<Excluida, "em">) {
  const { data, error } = await sb().from("liberacoes_excluidas").upsert({ ...x, em: new Date().toISOString(), desfeito_em: null }, { onConflict: "chave" }).select("chave");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não excluiu: nada mudou no banco.");
}
export async function tirarExcluida(chave: string) {
  const { data, error } = await sb().from("liberacoes_excluidas").update({ desfeito_em: new Date().toISOString() }).eq("chave", chave).select("chave");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não voltou: nada mudou no banco.");
}
