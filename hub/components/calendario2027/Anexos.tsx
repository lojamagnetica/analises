"use client";

import { useRef, useState } from "react";
import { avisar, confirmar } from "@/components/Confirmar";
import { ligarAnexo, subirAnexo, type Anexo, type DadosDoModulo, type Metodo } from "@/lib/calendario2027";
import { BotaoPdf } from "./Partes";

/** Um material em PDF: com arquivo, baixa; sem arquivo, o espaço com o nome. A equipe sobe, troca ou tira ali mesmo. */
export function UmAnexo({ a, equipe, recarregar }: { a: Anexo; equipe: boolean; recarregar: () => void }) {
  const campo = useRef<HTMLInputElement>(null);
  const [subindo, setSubindo] = useState(false);
  async function fazer(acao: () => Promise<void>) {
    setSubindo(true);
    try { await acao(); recarregar(); } catch (e) { avisar(e instanceof Error ? e.message : String(e)); }
    setSubindo(false);
  }
  return (
    <div className="c27-anexo">
      <div><b>{a.nome}</b><small>{a.arquivo ? "PDF" : "PDF em breve"}</small></div>
      {a.arquivo && <BotaoPdf fino caminho={a.arquivo} nome={`${a.id}.pdf`}>Baixar</BotaoPdf>}
      {equipe && <span className="c27-anexo-equipe">
        <input ref={campo} type="file" accept="application/pdf,.pdf" hidden aria-label={`PDF: ${a.nome}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void fazer(() => subirAnexo(a, f)); }} />
        <button type="button" className="c27-equipe-link" disabled={subindo} onClick={() => campo.current?.click()}>{subindo ? "Subindo…" : a.arquivo ? "Trocar o PDF" : "Subir o PDF"}</button>
        {a.arquivo && <button type="button" className="c27-equipe-link" disabled={subindo} onClick={async () => { if (await confirmar(`Tirar o PDF "${a.nome}" de todas as aulas que usam ele?`)) void fazer(() => ligarAnexo(a.id, null)); }}>Tirar</button>}
      </span>}
    </div>
  );
}

export function Anexos({ ids, d, equipe, recarregar }: { ids?: string[]; d: DadosDoModulo; equipe: boolean; recarregar: () => void }) {
  const lista = (ids ?? []).map((i) => d.anexos[i]).filter(Boolean);
  if (!lista.length) return null;
  return <div className="c27-anexos"><h4>{lista.length > 1 ? "Anexos" : "Anexo"}</h4>{lista.map((a) => <UmAnexo key={a.id} a={a} equipe={equipe} recarregar={recarregar} />)}</div>;
}

export const Acao = ({ texto }: { texto: string }) => <div className="c27-acao"><small>Ação da semana</small><p>{texto}</p></div>;

export const LigacaoComMetodo = ({ m }: { m: Metodo }) => (
  <div className="c27-metodo"><h4>Ligação com o Método</h4><p>Pilar: <b>{m.pilar}</b>.</p><p>{m.texto}</p></div>
);
