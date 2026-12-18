"use client";

// Anexo do chat nasce arquivado na loja: o banco registra sozinho (gatilho anexo_nasce_arquivado, migração 0284)
// todo anexo enviado numa conversa de loja, apontando para o mesmo arquivo da conversa (sem cópia).
import { supabaseBrowser } from "@/lib/supabase/client";

export type AnexoArquivado = {
  id: string; portal_id: string; mensagem_id: string; caminho: string; nome: string; tipo: string | null; tamanho: number | null;
  enviado_por_nome: string | null; enviado_em: string; arquivado_em: string; portais?: { loja: string } | null;
};

/** Os arquivos da loja que vieram das conversas da equipe, do mais novo para o mais antigo. */
export async function anexosDaLoja(portalId: string) {
  const { data, error } = await supabaseBrowser().from("loja_anexos_conversa").select("*").eq("portal_id", portalId).order("enviado_em", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AnexoArquivado[];
}

/** O registro de um anexo de uma mensagem (null quando a conversa não é de loja). */
export async function anexoArquivado(mensagemId: string, caminho: string) {
  const { data } = await supabaseBrowser().from("loja_anexos_conversa").select("*, portais(loja)").eq("mensagem_id", mensagemId).eq("caminho", caminho).maybeSingle();
  return (data ?? null) as AnexoArquivado | null;
}

/** Link de volta para a mensagem de origem, na conversa da loja. */
export const linkDaMensagem = (a: Pick<AnexoArquivado, "portal_id" | "mensagem_id">) => `/conversas?loja=${a.portal_id}#m-${a.mensagem_id}`;
