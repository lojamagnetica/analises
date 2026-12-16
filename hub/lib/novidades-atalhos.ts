"use client";

// O que de novo tem para cada atalho do Início (a data da última atualização). Quem abre o atalho "vê" a novidade.
import { supabaseBrowser } from "@/lib/supabase/client";

const sb = () => supabaseBrowser();
const maisNova = (l: (string | null | undefined)[]) => l.filter(Boolean).sort().pop() ?? null;

/** Endereço do atalho → quando foi atualizado pela última vez. Só entra o que tem novidade para a pessoa ver. */
export async function buscarNovidades(portalId: string, equipe: boolean): Promise<Record<string, string>> {
  const [leitura, respostas, plano, reunioes, montador, posts, mural, atualizadas] = await Promise.all([
    // A loja vê a leitura publicada; a equipe, a que está esperando revisão ou publicação.
    sb().from("loja_leituras").select("publicada, publicada_em, updated_at").eq("portal_id", portalId).order("semana", { ascending: false }).limit(2),
    sb().from("solicitacoes").select("updated_at").eq("portal_id", portalId).eq("status", "Respondida").order("updated_at", { ascending: false }).limit(1),
    sb().from("loja_plano_mes").select("retorno_em").eq("portal_id", portalId).not("retorno_em", "is", null).order("retorno_em", { ascending: false }).limit(1),
    sb().from("loja_reunioes").select("updated_at").eq("portal_id", portalId).in("tipo", ["analise", "planejamento", "analise_semana", "feedback_time"]).order("updated_at", { ascending: false }).limit(1),
    // Montador de carrossel liberado e posts novos na programação da semana.
    sb().from("loja_montadores").select("updated_at").eq("portal_id", portalId).eq("ativo", true).eq("liberado", true).neq("colecao", "Kit da marca").order("updated_at", { ascending: false }).limit(1),
    sb().from("loja_posts").select("created_at").eq("portal_id", portalId).order("created_at", { ascending: false }).limit(1),
    // Mural atualizado (missão, visão e valores, metas, escala, calendário).
    sb().from("loja_mural").select("updated_at").eq("portal_id", portalId).order("updated_at", { ascending: false }).limit(1),
    // Toda área que a equipe (ou um agente) atualizou: o banco anota sozinho (gatilhos da migração 0271).
    sb().from("loja_atalho_novidade").select("chave, atualizado_em").eq("portal_id", portalId),
  ]);
  const l = (leitura.data ?? []) as { publicada: boolean; publicada_em: string | null; updated_at: string }[];
  const n: Record<string, string> = {};
  const dLeitura = equipe ? maisNova(l.filter((x) => !x.publicada).map((x) => x.updated_at)) : maisNova(l.filter((x) => x.publicada).map((x) => x.publicada_em));
  if (dLeitura) n["/leitura"] = dLeitura;
  const r = (respostas.data ?? [])[0] as { updated_at: string } | undefined; if (r) n["/assistente"] = r.updated_at;
  const p = (plano.data ?? [])[0] as { retorno_em: string } | undefined; if (p) n["/planeje/mes"] = p.retorno_em;
  const u = (reunioes.data ?? [])[0] as { updated_at: string } | undefined; if (u) n["/consultoria/reunioes"] = u.updated_at;
  const m = (montador.data ?? [])[0] as { updated_at: string } | undefined;
  // Sem montador de campanha, o Montador (pelo Kit da marca) é novidade desde que foi liberado para todas (12/12/2026).
  n["/conteudo/montador"] = m?.updated_at ?? "2026-12-12T03:00:00Z";
  const dSemana = maisNova([m?.updated_at, ((posts.data ?? [])[0] as { created_at: string } | undefined)?.created_at]);
  if (dSemana) n["/conteudo/semana"] = dSemana;
  const mu = (mural.data ?? [])[0] as { updated_at: string } | undefined; if (mu) n["/mural"] = mu.updated_at;
  const anotadas = Object.fromEntries(((atualizadas.data ?? []) as { chave: string; atualizado_em: string }[]).map((x) => [x.chave, x.atualizado_em]));
  return juntarMarcados(n, anotadas);
}

/** Áreas cuja abertura pela lojista (por qualquer caminho: atalho, menu ou link) apaga o laranja do atalho. */
export const AREAS_COM_NOVIDADE = ["/leitura", "/assistente", "/planeje/mes", "/consultoria/reunioes", "/conteudo/montador", "/conteudo/semana",
  "/mural", "/campanhas", "/campanha", "/ciclo", "/campanha/calendario", "/conteudo"];

/** Junta os atalhos que a equipe marcou à mão como novidade (portais.atalhos_novos): vale a data mais nova. */
export function juntarMarcados(n: Record<string, string>, marcados: Record<string, string> | null | undefined) {
  const r = { ...n };
  for (const [href, em] of Object.entries(marcados ?? {})) {
    const k = href.split("?")[0];
    if (em && (!r[k] || new Date(em).getTime() > new Date(r[k]).getTime())) r[k] = em;
  }
  return r;
}
