"use client";

// Um anexo de uma mensagem das Conversas da equipe: foto com prévia ou arquivo com nome e tamanho.
// Em conversa de loja, o anexo vai para os arquivos da loja (com pendência de processamento): aqui aparece onde ficou,
// ou o botão para arquivar os anexos antigos que ficaram só na conversa.
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { useEquipe } from "@/lib/hub";
import { linkAnexo, type Anexo } from "@/lib/conversas";
import { arquivarAnexo, LUGAR_ARQUIVADO } from "@/lib/arquivar-anexo";

const tamanho = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function AnexoDaMensagem({ a, m, aoArquivar }: { a: Anexo; m?: { id: string; portal_id: string | null }; aoArquivar?: () => void }) {
  const { userId, nome } = useEquipe();
  const [url, setUrl] = useState<string | null>(null);
  const [arquivado, setArquivado] = useState(a.arquivado ?? "");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => { linkAnexo(a.caminho).then(setUrl); }, [a.caminho]);
  useEffect(() => { setArquivado(a.arquivado ?? ""); }, [a.arquivado]);
  const imagem = a.tipo.startsWith("image/");
  const arquivar = async () => {
    if (!m) return;
    setOcupado(true); setErro("");
    try { setArquivado(await arquivarAnexo(m, a, { id: userId, nome: (nome ?? "").split(" ")[0] || "Equipe" })); aoArquivar?.(); }
    catch (e) { setErro((e as Error).message); }
    finally { setOcupado(false); }
  };
  return (
    <div style={{ margin: "4px 0" }} onClick={(e) => e.stopPropagation()}>
      {imagem && url && <a href={url} target="_blank" rel="noopener"><img src={url} alt={a.nome} style={{ maxWidth: "100%", maxHeight: 220, borderRadius: 8, display: "block" }} /></a>}
      <a href={url ?? "#"} target="_blank" rel="noopener" onClick={(e) => { if (!url) e.preventDefault(); }} style={{ fontSize: 13, wordBreak: "break-all" }}>{a.nome} <span className="mudo">· {tamanho(a.tamanho)}</span></a>
      {arquivado ? (
        <div className="anexo-arquivado"><Icone nome="arquivo" /> arquivado em {LUGAR_ARQUIVADO}</div>
      ) : m?.portal_id ? (
        <div><button type="button" className="link-loja" style={{ fontSize: 12.5 }} disabled={ocupado} onClick={arquivar}>{ocupado ? "Arquivando…" : "Arquivar na loja"}</button></div>
      ) : null}
      {erro && <div style={{ color: "var(--red)", fontSize: 12.5 }}>{erro}</div>}
    </div>
  );
}
