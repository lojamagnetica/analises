"use client";

// Modelos de carrossel da equipe: todo mês sai um lote novo por nicho (tabela modelos_mes). Rascunho até a Camilla liberar;
// liberado, aparece em "Modelos do mês" no Montador de carrossel das lojas daquele nicho.
import { supabaseBrowser } from "@/lib/supabase/client";
import type { ModeloData, ModeloMes, SlideModelo } from "@/lib/montador";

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

// Datas comemorativas (tabela modelos_datas): Dia das Mães, Dia dos Pais, Estamos contratando… Pelo menos 5 modelos por data,
// com foto de exemplo nos slides. Rascunho até a Camilla liberar; liberado, aparece em "Datas comemorativas" no Montador.
export async function listarDatas() {
  const { data, error } = await sb().from("modelos_datas").select("*").order("data_comemorativa").order("ordem");
  if (error) throw new Error(error.message);
  return (data ?? []) as ModeloData[];
}
export type DataNova = { data_comemorativa: string; segmento: string; ordem: number; nome: string; descricao: string | null; referencia_url: string | null; slides: SlideModelo[] };
export async function salvarData(id: string | null, m: DataNova) {
  if (id) await ok(sb().from("modelos_datas").update(m).eq("id", id));
  else await ok(sb().from("modelos_datas").insert({ ...m, liberado: false }));
}
export const excluirData = (id: string) => ok(sb().from("modelos_datas").delete().eq("id", id));
export const liberarData = (id: string, liberado: boolean) => ok(sb().from("modelos_datas").update({ liberado }).eq("id", id));
/** Troca a foto de exemplo de um slide: sobe a imagem no armazenamento público "conteudo" e grava o link no slide. */
export async function trocarFotoExemplo(m: ModeloData, slide: number, qual: "exemplo" | "exemplo2", f: File) {
  const ext = (f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const caminho = `modelos-datas/${m.id}/${slide + 1}-${qual}-${Date.now()}.${ext}`;
  const { error } = await sb().storage.from("conteudo").upload(caminho, f, { contentType: f.type || undefined, upsert: false });
  if (error) throw new Error(error.message);
  const url = sb().storage.from("conteudo").getPublicUrl(caminho).data.publicUrl;
  const slides = (m.slides ?? []).map((s, i) => (i === slide ? { ...s, [qual]: url } : s));
  await ok(sb().from("modelos_datas").update({ slides }).eq("id", m.id));
}
/** Libera (ou volta para rascunho) todos os modelos de uma data, de uma vez. */
export const liberarDataInteira = (data: string, liberado: boolean) => ok(sb().from("modelos_datas").update({ liberado }).eq("data_comemorativa", data));

/** Slides em texto, um por linha: "capa | chamada pequena | título | linha de cima | dica da foto | foto de exemplo | foto de exemplo 2".
 *  As duas últimas colunas são opcionais (caminho em public/, ex.: modelos/datas/dia-das-maes/canva-p04.jpg, ou link). */
export function slidesParaTexto(s: SlideModelo[]) {
  return s.map((x) => {
    const c = [x.tipo, x.kic, x.tit, x.pre, x.dica ?? ""];
    if (x.exemplo || x.exemplo2) c.push(x.exemplo ?? "");
    if (x.exemplo2) c.push(x.exemplo2);
    return c.join(" | ");
  }).join("\n");
}
export function textoParaSlides(t: string): SlideModelo[] {
  return t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [tipo, kic, tit, pre, dica, exemplo, exemplo2] = l.split("|").map((x) => x.trim());
    return { tipo: (tipo || "post") as SlideModelo["tipo"], kic: kic ?? "", tit: tit ?? "", pre: pre ?? "", ...(dica ? { dica } : {}), ...(exemplo ? { exemplo } : {}), ...(exemplo2 ? { exemplo2 } : {}) };
  });
}
