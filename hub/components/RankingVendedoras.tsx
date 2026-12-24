"use client";

import { EmAtualizacao } from "@/components/EmAtualizacao";
import { moeda } from "@/lib/formato";
import { fmtPa, indicadores, type Caixa } from "@/lib/caixa";
import { buscarCaixa, mesDeHoje, nomeMes } from "@/lib/caixa";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { ranking } from "@/lib/envios";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;

/** Ranking de quem vendeu mais, em barras. Só quem vende entra (a lista vem do caixa, por vendedora). */
export function RankingVendedoras({ lista, titulo, minimo = 1, compacto = false, portalId }: { lista: (Pick<Caixa, "vendedoras"> & { faturamento?: number })[]; titulo: string; minimo?: number; compacto?: boolean; portalId?: string }) {
  const r = ranking(lista);
  if (r.length < minimo) return null;
  const max = r[0]?.faturamento || 1;
  const somaRanking = r.reduce((t, v) => t + v.faturamento, 0);
  // O ranking é só de quem vende no time; a venda dos sócios (só dono) e o total da loja ficam escritos, para a soma bater.
  const socios = lista.reduce((t, c) => t + (c.vendedoras ?? []).filter((v) => v.dono).reduce((s, v) => s + (v.faturamento || 0), 0), 0);
  const totalMes = lista.every((c) => typeof c.faturamento === "number") ? lista.reduce((t, c) => t + (c.faturamento ?? 0), 0) : null;
  const medalha = ["1º", "2º", "3º"];
  const cores = ["var(--grad)", "var(--acento)", "var(--texto-apoio)"];
  return (
    <div className={compacto ? "card" : "card mt"} style={compacto ? { padding: 12, height: "100%", boxSizing: "border-box" } : undefined}>
      <div className="linha entre" style={{ gap: 8 }}>
        <b style={{ fontSize: compacto ? "var(--fs-apoio)" : undefined }}>{titulo}</b>
        <small className="mudo" style={NUM}>{moeda(somaRanking)}</small>
      </div>
      {(socios > 0 || (totalMes != null && Math.abs(totalMes - somaRanking) >= 1)) && (
        <small className="mudo" style={{ ...NUM, display: "block", marginTop: 4 }} data-ranking-socios>
          {socios > 0 ? `Venda dos sócios (fora do ranking): ${moeda(socios)}` : "Fora do ranking: vendas sem vendedora do time"}{totalMes != null ? ` · Total do mês: ${moeda(totalMes)}` : ""}
        </small>
      )}
      <EmAtualizacao portalId={portalId} superficie="campeoes_ranking" style={{ marginTop: 6 }} />
      {r.map((v, i) => {
        const k = indicadores({ faturamento: v.faturamento, vendas: v.vendas, pecas: v.pecas, dias: 1 });
        const pct = Math.max(6, Math.round((v.faturamento / max) * 100));
        return (
          <div key={`${v.nome}-${i}`} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: compacto ? 8 : 12 }}>
            <span style={{ width: compacto ? 26 : 32, height: compacto ? 26 : 32, borderRadius: "50%", flex: "none", display: "grid", placeItems: "center", background: "var(--soft)", fontSize: compacto ? "var(--fs-texto-p)" : "var(--fs-cartao)" }} aria-hidden>{medalha[i] ?? <small style={{ fontWeight: 700 }}>{i + 1}º</small>}</span>
            <div style={{ flex: 1, minWidth: 0 }} role="img" aria-label={`${i + 1}º ${v.nome}: ${moeda(v.faturamento)}`}>
              <div className="linha entre" style={{ gap: 6, fontSize: compacto ? "var(--fs-apoio)" : "var(--fs-texto-p)" }}>
                <b style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.nome}</b>
                <b style={NUM}>{moeda(v.faturamento)}</b>
              </div>
              <div style={{ height: compacto ? 7 : 10, borderRadius: 99, background: "var(--soft)", marginTop: 3, overflow: "hidden" }}>
                <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: cores[Math.min(i, 2)] }} />
              </div>
              <small className="mudo" style={{ ...NUM, fontSize: compacto ? "var(--fs-legenda)" : undefined }}>{v.vendas} {v.vendas === 1 ? "venda" : "vendas"}{k.pa != null ? ` · PA ${fmtPa(k.pa)}` : ""}{k.tkm != null ? ` · ticket ${moeda(k.tkm)}` : ""}</small>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** No Início da loja: o ranking do mês, com o que já foi lançado no caixa. Só aparece com 2 vendedoras ou mais. */
export function RankingDoMes({ compacto = false }: { compacto?: boolean }) {
  const { portal } = usePortal();
  const mes = mesDeHoje();
  // A loja marcada no seletor: o ranking é só dela (com as lojas juntas, a empresa).
  const [loja] = useLojaFoco();
  const { dados } = useDados(() => (portal.sem_equipe ? Promise.resolve([]) : buscarCaixa(portal.id, mes)), [portal.id, mes, portal.sem_equipe]);
  if (!dados) return <Carregando />;
  return <RankingVendedoras lista={loja ? dados.filter((c) => c.loja === loja) : dados} titulo={`Ranking de vendas · ${nomeMes(mes)}`} minimo={2} compacto={compacto} portalId={portal.id} />;
}
