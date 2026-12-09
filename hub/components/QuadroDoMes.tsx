"use client";
// Quadro do mês no Início: tudo o que a loja usa no mês em um lugar só (o que já foi feito, o que acelerar e o plano).
import Link from "next/link";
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
function Combinados({ portalId, reserva }: { portalId: string; reserva: ItemDoQuadro[] }) {
  const { dados, recarregar } = useDados(async () => (await buscarCombinados(portalId)).filter((c) => c.quem === "loja" && (c.status === "aberto" || c.status === "feito")), [portalId]);
  // Feitos só os mais novos (do mês do quadro em diante), para não carregar o histórico.
  const lista = (dados ?? []).filter((c) => c.status === "aberto" || (c.feito_em ?? "") >= new Date(Date.now() - 20 * 86_400_000).toISOString());
  if (!dados) return null;
  if (!lista.length) return <Itens itens={reserva} />;
  return (
    <div>
      {lista.map((c) => (
        <label key={c.id} className="marcar" style={{ alignItems: "flex-start" }}>
          <input type="checkbox" checked={c.status === "feito"} onChange={async (e) => { await marcarCombinado(c.id, e.target.checked); recarregar(); }} />
          <span style={{ flex: 1, textDecoration: c.status === "feito" ? "line-through" : "none" }}>{c.texto}
            {c.prazo && c.status === "aberto" && <small className="mudo" style={{ display: "block" }}>até {dataCurta(c.prazo)}</small>}
          </span>
          {c.link && c.status === "aberto" && (c.link.startsWith("/")
            ? <Link className="btn s peq" href={c.link} style={{ flexShrink: 0 }}>Abrir</Link>
            : <a className="btn s peq" href={c.link} target="_blank" rel="noopener" style={{ flexShrink: 0 }}>Abrir</a>)}
        </label>
      ))}
    </div>
  );
}

export function QuadroDoMes({ q, nomeMes, portalId }: { q: Quadro; nomeMes: string; portalId: string }) {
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
          <Combinados portalId={portalId} reserva={q.acelerar} />
        </div>
        <div>
          <small className="mudo"><b>🗓️ O plano de {nomeMes}</b></small>
          <Itens itens={q.plano} />
        </div>
      </div>
    </div>
  );
}
