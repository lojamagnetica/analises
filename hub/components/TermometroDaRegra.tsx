"use client";

// O termômetro pela regra (fonte única: termometro_regra no banco, o mesmo cálculo que dispara o alerta da loja
// vermelha para a Camilla). Mostra a cor, desde quando, os motivos e a divergência com a marcação à mão.
// O alerta abre a ficha aqui (#termometro-motivos).
import Link from "next/link";
import { useEffect } from "react";
import { useDados } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { supabaseBrowser } from "@/lib/supabase/client";

type Regra = { cor: "Vermelho" | "Amarelo" | null; desde: string | null; motivos: { tipo: string; texto: string; desde?: string }[]; manual: string | null; divergente: boolean };

export function TermometroDaRegra({ portalId }: { portalId: string }) {
  const { dados: r } = useDados(async () => {
    const { data, error } = await supabaseBrowser().rpc("termometro_regra", { p: portalId });
    if (error) throw new Error(error.message);
    return (data ?? null) as Regra | null;
  }, [portalId]);
  // Veio pelo alerta: rola até os motivos.
  useEffect(() => {
    if (r && window.location.hash === "#termometro-motivos") setTimeout(() => document.getElementById("termometro-motivos")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  }, [r]);
  if (!r || !r.cor) return null;
  const vermelho = r.cor === "Vermelho";
  const diverge = r.manual !== r.cor && r.manual !== "Vermelho";
  return (
    <div id="termometro-motivos" className="card mb card-borda" style={{ ["--c" as string]: vermelho ? "var(--red)" : "var(--orange)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <b>Pela regra, a loja está {r.cor}{vermelho && r.desde ? ` desde ${dataCurta(r.desde)}` : ""}</b>
        <span className={`selo ${vermelho ? "erro" : "alerta"}`}>{r.cor}</span>
      </div>
      {diverge && (
        <p className="aviso" style={{ margin: "8px 0 0" }}>
          Divergência: o termômetro está {r.manual ? `marcado à mão como ${r.manual}` : "sem cor marcada"}, mas a regra diz {r.cor}. <Link href={`/equipe/portal?id=${portalId}`}>Revisar o termômetro</Link>
        </p>
      )}
      <p className="ajuda" style={{ margin: "8px 0 4px" }}>Os motivos{vermelho ? " (a Camilla foi avisada quando a loja virou vermelha)" : ""}:</p>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {r.motivos.map((m, i) => (
          <li key={i}>{m.tipo === "combinado" ? "Combinado da loja vencido: " : ""}{m.texto}{m.desde ? <small className="mudo"> · venceu em {dataCurta(m.desde)}</small> : null}</li>
        ))}
      </ul>
    </div>
  );
}
