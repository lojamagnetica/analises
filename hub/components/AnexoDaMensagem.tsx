"use client";

// Um anexo de uma mensagem das Conversas da equipe: foto com prévia ou arquivo com nome e tamanho.
// Em conversa de loja, o anexo nasce arquivado na loja (o banco registra no envio, sem clique): aqui aparece só o estado,
// "Arquivado em [loja] · [data]". Conversa sem loja (Geral) não arquiva.
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { linkAnexo, type Anexo } from "@/lib/conversas";
import { anexoArquivado, type AnexoArquivado } from "@/lib/anexos-loja";
import { dataCurta } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";

const tamanho = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function AnexoDaMensagem({ a, m }: { a: Anexo; m?: { id: string; portal_id: string | null }; aoArquivar?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<AnexoArquivado | null>(null);
  useEffect(() => { linkAnexo(a.caminho).then(setUrl); }, [a.caminho]);
  useEffect(() => {
    if (!m?.portal_id) { setArquivo(null); return; }
    anexoArquivado(m.id, a.caminho).then(setArquivo).catch(() => setArquivo(null));
  }, [m?.id, m?.portal_id, a.caminho]);
  const imagem = a.tipo.startsWith("image/");
  return (
    <div style={{ margin: "4px 0" }} onClick={(e) => e.stopPropagation()}>
      {imagem && url && <a href={url} target="_blank" rel="noopener"><img src={url} alt={a.nome} style={{ maxWidth: "100%", maxHeight: 220, borderRadius: 8, display: "block" }} /></a>}
      <a href={url ?? "#"} target="_blank" rel="noopener" onClick={(e) => { if (!url) e.preventDefault(); }} style={{ fontSize: "var(--fs-apoio)", wordBreak: "break-all" }}>{a.nome} <span className="mudo">· {tamanho(a.tamanho)}</span></a>
      {arquivo && (
        <div className="anexo-arquivado"><Icone nome="arquivo" /> Arquivado em {(arquivo.portais?.loja ? exibirLoja(arquivo.portais?.loja) : "loja")} · {dataCurta(arquivo.arquivado_em.slice(0, 10))}</div>
      )}
    </div>
  );
}
