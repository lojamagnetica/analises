"use client";

// Um arquivo do kit da marca (logo, símbolo, fonte, manual, foto, outro): miniatura, nome editável, baixar e excluir.
import { useState } from "react";
import { Excluir } from "@/components/Excluir";
import { abrirArquivoMarca, baixarArquivoMarca, excluirArquivoMarca, extensao, renomearArquivoMarca, tamanhoLegivel, type ArquivoMarca } from "@/lib/marca-kit";

/** Um arquivo do kit: miniatura (ou o tipo do arquivo), nome que dá para trocar, baixar e excluir. */
export function Arquivo({ a, link, recarregar, extra }: { a: ArquivoMarca; link?: string; recarregar: () => void; extra?: React.ReactNode }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(a.nome);
  // Logo clara some no fundo claro: dá para ver a miniatura no fundo escuro.
  const [escuro, setEscuro] = useState(false);
  const xadrez = escuro ? "#1A1A18" : "repeating-conic-gradient(#e9e6df 0% 25%, #f7f5f0 0% 50%) 50% / 16px 16px";
  const foto = a.tipo === "foto" && !!link;
  return (
    <div className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
      <button type="button" onClick={() => abrirArquivoMarca(a)} aria-label={`Abrir ${a.nome}`}
        style={{ height: 120, borderRadius: 8, border: "1px solid var(--line)", background: link ? xadrez : "var(--soft)", display: "grid", placeItems: "center", cursor: "pointer", padding: foto ? 0 : 8, overflow: "hidden" }}>
        {link ? <img src={link} alt="" style={foto ? { width: "100%", height: "100%", objectFit: "cover" } : { maxWidth: "100%", maxHeight: 104, objectFit: "contain" }} />
          : <span style={{ fontFamily: "var(--font-marca, inherit)", fontWeight: 600, fontSize: "var(--fs-cartao)", letterSpacing: 1, color: "var(--muted, #8C8A84)" }}>{extensao(a.arquivo)}</span>}
      </button>
      {editando ? (
        <div className="linha" style={{ gap: 6 }}>
          <input type="text" value={nome} aria-label="Nome do arquivo" onChange={(e) => setNome(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
          <button type="button" className="btn p peq" onClick={async () => { await renomearArquivoMarca(a.id, nome.trim() || a.nome); setEditando(false); recarregar(); }}>Salvar</button>
        </div>
      ) : (
        <div style={{ fontWeight: 600, fontSize: "var(--fs-texto-p)", lineHeight: 1.3, wordBreak: "break-word" }}>{a.nome}</div>
      )}
      <div className="mudo" style={{ fontSize: "var(--fs-legenda)" }}>{extensao(a.arquivo)} · {tamanhoLegivel(a.tamanho)}</div>
      <div className="linha" style={{ gap: 10, flexWrap: "wrap", fontSize: "var(--fs-apoio)" }}>
        <button type="button" className="link-loja" onClick={() => baixarArquivoMarca(a)}>Baixar</button>
        {!editando && <button type="button" className="link-loja" onClick={() => setEditando(true)}>Editar nome</button>}
        {link && !foto && <button type="button" className="link-loja" onClick={() => setEscuro(!escuro)}>{escuro ? "Fundo claro" : "Fundo escuro"}</button>}
        <Excluir pergunta={`Excluir "${a.nome}" do kit da marca?`} fazer={() => excluirArquivoMarca(a)} aoFim={recarregar} />
      </div>
      {extra}
    </div>
  );
}

