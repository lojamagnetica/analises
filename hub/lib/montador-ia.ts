"use client";

// Montador com IA (28/12/2026): a pessoa manda as fotos e o assunto, a IA escolhe os modelos da loja, a ordem e os textos
// (função montador-ia) e a arte sai dos modelos, no navegador. Quem usa e em quais lojas: hub_config `montador_ia`.
import { supabaseBrowser } from "@/lib/supabase/client";
import { usuarioDaSessao } from "@/lib/supabase/client";
import type { RespostaIA } from "@/lib/montador-ia-calculo";
import type { Modelo } from "@/lib/modelos";
import type { Post } from "@/lib/instagram";
import { hoje } from "@/lib/formato";

const sb = () => supabaseBrowser();
type Config = { pessoas?: string[]; lojas?: Record<string, { grupo: string }> };
export type PostAberto = Pick<Post, "id" | "data" | "hora" | "tema" | "objetivo" | "roteiro" | "legenda" | "loja">;
export type Preparo = { modelos: Modelo[]; lojas: string[]; posts: PostAberto[] };

/** null: esta pessoa não usa. "outra": usa, mas a loja escolhida ainda não está aberta. */
export async function prepararMontadorIA(portalId: string): Promise<Preparo | "outra" | null> {
  const [eu, { data: linha }] = await Promise.all([usuarioDaSessao(), sb().from("hub_config").select("valor").eq("chave", "montador_ia").maybeSingle()]);
  const cfg = (linha?.valor ?? {}) as Config;
  if (!eu || !cfg.pessoas?.includes(eu.id)) return null;
  const loja = cfg.lojas?.[portalId];
  if (!loja) return "outra";
  const [m, p, l] = await Promise.all([
    sb().from("loja_modelos").select("*").eq("portal_id", portalId).eq("grupo", loja.grupo).order("ordem"),
    sb().from("loja_posts").select("id, data, hora, tema, objetivo, roteiro, legenda, loja, imagens, status").eq("portal_id", portalId).eq("formato", "Carrossel").gte("data", hoje()).order("data").limit(40),
    sb().from("portais").select("lojas").eq("id", portalId).maybeSingle(),
  ]);
  if (m.error || p.error || l.error) throw new Error("Não consegui abrir os modelos desta loja. Tente de novo.");
  return {
    modelos: (m.data ?? []) as Modelo[], lojas: ((l.data?.lojas ?? []) as string[]),
    posts: ((p.data ?? []) as Post[]).filter((x) => !(x.imagens ?? []).length && x.status !== "Publicado"),
  };
}

/** Miniatura para a IA ver a foto: a original não sai do navegador. */
async function miniatura(src: string): Promise<string> {
  const im = new Image(); im.src = src; await im.decode();
  const k = Math.min(1, 640 / Math.max(im.width, im.height)), c = document.createElement("canvas");
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8).split(",")[1];
}

export async function pedirMontagem(p: { portalId: string; fotos: string[]; tema: string; post?: PostAberto | null; legenda?: string; atual?: unknown; pedido?: string }): Promise<RespostaIA> {
  const { data, error } = await sb().functions.invoke("montador-ia", { body: {
    portal_id: p.portalId, fotos: await Promise.all(p.fotos.map(miniatura)), tema: p.tema, roteiro: p.post?.roteiro ?? "", legenda: p.legenda ?? "", atual: p.atual, pedido: p.pedido,
  } });
  if (error || !data?.ok) {
    const corpo = await (error as { context?: Response } | null)?.context?.json?.().catch(() => null);
    throw new Error(corpo?.erro ?? data?.erro ?? "A IA não respondeu. Suas fotos continuam aqui: tente de novo.");
  }
  return data as RespostaIA;
}
