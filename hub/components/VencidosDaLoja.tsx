"use client";

// Lista do que está vencido numa loja (Plano de Ação, combinados e reuniões sem resumo), agrupada por tipo.
import Link from "next/link";
import { dataCurta } from "@/lib/formato";
import { useEquipe } from "@/lib/hub";
import type { Vencido } from "@/lib/vencidos";
import { resumoVencidos } from "@/lib/vencidos-calculo";

const GRUPOS = [
  { tipo: "plano", titulo: "Plano de Ação · tarefas com o mês já encerrado" },
  { tipo: "combinado", titulo: "Combinados com o prazo vencido" },
  { tipo: "reuniao", titulo: "Reuniões que já passaram sem resumo liberado" },
] as const;

export function VencidosDaLoja({ portalId, vencidos }: { portalId: string; vencidos: Vencido[] }) {
  const { abrirPortal } = useEquipe();
  if (!vencidos.length) return null;
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: "var(--orange)", padding: 12 }}>
      <b style={{ color: "var(--orange)" }}>{vencidos.length} {vencidos.length === 1 ? "item vencido" : "itens vencidos"}</b>
      <span className="mudo"> · {resumoVencidos(vencidos)}</span>
      {GRUPOS.map((g) => {
        const itens = vencidos.filter((v) => v.tipo === g.tipo);
        if (!itens.length) return null;
        return (
          <details key={g.tipo} style={{ marginTop: 8 }} open={g.tipo !== "plano"}>
            <summary style={{ cursor: "pointer" }}><b>{g.titulo} · {itens.length}</b></summary>
            {itens.map((v) => (
              <div key={v.id} style={{ padding: "4px 0", borderTop: "1px solid var(--line)" }}>
                {v.texto} <small className="mudo">· {g.tipo === "reuniao" ? `em ${dataCurta(v.desde)}` : `venceu em ${dataCurta(v.desde)}`}{v.detalhe ? ` · ${v.detalhe}` : ""}</small>
              </div>
            ))}
            <div className="mt">
              {g.tipo === "plano" && <button type="button" className="btn s peq" onClick={() => abrirPortal(portalId, "/plano")}>Abrir o Plano de Ação da loja</button>}
              {/* Abre a ficha na aba Resumo, já no bloco dos combinados (na própria ficha, só rola até ele). */}
              {g.tipo === "combinado" && <Link className="btn s peq" href={`/equipe/loja?id=${portalId}&aba=resumo#ficha-combinados`} onClick={() => { if (window.location.pathname.includes("/equipe/loja") && new URLSearchParams(window.location.search).get("id") === portalId) setTimeout(() => window.dispatchEvent(new HashChangeEvent("hashchange")), 100); }}>Ver os combinados na ficha</Link>}
              {g.tipo === "reuniao" && <Link className="btn s peq" href={`/equipe/portal?id=${portalId}#reunioes`}>Abrir as reuniões da loja</Link>}
            </div>
          </details>
        );
      })}
    </div>
  );
}
