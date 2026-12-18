"use client";

// Arquivos da loja (pasta relatorios/<portal>/): o que ela subiu pelo Hub e o que a equipe arquivou das conversas.
// A CS também sobe aqui o que chegou por fora (WhatsApp, e-mail), para não morrer no chat.
import { useRef, useState } from "react";
import { Carregando, useDados } from "@/lib/hub";
import { dataHora } from "@/lib/formato";
import { abrirRelatorio, listarRelatorios, RELATORIOS, ARQUIVOS_ETAPA, subirRelatorio, tamanhoLegivel } from "@/lib/relatorios";

const nomeTipo = (t: string) => RELATORIOS.find((r) => r.chave === t)?.titulo ?? ARQUIVOS_ETAPA.find((a) => a.chave === t)?.titulo ?? "Outros arquivos";

export function ArquivosDaLoja({ portalId }: { portalId: string }) {
  const { dados, recarregar } = useDados(() => listarRelatorios(portalId), [portalId]);
  const [erro, setErro] = useState("");
  const [subindo, setSubindo] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  if (!dados) return <Carregando />;
  return (
    <div className="card">
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <b>Arquivos da loja · {dados.length}</b>
        <button type="button" className="btn p peq" disabled={subindo} onClick={() => campo.current?.click()}>{subindo ? "Subindo…" : "Subir arquivo que a loja mandou"}</button>
        <input ref={campo} type="file" multiple hidden onChange={async (e) => {
          const lista = Array.from(e.target.files ?? []); e.target.value = "";
          setErro(""); setSubindo(true);
          try { for (const f of lista) await subirRelatorio(portalId, f, "outros"); recarregar(); } catch (x) { setErro((x as Error).message); }
          setSubindo(false);
        }} />
      </div>
      <p className="ajuda" style={{ margin: "4px 0 8px" }}>Os anexos das conversas da equipe vêm para cá sozinhos. Arquivo que chegou pelo WhatsApp: suba aqui, para o Diagnóstico e os agentes enxergarem.</p>
      {erro && <div className="aviso mb">{erro}</div>}
      {!dados.length && <p className="mudo">Nenhum arquivo ainda.</p>}
      {dados.map((a) => (
        <div key={a.caminho} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
          <span><b>{a.nome}</b><br /><small className="mudo">{nomeTipo(a.tipo)} · {tamanhoLegivel(a.tamanho)} · {dataHora(a.em)}</small></span>
          <button type="button" className="btn s peq" onClick={async () => { try { await abrirRelatorio(a.caminho); } catch (x) { setErro((x as Error).message); } }}>Abrir</button>
        </div>
      ))}
    </div>
  );
}
