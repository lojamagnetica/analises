"use client";

// O Plano de acompanhamento 2026 no topo do Painel da empresa (a primeira tela da equipe):
// marcos atrasados e da semana (com a caixinha de feito) e os contratos que acabam em até 60 dias.
import Link from "next/link";
import { dia, diasAte } from "@/lib/formato";
import { momentoContrato, salvarPlanoLoja, semValores, situacaoMarco, type LinhaPlano, type Marco } from "@/lib/acompanhamento";

export function PlanoAcompanhamento({ lojas, ver, salvo }: { lojas: LinhaPlano[]; ver: boolean; salvo: () => void }) {
  const txt = (t: string) => (ver ? t : semValores(t));
  const marcos = lojas.flatMap((l) => (l.p?.marcos ?? []).map((m) => ({ l, m, s: situacaoMarco(m) })));
  const atrasados = marcos.filter((x) => x.s === "atrasado").sort((a, b) => (a.m.data ?? "").localeCompare(b.m.data ?? ""));
  const semana = marcos.filter((x) => x.s === "semana").sort((a, b) => (a.m.data ?? "").localeCompare(b.m.data ?? ""));
  const logo = lojas.filter((l) => l.fim && diasAte(l.fim) <= 60);

  async function marcar(l: LinhaPlano, m: Marco) {
    await salvarPlanoLoja(l.loja.id, { marcos: (l.p?.marcos ?? []).map((x) => x.id === m.id ? { ...x, feito: !x.feito } : x) });
    salvo();
  }
  const linha = ({ l, m }: { l: LinhaPlano; m: Marco }, classe: string) => (
    <label key={m.id} className="linha entre" style={{ gap: 8, alignItems: "flex-start", padding: "4px 0" }}>
      <span className="linha" style={{ gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" checked={m.feito} onChange={() => marcar(l, m)} />
        <span><b>{l.loja.loja}</b> · {txt(m.texto)}</span>
      </span>
      <span className={`selo ${classe}`}>{dia(m.data).slice(0, 5)}</span>
    </label>
  );

  return (
    <div className="card mb">
      <div className="linha entre">
        <h2 style={{ margin: 0 }}>Plano de acompanhamento 2026</h2>
        <Link href="/empresa/plano-2026">Abrir o plano completo →</Link>
      </div>
      <div className="grade g3" style={{ marginTop: 12 }}>
        <div>
          <p style={{ margin: "0 0 6px" }}><b>Atrasados</b> <span className="selo erro">{atrasados.length}</span></p>
          {atrasados.length === 0 && <p className="mudo">Nenhum marco atrasado.</p>}
          {atrasados.map((x) => linha(x, "erro"))}
        </div>
        <div>
          <p style={{ margin: "0 0 6px" }}><b>Esta semana</b> <span className="selo alerta">{semana.length}</span></p>
          {semana.length === 0 && <p className="mudo">Nenhum marco nos próximos 7 dias.</p>}
          {semana.map((x) => linha(x, "alerta"))}
        </div>
        <div>
          <p style={{ margin: "0 0 6px" }}><b>Contratos que acabam em até 60 dias</b> <span className="selo espera">{logo.length}</span></p>
          {logo.length === 0 && <p className="mudo">Nenhum contrato acaba nos próximos 60 dias.</p>}
          {logo.map((l) => {
            const d = diasAte(l.fim);
            const mo = momentoContrato(l.fim);
            return (
              <div key={l.loja.id} className="linha entre" style={{ padding: "4px 0" }}>
                <span><b>{l.loja.loja}</b><br /><small className="mudo">{mo?.rotulo ?? ""}</small></span>
                <span className={`selo ${d <= 30 ? "erro" : "alerta"}`}>{d < 0 ? "venceu" : d === 0 ? "hoje" : `em ${d} dias`}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
