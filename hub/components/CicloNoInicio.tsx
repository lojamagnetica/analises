"use client";

import Link from "next/link";
import { useDados } from "@/lib/hub";
import { atrasados, buscarCiclo, feitos, missaoDaSemana, semanaDoCiclo } from "@/lib/ciclo";

/** Início: o placar do ciclo de 90 dias e a missão desta semana (só quando a Camilla já liberou o ciclo). */
export function CicloNoInicio({ portalId, equipe }: { portalId: string; equipe: boolean }) {
  const { dados: c } = useDados(() => buscarCiclo(portalId).catch(() => null), [portalId]);
  if (!c || (!c.liberado && !equipe) || !c.marcos.length) return null;
  const semana = semanaDoCiclo(c);
  const missao = missaoDaSemana(c, semana);
  const atras = atrasados(c, semana).length;
  const pct = Math.round((feitos(c) / c.marcos.length) * 100);
  return (
    <Link href="/ciclo" className="card card-borda mt" style={{ ["--c" as string]: "var(--purple)", display: "block", textDecoration: "none", color: "inherit" }}>
      <div className="linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
        <b>Seu ciclo de 90 dias · semana {Math.max(1, semana)} de {c.semanas}</b>
        <span className={`selo ${atras ? "alerta" : "feito"}`}>{feitos(c)} de {c.marcos.length} marcos{atras ? ` · ${atras} atrasado${atras > 1 ? "s" : ""}` : ""}</span>
      </div>
      <div style={{ height: 6, background: "var(--line)", borderRadius: 3, marginTop: 8 }}>
        <div style={{ width: `${pct}%`, height: 6, background: "var(--purple)", borderRadius: 3 }} />
      </div>
      {missao && <p style={{ margin: "10px 0 0" }}><b>Missão da semana:</b> {missao.titulo}</p>}
      {!c.liberado && <p className="ajuda" style={{ margin: "6px 0 0" }}>A loja ainda não vê o ciclo: libere na página do ciclo.</p>}
    </Link>
  );
}
