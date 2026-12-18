"use client";

import Link from "next/link";
import { useState } from "react";
import { useDados } from "@/lib/hub";
import { hoje } from "@/lib/formato";
import { RITUAL, buscarCiclo, missaoDaSemana, salvarRitual, segundaDoDia, semanaDoCiclo, type Ciclo } from "@/lib/ciclo";

/** Meu dia: a missão da semana do ciclo de 90 dias e, na segunda, o ritual (6 passos). Só com o ciclo liberado. */
export function CicloNoMeuDia({ portalId }: { portalId: string }) {
  const { dados: c } = useDados(() => buscarCiclo(portalId).catch(() => null), [portalId]);
  if (!c || !c.liberado) return null;
  return <Bloco c={c} portalId={portalId} />;
}

function Bloco({ c, portalId }: { c: Ciclo; portalId: string }) {
  const semana = semanaDoCiclo(c);
  const missao = missaoDaSemana(c, semana);
  const dia = hoje();
  const segunda = segundaDoDia(dia);
  const ehSegunda = segunda === dia;
  const [feitos, setFeitos] = useState<string[]>(c.ritual[segunda] ?? []);
  const [erro, setErro] = useState("");
  if (!missao && !ehSegunda) return null;
  const passo = async (chave: string, feito: boolean) => {
    const novo = feito ? [...new Set([...feitos, chave])] : feitos.filter((x) => x !== chave);
    setFeitos(novo); setErro("");
    try { await salvarRitual(portalId, segunda, novo); } catch (e) { setErro((e as Error).message); }
  };
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: "var(--purple)" }}>
      {missao && (
        <>
          <div className="linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
            <small className="mudo">Missão da semana {semana} de {c.semanas}</small>
            <Link className="link-loja" href="/ciclo" style={{ fontSize: "var(--fs-apoio)" }}>ver o placar dos 90 dias</Link>
          </div>
          <div><b>{missao.titulo}</b></div>
          {missao.oque && <p style={{ margin: "4px 0 0" }}>{missao.oque}</p>}
          {missao.link && <Link className="btn p peq mt" href={missao.link}>Fazer agora</Link>}
        </>
      )}
      {ehSegunda && (
        <div className={missao ? "mt" : ""}>
          <div className="linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
            <b>Ritual de segunda · 30 minutos</b>
            <span className={`selo ${feitos.length >= RITUAL.length ? "feito" : "espera"}`}>{feitos.length} de {RITUAL.length}</span>
          </div>
          {/* O que já foi feito sai da lista: fica só o que falta (MILA, 16/12/2026). */}
          {RITUAL.map((r, i) => ({ r, i })).filter(({ r }) => !feitos.includes(r.chave)).map(({ r, i }) => (
            <div key={r.chave} className="marcar" style={{ cursor: "default", gap: 10 }}>
              <input type="checkbox" checked={false} onChange={(e) => passo(r.chave, e.target.checked)} aria-label={r.titulo} />
              <span><b>{i + 1}. {r.titulo}</b> · {r.oque} <Link className="link-loja" href={r.link}>abrir</Link></span>
            </div>
          ))}
          {feitos.length > 0 && (
            <details style={{ marginTop: 6 }}>
              <summary className="mudo" style={{ cursor: "pointer", fontSize: "var(--fs-legenda)" }}>Feito ({feitos.length}) · ver ou desmarcar</summary>
              {RITUAL.filter((r) => feitos.includes(r.chave)).map((r) => (
                <label key={r.chave} className="marcar" style={{ gap: 10 }}>
                  <input type="checkbox" checked onChange={(e) => passo(r.chave, e.target.checked)} aria-label={r.titulo} />
                  <span style={{ textDecoration: "line-through", opacity: 0.6 }}>{r.titulo}</span>
                </label>
              ))}
            </details>
          )}
          {erro && <div className="aviso mt">{erro}</div>}
        </div>
      )}
    </div>
  );
}
