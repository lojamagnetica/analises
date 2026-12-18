"use client";

// Manual mínimo: sem relatório desta frente, a loja dá UM número por semana (marcado como manual). Nunca uma planilha.
import { useState } from "react";
import { useDados } from "@/lib/hub";
import { hoje, moeda } from "@/lib/formato";
import { buscarManual, salvarManual, semanaDe, type Frente } from "@/lib/fontes";

export function NumeroManual({ portalId, frente, rotulo }: { portalId: string; frente: Frente; rotulo: string }) {
  const semana = semanaDe(hoje());
  const { dados, recarregar } = useDados(() => buscarManual(portalId, frente), [portalId, frente]);
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState(""); const [ok, setOk] = useState(false);
  const desta = dados?.find((d) => d.semana === semana);
  const salvar = async () => {
    const n = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!isFinite(n) || n < 0) { setErro("Escreva só o número, em reais (ex.: 48.500)."); return; }
    setErro("");
    try { await salvarManual(portalId, frente, semana, n, "loja"); setOk(true); setValor(""); recarregar(); }
    catch (e) { setErro((e as Error).message); }
  };
  return (
    <div className="numero-manual">
      <div className="linha entre" style={{ gap: 8 }}><b>{rotulo}</b><span className="selo-fonte manual">Manual mínimo</span></div>
      <small className="mudo">Sem relatório desta parte: só um número por semana, pode ser estimativa.</small>
      {desta && <div className="mt"><b style={{ fontSize: "var(--fs-secao)" }}>{moeda(Number(desta.valor))}</b> <small className="mudo">nesta semana</small></div>}
      <div className="linha mt" style={{ gap: 8 }}>
        <input inputMode="decimal" placeholder={desta ? "Corrigir o número" : "R$"} value={valor} onChange={(e) => { setValor(e.target.value); setOk(false); }} style={{ maxWidth: 180 }} />
        <button type="button" className="btn p peq" disabled={!valor.trim()} onClick={salvar}>Salvar</button>
      </div>
      {ok && <small className="mudo">Salvo.</small>}
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
    </div>
  );
}
