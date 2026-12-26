"use client";

// A meta da campanha na "Sua campanha": o valor vem SÓ do Plano do mês (metaDaCampanha; mês inteiro = a meta do mês),
// o vendido vem do Fechamento de caixa no período da campanha e as conferências de segunda saem dos dias da campanha.
// A conta da meta (meta ÷ ticket = vendas; vendas ÷ conversão = alcance) é só calculadora: nada é gravado.
import { useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useDados } from "@/lib/hub";
import { dataCurta, hoje, moeda } from "@/lib/formato";
import { buscarPlano, metaDaCampanha } from "@/lib/plano-mes";
import { somarMes } from "@/lib/caixa";
import type { Campanha } from "@/lib/campanha";

const RE_CONF = /^Conferência \((\d+)% da meta da campanha\): ?(.*)$/;

export function MetaDaCampanha({ c }: { c: Campanha }) {
  const mes = c.inicio.slice(0, 7);
  const [conversao, setConversao] = useState(20);
  const { dados } = useDados(async () => {
    const sb = supabaseBrowser();
    const ate = [c.fim, hoje()].sort()[0];
    let q1 = sb.from("loja_caixa").select("dia, faturamento, vendas").eq("portal_id", c.portal_id).gte("dia", c.inicio).lte("dia", ate);
    let q2 = sb.from("loja_caixa").select("faturamento, vendas").eq("portal_id", c.portal_id).gte("dia", `${somarMes(mes, -1)}-01`).lt("dia", `${mes}-01`);
    if (c.loja) { q1 = q1.eq("loja", c.loja); q2 = q2.eq("loja", c.loja); }
    const [plano, { data: cx }, { data: antes }] = await Promise.all([buscarPlano(c.portal_id, mes), q1, q2]);
    const vendido = (cx ?? []).reduce((t, x) => t + Number(x.faturamento ?? 0), 0);
    const ant = (antes ?? []) as { faturamento: number; vendas: number | null }[];
    const nVendas = ant.reduce((t, x) => t + Number(x.vendas ?? 0), 0);
    const ticket = nVendas ? ant.reduce((t, x) => t + Number(x.faturamento ?? 0), 0) / nVendas : null;
    return { meta: metaDaCampanha(plano?.dados, c, mes), vendido, ticket, temCaixa: (cx ?? []).length > 0 };
  }, [c.id]);
  if (!dados) return null;
  const { meta, vendido, ticket } = dados;
  const conferencias = Object.entries(c.dias).filter(([k]) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .flatMap(([d, v]) => (v.destaque ?? "").split("\n\n").map((t) => RE_CONF.exec(t)).filter(Boolean).map((m) => ({ data: d, pct: Number(m![1]), texto: m![2] })))
    .sort((x, y) => x.data.localeCompare(y.data));
  if (!meta.reais && !conferencias.length) return null;
  const vendas = meta.reais && ticket ? Math.ceil(meta.reais / ticket) : null;
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: "var(--orange)" }} data-meta-campanha>
      <h3 style={{ marginTop: 0 }}>Meta da campanha</h3>
      {meta.reais ? (
        <div className="grade g3" style={{ gap: 8 }}>
          <div className="kpi"><small>{meta.doMes ? "Meta (o mês inteiro)" : "Meta da campanha"}</small><b>{moeda(meta.reais)}</b></div>
          <div className="kpi"><small>Vendido no período</small><b>{moeda(vendido)}</b><small className="mudo">{Math.round((vendido / meta.reais) * 100)}% da meta</small></div>
          {meta.pecas_pct ? <div className="kpi"><small>Vender das peças da campanha</small><b>{meta.pecas_pct}%</b><small className="mudo">declarado pela loja</small></div> : null}
        </div>
      ) : <p className="mudo" style={{ margin: 0 }}>A meta desta campanha ainda não está no seu Plano do mês. <Link className="link-loja" href={`/planeje/mes?mes=${mes}`}>Preencher no Plano do mês</Link></p>}
      {conferencias.length > 0 && meta.reais ? (
        <div className="mt">
          <b>Conferências de segunda</b>
          {conferencias.map((f) => {
            const esperado = (meta.reais! * f.pct) / 100;
            const passou = f.data <= hoje();
            return (
              <div key={f.data} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
                <span><b>{dataCurta(f.data).slice(0, 5)}</b> · {f.pct}% da meta ({moeda(esperado)}){f.texto ? ` · ${f.texto}` : ""}</span>
                {passou && <span className={`selo ${vendido >= esperado ? "feito" : "alerta"}`}>{vendido >= esperado ? "no ritmo" : "abaixo: veja o que fazer no dia"}</span>}
              </div>
            );
          })}
        </div>
      ) : null}
      {meta.reais && (
        <details className="mt"><summary className="ajuda" style={{ cursor: "pointer" }}>A conta da meta</summary>
          <p style={{ margin: "6px 0" }}>Meta ÷ ticket = vendas: {moeda(meta.reais)} ÷ {ticket ? moeda(ticket) : "ticket do mês passado (sem caixa)"}{vendas ? ` = ${vendas} vendas` : ""}.</p>
          {vendas && (
            <p style={{ margin: 0 }}>Vendas ÷ conversão = quantas clientes você precisa alcançar: {vendas} ÷ <input type="number" value={conversao} min={1} max={100} style={{ width: 70, display: "inline-block" }} onChange={(e) => setConversao(Math.max(1, Number(e.target.value) || 1))} />% = <b>{Math.ceil(vendas / (conversao / 100))}</b> clientes.</p>
          )}
        </details>
      )}
    </div>
  );
}
