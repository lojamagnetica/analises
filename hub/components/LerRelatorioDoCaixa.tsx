"use client";

import { useState } from "react";
import { moeda } from "@/lib/formato";
import { dia as dataBr } from "@/lib/formato";
import { lerListaDeVendas, type DiaLido } from "@/lib/lista-vendas";
import { textoDoPdf } from "@/lib/pdf-linhas";
import { acharPessoa, salvarCaixa, type Forma, type PessoaComApelidos } from "@/lib/caixa";
import { reais, travaDasFormas } from "@/lib/caixa-trava";
import { salvarItens } from "@/lib/caixa-itens";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const bonito = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const NUM = { fontVariantNumeric: "tabular-nums" } as const;

/** As formas do dia com o vale-troca dentro (soma no faturamento) e o que impede de lançar, se não bater. */
function formasDoDia(d: DiaLido) {
  const pagamentos = { ...d.pagamentos, ...(d.vale > 0 ? { vale_troca: d.vale } : {}) } as Partial<Record<Forma, number>>;
  const soma = Object.values(d.pagamentos).reduce((t: number, v) => t + (v ?? 0), 0) + d.vale;
  const trava = travaDasFormas(d.faturamento, soma, d.vale);
  const fora = d.desconhecidas.length ? ` Forma que o Hub não conhece: ${d.desconhecidas.map((x) => `${x.rotulo} ${reais(x.valor)}`).join(", ")}.` : "";
  return { pagamentos, trava: trava ? `${trava}${fora}` : null };
}

/** Lê o relatório "Lista de Vendas" do sistema (PDF) no próprio aparelho e lança o caixa dos dias: por vendedora, formas de pagamento e produtos. */
export function LerRelatorioDoCaixa({ portalId, loja, equipe, aoLancar }: { portalId: string; loja: string; equipe: PessoaComApelidos[]; aoLancar: () => void }) {
  const [dias, setDias] = useState<DiaLido[] | null>(null);
  const [emitido, setEmitido] = useState("");
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");

  async function ler(arqs: File[]) {
    setErro(""); setOk(""); setDias(null); setLendo(true);
    try {
      let texto = "";
      for (const a of arqs.slice(0, 3)) texto += "\n" + await textoDoPdf(a);
      const lidos = lerListaDeVendas(texto);
      if (!lidos.length) throw new Error("Não achei vendas neste arquivo. Use o relatório \"Lista de Vendas\" do sistema, em PDF.");
      const m = /Emitido em (\d\d\/\d\d\/\d{4}) às (\d\d:\d\d)/.exec(texto);
      setEmitido(m ? m[2].replace(":", "h") : "");
      setDias(lidos);
    } catch (e) { setErro((e as Error).message || "Não deu para ler o arquivo."); } finally { setLendo(false); }
  }

  async function lancar() {
    if (!dias) return;
    // Dia que não bate não é lançado daqui: a loja lança no formulário, onde confere o vale-troca.
    const certos = dias.filter((d) => !formasDoDia(d).trava);
    setErro(""); setSalvando(true);
    try {
      for (const d of certos) {
        const vendedoras = d.vendedoras.map((v) => {
          const p = acharPessoa(equipe, v.nome);
          return { pessoa_id: p?.id ?? null, nome: p ? p.nome : bonito(v.nome), faturamento: v.faturamento, vendas: v.vendas, pecas: v.pecas };
        });
        const obs = `Lido do relatório do sistema${emitido ? ` (emitido às ${emitido})` : ""}.`;
        await salvarCaixa(portalId, { loja, dia: d.dia, faturamento: d.faturamento, vendas: d.vendas, pecas: d.pecas, obs, pagamentos: formasDoDia(d).pagamentos, vendedoras, malinha: null });
      }
      await salvarItens(portalId, loja, certos);
      setOk(`${certos.length === 1 ? "1 dia lançado" : `${certos.length} dias lançados`} com os produtos vendidos.`);
      setDias(null);
      aoLancar();
    } catch (e) { setErro((e as Error).message); } finally { setSalvando(false); }
  }

  const nCertos = (dias ?? []).filter((d) => !formasDoDia(d).trava).length;
  return (
    <div className="card mb">
      <h3 style={{ margin: 0 }}>Lançar pelo relatório do sistema</h3>
      <p className="ajuda" style={{ margin: "4px 0 8px" }}>Suba o PDF &quot;Lista de Vendas&quot; (de um dia ou da semana). O Hub lê no seu aparelho e lança o caixa de cada dia, por vendedora e forma de pagamento, e guarda os produtos para os mais vendidos da semana. Você confere antes de lançar.</p>
      <label className="btn s peq" style={{ cursor: lendo ? "wait" : "pointer", margin: 0 }}>
        {lendo ? "Lendo…" : "Escolher o PDF (até 3)"}
        <input type="file" hidden multiple accept=".pdf,application/pdf" disabled={lendo || salvando} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) ler(f); }} />
      </label>
      {erro && <div className="aviso mt" role="alert">{erro}</div>}
      {ok && <div className="aviso ok mt">{ok}</div>}
      {dias && (
        <>
          <div className="tabela-wrap mt">
            <table className="tabela">
              <thead><tr><th>Dia</th><th>Faturamento</th><th>Vendas</th><th>Peças</th></tr></thead>
              <tbody>
                {dias.map((d) => (
                  <tr key={d.dia} style={NUM}>
                    <td>{dataBr(d.dia)}<div className="mudo" style={{ fontSize: "var(--fs-legenda)" }}>{d.vendedoras.map((v) => `${bonito(v.nome.split(" ")[0])} ${moeda(v.faturamento)}`).join(" · ")}</div>{d.vale > 0 && <div className="mudo" style={{ fontSize: "var(--fs-legenda)" }}>Vale-troca {reais(d.vale)} (entra no faturamento; não é dinheiro em caixa)</div>}{formasDoDia(d).trava && <div role="alert" style={{ fontSize: "var(--fs-legenda)", color: "var(--red)" }}>Não vai ser lançado: {formasDoDia(d).trava}</div>}</td><td>{moeda(d.faturamento)}</td><td>{d.vendas}</td><td>{d.pecas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ajuda" style={{ margin: "6px 0 0" }}>Total: <b>{moeda(dias.reduce((t, d) => t + d.faturamento, 0))}</b> em {dias.reduce((t, d) => t + d.vendas, 0)} vendas. Se algum desses dias já estava lançado, ele é trocado pelos números do relatório. Confira com o total do sistema.</p>
          <div className="linha mt" style={{ gap: 8 }}>
            <button type="button" className="btn p peq" disabled={salvando || !nCertos} onClick={lancar}>{salvando ? "Lançando…" : `Lançar ${nCertos === 1 ? "o dia" : `os ${nCertos} dias`}`}</button>
            <button type="button" className="btn s peq" disabled={salvando} onClick={() => setDias(null)}>Cancelar</button>
          </div>
        </>
      )}
    </div>
  );
}
