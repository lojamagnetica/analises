"use client";

// Custo das análises (regra 5): quanto cada análise de IA custou, por análise, por loja e no mês.
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados } from "@/lib/hub";
import { dataHora } from "@/lib/formato";
import { NOME_ANALISE, buscarComparacoes, buscarCustos, diferencas, dolar, milTokens, type Agrupado } from "@/lib/custos";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;

function mesDeHoje() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Recife" }).slice(0, 7);
}
function somarMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
const NOME_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function Tabela({ titulo, linhas, total, attr }: { titulo: string; linhas: Agrupado[]; total: number; attr: string }) {
  return (
    <div className="card mb" style={{ overflowX: "auto" }} {...{ [attr]: "" }}>
      <h2 style={{ marginTop: 0 }}>{titulo}</h2>
      {!linhas.length ? <p className="mudo">Nada registrado neste mês.</p> : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-texto-p)", ...NUM }}>
          <thead><tr style={{ textAlign: "left" }}>{["", "Chamadas", "Tokens de entrada", "Tokens de saída", "Custo", "% do mês"].map((h) => <th key={h} style={{ padding: "6px 8px", borderBottom: "1px solid var(--line)" }}>{h}</th>)}</tr></thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.chave} style={{ borderBottom: "1px solid var(--line)" }}>
                <td style={{ padding: "6px 8px" }}><b>{l.rotulo}</b>{l.semPreco > 0 && <div><small className="mudo">{l.semPreco} sem preço cadastrado</small></div>}</td>
                <td style={{ padding: "6px 8px" }}>{l.n}</td>
                <td style={{ padding: "6px 8px" }}>{milTokens(l.entrada)}</td>
                <td style={{ padding: "6px 8px" }}>{milTokens(l.saida)}</td>
                <td style={{ padding: "6px 8px" }}><b>{dolar(l.custo)}</b></td>
                <td style={{ padding: "6px 8px" }}>{total > 0 ? `${Math.round((l.custo / total) * 100)}%` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Piloto da regra 2 (só na Pitanga): cada análise rodou UMA vez nos dois modelos, sobre a mesma entrada. */
function Comparacoes() {
  const { dados } = useDados(() => buscarComparacoes(), []);
  if (!dados) return null;
  return (
    <div className="card mb" data-comparacoes style={{ overflowX: "auto" }}>
      <h2 style={{ marginTop: 0 }}>Piloto: modelo de sempre × modelo novo</h2>
      <p className="ajuda" style={{ marginTop: 0 }}>Só na loja do piloto. A primeira chamada de cada análise roda nos dois modelos sobre a mesma entrada (uma vez só): vale o resultado do modelo de sempre, e o novo fica aqui para comparar. O custo dessa chamada extra entra na conta do mês como comparação.</p>
      {!dados.length ? <p className="mudo">Nenhuma comparação ainda: elas aparecem quando cada análise da loja do piloto rodar pela primeira vez.</p> : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-texto-p)", ...NUM }}>
          <thead><tr style={{ textAlign: "left" }}>{["Análise", "Modelo de sempre", "Modelo novo", "Economia", "Resultado"].map((h) => <th key={h} style={{ padding: "6px 8px", borderBottom: "1px solid var(--line)" }}>{h}</th>)}</tr></thead>
          <tbody>
            {dados.map((c) => {
              const d = diferencas(c.saida_atual, c.saida_nova);
              const ca = Number(c.custo_atual ?? 0), cn = Number(c.custo_novo ?? 0);
              return (
                <tr key={c.id} style={{ borderBottom: "1px solid var(--line)", verticalAlign: "top" }}>
                  <td style={{ padding: "6px 8px" }}><b>{NOME_ANALISE[c.analise] ?? c.analise}</b>{c.etapa ? <div><small className="mudo">{c.etapa}</small></div> : null}<div><small className="mudo">{dataHora(c.criado_em)}</small></div></td>
                  <td style={{ padding: "6px 8px" }}>{c.modelo_atual}<div><b>{dolar(ca)}</b></div></td>
                  <td style={{ padding: "6px 8px" }}>{c.modelo_novo}<div><b>{c.erro_novo ? "deu erro" : dolar(cn)}</b></div></td>
                  <td style={{ padding: "6px 8px" }}>{ca > 0 && !c.erro_novo ? `${Math.round((1 - cn / ca) * 100)}% mais barato` : "—"}</td>
                  <td style={{ padding: "6px 8px", maxWidth: 380 }}>
                    {c.erro_novo ? <span className="selo erro">o novo falhou</span> : d.iguais ? <span className="selo feito">mesmo resultado</span> : <span className="selo alerta">diferente em {d.campos.length} {d.campos.length === 1 ? "ponto" : "pontos"}</span>}
                    {!d.iguais && !c.erro_novo && <div><small className="mudo">{d.campos.slice(0, 6).join(" · ")}{d.campos.length > 6 ? " · …" : ""}</small></div>}
                    {c.erro_novo && <div><small className="mudo">{c.erro_novo}</small></div>}
                    {c.avaliacao && <div className="mt"><small><b>Avaliação:</b> {c.avaliacao}</small></div>}
                    <details className="mt"><summary style={{ cursor: "pointer" }}><small>Ver as duas saídas</small></summary>
                      <div className="grade g2" style={{ gap: 8 }}>
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: "var(--fs-legenda)", maxHeight: 300, overflow: "auto" }}>{c.saida_atual ?? "—"}</pre>
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: "var(--fs-legenda)", maxHeight: 300, overflow: "auto" }}>{c.saida_nova ?? "—"}</pre>
                      </div>
                    </details>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function CustoDasAnalises() {
  const [mes, setMes] = useState(mesDeHoje());
  const { dados } = useDados(() => buscarCustos(mes), [mes]);
  const [a, m] = mes.split("-").map(Number);
  return (
    <>
      <Titulo titulo="Custo das análises" sub="Cada análise de IA do Hub fica registrada aqui: a loja, a análise, o modelo, os tokens e o custo estimado." />
      <div className="linha mb" style={{ gap: 8 }}>
        <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, -1))}>← Mês anterior</button>
        <b>{NOME_MES[m - 1]} de {a}</b>
        {mes < mesDeHoje() && <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, 1))}>Próximo mês →</button>}
      </div>
      {!dados ? <Carregando /> : (
        <>
          <div className="grade g3 mb" style={NUM}>
            <div className="kpi" data-custo-total><small>Custo estimado no mês</small><b style={{ fontSize: "var(--fs-numero)" }}>{dolar(dados.total)}</b><small className="mudo">preço de tabela da API, em dólar</small></div>
            <div className="kpi"><small>Chamadas de IA</small><b style={{ fontSize: "var(--fs-numero)" }}>{dados.n}</b></div>
            <div className="kpi"><small>Custo médio por chamada</small><b style={{ fontSize: "var(--fs-numero)" }}>{dados.n ? dolar(dados.total / dados.n) : "—"}</b></div>
          </div>
          {dados.semPreco > 0 && <p className="aviso mb">{dados.semPreco} {dados.semPreco === 1 ? "chamada usou um modelo" : "chamadas usaram modelos"} sem preço na tabela: elas aparecem sem custo até o preço ser cadastrado.</p>}
          <p className="ajuda mb">O registro começou em 23/12/2026: o que rodou antes disso não aparece. O custo é estimado pelo preço de tabela da Anthropic (o Diagnóstico roda em lote, com desconto de 50%); a fatura real pode variar com impostos e câmbio.</p>
          <Comparacoes />
          <Tabela titulo="Por análise" linhas={dados.porAnalise} total={dados.total} attr="data-por-analise" />
          <Tabela titulo="Por loja" linhas={dados.porLoja} total={dados.total} attr="data-por-loja" />
          <Tabela titulo="Por modelo" linhas={dados.porModelo} total={dados.total} attr="data-por-modelo" />
          <details className="card">
            <summary style={{ cursor: "pointer" }}><b>Últimas chamadas</b></summary>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-legenda)", marginTop: 8, ...NUM }}>
              <tbody>
                {dados.linhas.slice(0, 100).map((l) => (
                  <tr key={l.id} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "4px 6px", whiteSpace: "nowrap" }}>{dataHora(l.criado_em)}</td>
                    <td style={{ padding: "4px 6px" }}>{dados.nomeLoja(l.portal_id)}</td>
                    <td style={{ padding: "4px 6px" }}>{NOME_ANALISE[l.analise] ?? l.analise}{l.etapa ? ` · ${l.etapa}` : ""}</td>
                    <td style={{ padding: "4px 6px" }}>{l.modelo}{l.lote ? " (lote)" : ""}</td>
                    <td style={{ padding: "4px 6px" }}>{milTokens(Number(l.entrada) + Number(l.cache_leitura) + Number(l.cache_escrita))} → {milTokens(Number(l.saida))}</td>
                    <td style={{ padding: "4px 6px" }}><b>{l.custo_usd != null ? dolar(Number(l.custo_usd)) : "sem preço"}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </>
  );
}
