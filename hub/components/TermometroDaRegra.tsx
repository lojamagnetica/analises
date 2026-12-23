"use client";

// O termômetro da loja na ficha, da fonte única (lojas_situacao, migração 0347): a cor que vale em todas as telas
// (a da regra, ou o ajuste à mão com motivo dentro dos 7 dias), desde quando e os motivos da regra.
// Só lê: o cálculo da regra roda no banco (a cada 15 min e quando um combinado muda), sem disparar alerta daqui.
// O alerta da loja vermelha abre a ficha aqui (#termometro-motivos).
import Link from "next/link";
import { useEffect } from "react";
import { useDados } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { buscarSituacao, origemDoTermometro } from "@/lib/situacao-lojas";

type Motivo = { tipo?: string; texto?: string; desde?: string };

export function TermometroDaRegra({ portalId }: { portalId: string }) {
  const { dados: s } = useDados(async () => (await buscarSituacao()).get(portalId) ?? null, [portalId]);
  // Veio pelo alerta: rola até os motivos.
  useEffect(() => {
    if (s && window.location.hash === "#termometro-motivos") setTimeout(() => document.getElementById("termometro-motivos")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  }, [s]);
  if (!s) return null;
  const cor = s.termometro;
  const vermelho = cor === "Vermelho";
  const motivos = (Array.isArray(s.regra_motivos) ? s.regra_motivos : []) as Motivo[];
  const ajuste = s.termometro_origem === "ajuste";
  return (
    <div id="termometro-motivos" data-termometro-ficha className="card mb card-borda" style={{ ["--c" as string]: vermelho ? "var(--red)" : cor === "Amarelo" ? "var(--orange)" : "var(--green)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <b>Termômetro: {cor}{s.termometro_desde ? ` desde ${dataCurta(s.termometro_desde)}` : ""}</b>
        <span className={`selo ${vermelho ? "erro" : cor === "Amarelo" ? "alerta" : "feito"}`}>{cor}</span>
      </div>
      <small className="mudo">{origemDoTermometro(s)}</small>
      {ajuste && s.regra_cor !== cor && (
        <p className="aviso" style={{ margin: "8px 0 0" }}>
          Pela regra a loja está {s.regra_cor}. O ajuste vale até {s.ajuste_ate ? dataCurta(s.ajuste_ate) : "7 dias"}; depois volta a cor da regra. <Link href={`/equipe/portal?id=${portalId}#ficha`}>Revisar o ajuste</Link>
        </p>
      )}
      {s.regra_cor !== "Verde" && motivos.length > 0 && (
        <>
          <p className="ajuda" style={{ margin: "8px 0 4px" }}>Os motivos da regra{s.regra_cor === "Vermelho" ? " (a Camilla foi avisada quando a loja virou vermelha)" : ""}:</p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {motivos.map((m, i) => (
              <li key={i}>{m.tipo === "combinado" ? "Combinado da loja vencido: " : ""}{m.texto}{m.desde ? <small className="mudo"> · venceu em {dataCurta(m.desde)}</small> : null}</li>
            ))}
          </ul>
        </>
      )}
      {s.precisa_atencao && <p className="ajuda" style={{ margin: "8px 0 0" }} data-atencao-motivos>Precisa de atenção: {s.motivos_atencao.join(" · ")}.</p>}
    </div>
  );
}
