"use client";
// Quadro do mês no Início: tudo o que a loja usa no mês em um lugar só (o que já foi feito, o que acelerar e o plano).
import Link from "next/link";
import type { ItemDoQuadro, QuadroDoMes as Quadro } from "@/lib/consultoria";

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

export function QuadroDoMes({ q, nomeMes }: { q: Quadro; nomeMes: string }) {
  return (
    <div id="mes" className="card card-borda mt" style={{ ["--c" as string]: "var(--red)" }}>
      <h3 style={{ marginTop: 0 }}>{q.titulo?.trim() || `Tudo de ${nomeMes} está aqui`}</h3>
      <div className="grade g3" style={{ gap: 16 }}>
        <div>
          <small className="mudo"><b>✓ O que já foi feito</b></small>
          <Itens itens={q.feito.map((texto) => ({ texto }))} />
        </div>
        <div>
          <small className="mudo"><b>🚀 O que acelerar</b></small>
          <Itens itens={q.acelerar} />
        </div>
        <div>
          <small className="mudo"><b>🗓️ O plano de {nomeMes}</b></small>
          <Itens itens={q.plano} />
        </div>
      </div>
    </div>
  );
}
