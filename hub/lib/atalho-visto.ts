"use client";

// Quando a lojista abriu cada atalho do Início (no banco, vale em todos os aparelhos e a equipe vê o mesmo laranja que a loja).
import { supabaseBrowser } from "@/lib/supabase/client";
import { chaveDoAtalho, lerVisto } from "@/lib/atalho-novo";

/** Atalho → quando a loja abriu pela última vez. */
export async function buscarAtalhosVistos(portalId: string): Promise<Record<string, string>> {
  const { data } = await supabaseBrowser().from("loja_atalho_visto").select("chave, visto_em").eq("portal_id", portalId);
  return Object.fromEntries(((data ?? []) as { chave: string; visto_em: string }[]).map((l) => [l.chave, l.visto_em]));
}

/** Grava que a loja abriu o atalho. O banco ignora quando quem abre é a equipe. */
export async function gravarAtalhoVisto(portalId: string, href: string, em?: string) {
  await supabaseBrowser().rpc("atalho_visto", { p: portalId, p_chave: chaveDoAtalho(href), p_em: em ?? null });
}

/** O que a loja já tinha aberto só neste aparelho (antes do banco) sobe para o banco, uma vez. */
export async function subirVistosDoAparelho(portalId: string, hrefs: string[], doBanco: Record<string, string>) {
  for (const href of hrefs) {
    const k = chaveDoAtalho(href);
    const local = lerVisto(portalId, href);
    if (local && (!doBanco[k] || new Date(local).getTime() > new Date(doBanco[k]).getTime())) {
      await gravarAtalhoVisto(portalId, href, local).catch(() => undefined);
    }
  }
}
