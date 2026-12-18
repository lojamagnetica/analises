"use client";

// Arquivo não morre no chat: anexo de uma conversa de loja (relatório, vendas, logo, foto, planilha) é copiado para os
// arquivos da loja (relatorios/<portal_id>/, o mesmo lugar de Dados da loja › Estoque e relatórios) e vira uma
// solicitação de processamento com dono e prazo. A mensagem guarda onde ele foi arquivado.
import { supabaseBrowser } from "@/lib/supabase/client";
import { subirRelatorio } from "@/lib/relatorios";
import { criarDemanda, diasUteis } from "@/lib/demandas";
import type { Anexo } from "@/lib/conversas";

const sb = () => supabaseBrowser();
export const LUGAR_ARQUIVADO = "Dados da loja › Estoque e relatórios";

/** Copia o anexo para a loja, marca a mensagem e cria a pendência de processamento. Devolve o caminho na loja. */
export async function arquivarAnexo(m: { id: string; portal_id: string | null }, a: Anexo, por: { id: string; nome: string }, arquivo?: File): Promise<string> {
  if (!m.portal_id) throw new Error("Só dá para arquivar anexo de conversa de uma loja.");
  if (a.arquivado) return a.arquivado;
  let f = arquivo;
  if (!f) {
    const { data, error } = await sb().storage.from("equipe-conversas").download(a.caminho);
    if (error || !data) throw new Error(`Não consegui abrir ${a.nome} para arquivar.`);
    f = new File([data], a.nome, { type: a.tipo || data.type });
  }
  const caminho = await subirRelatorio(m.portal_id, f, "outros");
  // A mensagem continua com o anexo e ganha o "arquivado em".
  const { data: msg } = await sb().from("equipe_conversas").select("arquivos").eq("id", m.id).maybeSingle();
  const arquivos = ((msg?.arquivos ?? []) as Anexo[]).map((x) => (x.caminho === a.caminho ? { ...x, arquivado: caminho } : x));
  const { data: mudou, error: e2 } = await sb().from("equipe_conversas").update({ arquivos }).eq("id", m.id).select("id");
  if (e2 || !mudou?.length) throw new Error(`${a.nome} foi para os arquivos da loja, mas a mensagem não marcou. Atualize a conversa.`);
  await criarDemanda({
    portal_id: m.portal_id, tipo: "informacao", titulo: `Processar o arquivo da loja: ${a.nome}`.slice(0, 200),
    detalhe: `Arquivado em ${LUGAR_ARQUIVADO}. Veio na conversa da equipe. Ver o que é (relatório, vendas, logo, foto, planilha) e levar para o lugar certo no Hub (caixa, estoque, kit da marca, análise).`,
    dono: "claudia", prazo: diasUteis(1), origem: "arquivo", origem_id: null, link: `/equipe/loja?id=${m.portal_id}`,
  }, por);
  return caminho;
}
