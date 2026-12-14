"use client";

// Modelos de carrossel da equipe: todo mês sai um lote novo por nicho (tabela modelos_mes). Rascunho até a Camilla liberar;
// liberado, aparece em "Modelos do mês" no Montador de carrossel das lojas daquele nicho.
import { supabaseBrowser } from "@/lib/supabase/client";
import type { ModeloMes, SlideModelo } from "@/lib/montador";

const sb = () => supabaseBrowser();
const ok = async (p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) throw new Error(error.message); };

export async function listarModelos() {
  const { data, error } = await sb().from("modelos_mes").select("*").order("mes", { ascending: false }).order("segmento").order("ordem");
  if (error) throw new Error(error.message);
  return (data ?? []) as ModeloMes[];
}

export type ModeloNovo = { mes: string; segmento: string; ordem: number; nome: string; descricao: string | null; referencia_url: string | null; slides: SlideModelo[] };
export async function salvarModelo(id: string | null, m: ModeloNovo) {
  if (id) await ok(sb().from("modelos_mes").update(m).eq("id", id));
  else await ok(sb().from("modelos_mes").insert({ ...m, liberado: false }));
}
export const excluirModelo = (id: string) => ok(sb().from("modelos_mes").delete().eq("id", id));
/** Libera (ou volta para rascunho) os modelos de um nicho no mês, de uma vez. */
export const liberarLote = (mes: string, segmento: string, liberado: boolean) =>
  ok(sb().from("modelos_mes").update({ liberado }).eq("mes", mes).eq("segmento", segmento));
export const liberarModelo = (id: string, liberado: boolean) => ok(sb().from("modelos_mes").update({ liberado }).eq("id", id));

/** Slides em texto, um por linha: "capa | chamada pequena | título | linha de cima | dica da foto". */
export function slidesParaTexto(s: SlideModelo[]) {
  return s.map((x) => [x.tipo, x.kic, x.tit, x.pre, x.dica ?? ""].join(" | ")).join("\n");
}
export function textoParaSlides(t: string): SlideModelo[] {
  return t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [tipo, kic, tit, pre, dica] = l.split("|").map((x) => x.trim());
    return { tipo: (tipo || "post") as SlideModelo["tipo"], kic: kic ?? "", tit: tit ?? "", pre: pre ?? "", ...(dica ? { dica } : {}) };
  });
}
