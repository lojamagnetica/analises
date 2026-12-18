"use client";

import Link from "next/link";
// No Início da loja: os combinados que ela fez com a Camilla (com check e prazo).
import { Carregando, useDados } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { buscarCombinados, marcarCombinado } from "@/lib/combinados";

export function SeusCombinados({ portalId }: { portalId: string }) {
  const { dados, recarregar } = useDados(async () => {
    const c = await buscarCombinados(portalId);
    // Combinado substituído (o plano mudou) sai da lista da loja; fica só no histórico.
    return { combinados: c.filter((x) => x.quem === "loja" && (x.status === "aberto" || x.status === "feito")) };
  }, [portalId]);
  if (!dados) return <Carregando />;
  const { combinados } = dados;
  if (!combinados.length) return null;
  const abertos = combinados.filter((c) => c.status === "aberto").length;
  const pendentes = combinados.filter((c) => c.status !== "feito");
  const feitos = combinados.filter((c) => c.status === "feito");
  const item = (c: (typeof combinados)[number]) => (
    <label key={c.id} className="marcar" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "6px 0", borderTop: "1px solid var(--line)" }}>
      <input type="checkbox" checked={c.status === "feito"} onChange={async (e) => { await marcarCombinado(c.id, e.target.checked); recarregar(); }} />
      <span style={{ textDecoration: c.status === "feito" ? "line-through" : "none" }}>{c.status === "aberto" && c.prazo && c.prazo <= hoje() && <span className="alerta-lj" title={c.prazo < hoje() ? "Atrasado" : "É para hoje"}>!</span>}{c.texto}
        {c.prazo && c.status === "aberto" && <small className="mudo" style={{ display: "block", color: c.prazo < hoje() ? "var(--red)" : undefined }}>até {dataCurta(c.prazo)}</small>}
        {c.link && c.status === "aberto" && (c.link.startsWith("/")
          ? <Link className="btn p peq" style={{ marginTop: 6, display: "inline-block" }} href={c.link}>Abrir →</Link>
          : <a className="btn p peq" style={{ marginTop: 6, display: "inline-block" }} href={c.link} target="_blank" rel="noopener">Abrir ↗</a>)}
      </span>
    </label>
  );
  return (
    <>
      <div className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
        <h3 style={{ marginTop: 0 }}>Seus combinados com a Camilla</h3>
        <p className="mudo" style={{ marginTop: 0 }}>{abertos ? `${abertos} ${abertos === 1 ? "combinado" : "combinados"} para começar. Marque quando fizer.` : "Você cumpriu tudo o que combinamos."}</p>
        {/* O que já foi feito sai da lista: fica só o que falta (MILA, 16/12/2026). */}
        {pendentes.map(item)}
        {feitos.length > 0 && (
          <details style={{ marginTop: 6 }}>
            <summary className="mudo" style={{ cursor: "pointer", fontSize: "var(--fs-legenda)" }}>Feitos ({feitos.length}) · ver ou desmarcar</summary>
            {feitos.map(item)}
          </details>
        )}
      </div>
    </>
  );
}
