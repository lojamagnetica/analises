"use client";
// Quadro do mês no Início: tudo o que a loja usa no mês em um lugar só (o que já foi feito, o que acelerar e o plano).
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ItemDoQuadro, QuadroDoMes as Quadro } from "@/lib/consultoria";
import { buscarCombinados, marcarCombinado } from "@/lib/combinados";
import { useDados } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";

function Itens({ itens }: { itens: ItemDoQuadro[] }) {
  return (
    <div>
      {itens.map((i, n) => (
        <div key={n} className="marcar" style={{ cursor: "default", alignItems: "center", justifyContent: "space-between" }}>
          <span>{i.texto}</span>
          {i.link && <Link className="btn s peq" href={i.link} style={{ flexShrink: 0 }}>Abrir</Link>}
        </div>
      ))}
    </div>
  );
}

/** Os combinados da loja entram no "O que acelerar" (um lugar só): marcar feito e abrir onde se resolve. */
function Combinados({ portalId, reserva, mes }: { portalId: string; reserva: ItemDoQuadro[]; mes: string }) {
  const { dados, recarregar } = useDados(async () => (await buscarCombinados(portalId)).filter((c) => c.quem === "loja" && (c.status === "aberto" || c.status === "feito")), [portalId]);
  // Feitos só os combinados do mês do quadro (prazo no mês), para não carregar o histórico.
  const lista = (dados ?? []).filter((c) => c.status === "aberto" || (c.prazo ?? "") >= `${mes}-01`);
  if (!dados) return null;
  if (!lista.length) return <Itens itens={reserva} />;
  const feitos = lista.filter((c) => c.status === "feito");
  const item = (c: (typeof lista)[number]) => (
    <label key={c.id} className="marcar" style={{ alignItems: "flex-start" }}>
      <input type="checkbox" checked={c.status === "feito"} onChange={async (e) => { await marcarCombinado(c.id, e.target.checked); recarregar(); }} />
      <span style={{ flex: 1, textDecoration: c.status === "feito" ? "line-through" : "none" }}>{c.texto}
        {c.prazo && c.status === "aberto" && <small className="mudo" style={{ display: "block" }}>até {dataCurta(c.prazo)}</small>}
      </span>
      {c.link && c.status === "aberto" && (c.link.startsWith("/")
        ? <Link className="btn s peq" href={c.link} style={{ flexShrink: 0 }}>Abrir</Link>
        : <a className="btn s peq" href={c.link} target="_blank" rel="noopener" style={{ flexShrink: 0 }}>Abrir</a>)}
    </label>
  );
  return (
    <div>
      {/* O que já foi feito sai da lista: fica só o que falta (MILA, 16/12/2026). */}
      {lista.filter((c) => c.status !== "feito").map(item)}
      {feitos.length > 0 && (
        <details style={{ marginTop: 6 }}>
          <summary className="mudo" style={{ cursor: "pointer", fontSize: "var(--fs-legenda)" }}>Feitos ({feitos.length}) · ver ou desmarcar</summary>
          {feitos.map(item)}
        </details>
      )}
    </div>
  );
}

/** Nasce sempre fechado (pedido da Camilla, 14/12/2026): abre pelo triângulo ou pelo atalho "Tudo de …" (/inicio#mes). */
export function QuadroDoMes({ q, nomeMes, portalId }: { q: Quadro; nomeMes: string; portalId: string }) {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const ver = () => { if (window.location.hash === "#mes") setAberto(true); };
    ver();
    window.addEventListener("hashchange", ver);
    return () => window.removeEventListener("hashchange", ver);
  }, []);
  return (
    <div id="mes" className="card card-borda mt" style={{ ["--c" as string]: "var(--red)" }}>
      <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto}
        style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, textAlign: "left", width: "100%" }}>
        <span aria-hidden style={{ display: "inline-block", transition: "transform .15s", transform: aberto ? "rotate(90deg)" : "none", fontSize: "var(--fs-apoio)", flex: "none" }}>▶</span>
        <h3 style={{ margin: 0 }}>{q.titulo?.trim() || `Tudo de ${nomeMes} está aqui`}</h3>
      </button>
      {aberto && <div className="grade g3" style={{ gap: 16, marginTop: 12 }}>
        <div>
          <small className="mudo"><b>✓ O que já foi feito</b></small>
          <Itens itens={q.feito.map((texto) => ({ texto }))} />
        </div>
        <div>
          <small className="mudo"><b>O que acelerar</b></small>
          <Combinados portalId={portalId} reserva={q.acelerar} mes={q.mes} />
        </div>
        <div>
          <small className="mudo"><b>O plano de {nomeMes}</b></small>
          <Itens itens={q.plano} />
        </div>
      </div>}
    </div>
  );
}
