"use client";

// Aprovação da campanha antes da liberação (/campanha/aprovar): a loja lê a campanha inteira e responde ponto a ponto.
// A campanha segue em rascunho no banco: tudo passa pelas funções campanha_aprovacao_* (migração 0377).
import { supabaseBrowser } from "@/lib/supabase/client";
import type { DiaCampanha, PassoCampanha } from "@/lib/campanha";

export type PaginaDoLivro = { id: string; fundo: string; capitulo: string; titulo: string; html: string };
export type Ponto = { n: number; grupo: string; titulo: string; proposta: string; pede?: string };
export type Resposta = { r: "" | "aprovo" | "nao_da"; obs: string; por?: string; em?: string };
export type Aprovacao = {
  campanha: { id: string; portal_id: string; nome: string; chamada: string; inicio: string; fim: string; antes: PassoCampanha[]; dias: Record<string, DiaCampanha>; status: "rascunho" | "liberada" };
  aberta: boolean; livro: PaginaDoLivro[]; pontos: Ponto[]; respostas: Record<string, Resposta>;
  enviada_em: string | null; enviada_por: string | null; pode_responder: boolean;
};

export async function abrirAprovacao(portalId: string, id: string | null): Promise<Aprovacao | null> {
  const { data, error } = await supabaseBrowser().rpc("campanha_aprovacao_abrir", { p_portal: portalId, p_id: id });
  if (error) throw new Error(error.message);
  return (data as Aprovacao | null) ?? null;
}

export async function responderPonto(id: string, n: number, r: Resposta["r"], obs: string): Promise<Record<string, Resposta>> {
  const { data, error } = await supabaseBrowser().rpc("campanha_aprovacao_responder", { p_id: id, p_n: n, p_r: r, p_obs: obs });
  if (error) throw new Error(error.message);
  return (data ?? {}) as Record<string, Resposta>;
}

export async function enviarAprovacao(id: string): Promise<string> {
  const { data, error } = await supabaseBrowser().rpc("campanha_aprovacao_enviar", { p_id: id });
  if (error) throw new Error(error.message);
  return data as string;
}

export const respondidos = (a: Pick<Aprovacao, "pontos" | "respostas">) => a.pontos.filter((p) => a.respostas[p.n]?.r).length;

// Os colchetes que são preenchidos na hora da conversa, não na aprovação (os mesmos do checklist_operacional).
const DA_CONVERSA = /^\[(seu nome|nome|nome da cliente|nome dela|horário de hoje)\]$/i;
/** O texto ainda tem decisão em aberto ("[valor]")? */
export const temAberto = (t = "") => (t.match(/\[[^\]]+\]/g) ?? []).some((x) => !DA_CONVERSA.test(x));

/** Tira do HTML do livro (escrito só pela equipe) o que não é leitura: script, moldura, formulário, eventos e link estranho. */
export function limparHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,iframe,object,embed,form,link,style,meta,base").forEach((e) => e.remove());
  doc.querySelectorAll("*").forEach((e) => {
    for (const a of [...e.attributes]) {
      if (/^on/i.test(a.name) || a.name === "srcdoc") e.removeAttribute(a.name);
      else if (a.name === "href" && !/^(https?:|\/|#)/i.test(a.value.trim())) e.removeAttribute(a.name);
      else if (a.name === "src" && !/^(https:|data:image\/)/i.test(a.value.trim())) e.removeAttribute(a.name);
    }
    if (e.tagName === "A") { e.setAttribute("target", "_blank"); e.setAttribute("rel", "noopener"); }
  });
  return doc.body.innerHTML;
}
