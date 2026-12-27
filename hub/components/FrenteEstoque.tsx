"use client";

// Frente Estoque (número de cabeça, parados e campeões), alimentada pelos relatórios que a loja já manda.
import { EmAtualizacao } from "@/components/EmAtualizacao";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Carregando, useDados, useHub, useLojaFocoDe } from "@/lib/hub";
import { hoje, moeda } from "@/lib/formato";
import { CampeoesPorCategoria } from "@/components/CampeoesPorCategoria";
import { somarDias } from "@/lib/acoes-mes";
import { buscarEstoqueDetalhe } from "@/lib/frentes";
import { doisPrecos, fraseEmLeitura } from "@/lib/numeros-calculo";

/** A regra escrita embaixo da análise: parcial (com o % das peças lidas) ou completa. */
export function RegraDaLeitura({ parcial, cobertura, diasVendas, periodo, indicio }: { parcial: boolean; cobertura: number; diasVendas?: number; periodo?: string; indicio?: boolean }) {
  // Fonte única: a lista inteira foi lida; o que se declara é o período das vendas.
  if (periodo) return <p className={indicio ? "aviso" : "ajuda"} data-periodo-do-parado style={{ margin: "6px 0 0" }}><b>Período comparado:</b> {periodo}.{indicio ? " Trate como indício, não como certeza." : ""}</p>;
  const poucosDias = diasVendas != null && diasVendas < 60;
  if (!parcial && !poucosDias) return <p className="ajuda" style={{ margin: "6px 0 0" }}>Análise completa: a lista inteira do estoque foi lida{diasVendas != null ? " e as vendas por produto cobrem 60 dias" : ""}.</p>;
  const partes = [parcial ? `feita com os produtos de maior valor parado lidos do relatório, ${Math.round(cobertura * 100)}% das peças do estoque` : "",
    poucosDias ? `parado medido em ${diasVendas} dias de vendas por produto (o completo usa 60 dias)` : ""].filter(Boolean);
  return <p className="aviso" style={{ margin: "6px 0 0" }}><b>Análise parcial:</b> {partes.join("; ")}.{parcial ? " O restante da lista não entrou nesta conta." : ""}</p>;
}

/** Parados por categoria (mesma conta e mesma foto do Diagnóstico, do Estoque e do Plano Mensal). */
export function ParadosPorCategoria({ grupos }: { grupos: { categoria: string; produtos: number; pecas: number; custo: number | null; venda: number | null; diasParado: number | null }[] }) {
  if (!grupos.length) return null;
  return (
    <div className="tabela-wrap mt">
      <table className="tabela">
        <thead><tr><th>Categoria</th><th>Peças</th><th>Preço de custo</th><th>Preço de venda</th><th>Tempo parado</th></tr></thead>
        <tbody>{grupos.slice(0, 12).map((g) => (
          <tr key={g.categoria}><td>{g.categoria}</td><td>{g.pecas.toLocaleString("pt-BR")}</td><td>{g.custo != null ? moeda(g.custo) : "—"}</td><td>{g.venda != null ? moeda(g.venda) : "—"}</td>
            <td>{g.diasParado != null ? `${g.diasParado} dias desde a entrada` : "sem data de entrada no relatório"}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

// Variação desde a foto anterior, nos dois preços.
const varTxt = (c: number | null, v: number | null) => {
  const um = (rot: string, x: number | null) => (x != null && x !== 0 ? `${rot} ${x < 0 ? "caiu" : "subiu"} ${moeda(Math.abs(x))}` : "");
  const t = [um("o preço de custo", c), um("o preço de venda", v)].filter(Boolean).join(" e ");
  return t ? ` Desde a foto anterior, ${t}.` : "";
};
import { EstoqueConferido } from "@/components/EstoqueConferido";
import { FRENTES } from "@/lib/fontes";
import { SeloFonte } from "@/components/QuatroFrentes";

/** Valor com centavos (o número do relatório, sem arredondar). */
const centavos = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function FrenteEstoque({ portalId }: { portalId: string }) {
  const loja = useLojaFocoDe(portalId);
  const { portal } = useHub();
  const lojas = portal?.id === portalId ? portal.lojas ?? [] : [];
  // Histórico por data: a foto escolhida (vazio = a vigente). Trocar de loja volta para a vigente.
  const [escolhida, setEscolhida] = useState("");
  useEffect(() => setEscolhida(""), [loja]);
  const { dados: d } = useDados(() => buscarEstoqueDetalhe(portalId, loja, escolhida, lojas), [portalId, loja, escolhida, lojas.join("|")]);
  if (!d) return <Carregando />;
  if (d.fonte.estado === "nao_se_aplica") return null;
  if (d.unico) return <EstoqueConferido u={d.unico} manual={d.manual} />;
  const r = d.resumo;
  const meses = (m: number) => m.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  // Proteção (23/12/2026): leitura suspeita de parcial não vira selo nem meses de venda.
  const suspeita = d.foto?.suspeita ?? (r.meses != null && r.meses < 1 ? "deu menos de 1 mês de venda, pouco demais para o total inteiro" : null);
  return (
    <section className="card mb frente-pagina">
      <div className="linha entre" style={{ gap: 8 }}>
        <span className="frente-titulo">Estoque hoje</span>
        <SeloFonte estado={suspeita ? "parcial" : r.valor != null ? (d.fonte.estado === "sem_fonte" ? "automatico" : d.fonte.estado) : d.manual ? "manual" : d.fonte.estado === "automatico" ? "sem_fonte" : d.fonte.estado} />
      </div>
      {r.valor != null ? (
        <>
          <div className="frente-numero estoque-dois-precos">
            <span><small className="frente-sub">Preço de custo</small> {r.custo != null ? moeda(r.custo) : <small className="mudo">não veio no relatório</small>}</span>
            <span><small className="frente-sub">Preço de venda</small> {r.venda != null ? moeda(r.venda) : <small className="mudo">não veio no relatório</small>}</span>
          </div>
          {suspeita
            ? <p className="aviso" data-estoque-parcial style={{ margin: "6px 0" }}><b>Análise parcial:</b> estes são os valores que o Hub leu do relatório, mas {suspeita}. Não é o total do estoque: nenhuma orientação de compra sai daqui até a leitura completa.</p>
            : <div>{r.meses != null && <small className="frente-sub">Dá {meses(r.meses)} {r.meses >= 1.5 ? "meses" : "mês"} de venda</small>}</div>}
          <p className="frente-frase">Pela foto de {r.data?.split("-").reverse().join("/")}{(d.foto?.lojas.length ?? 0) > 1 ? ` (${d.foto!.lojas.map((x) => `${x.loja}: ${x.data.split("-").reverse().join("/")}`).join(" · ")})` : ""}.{varTxt(r.varCusto, r.varVenda)}</p>
          {d.foto?.parciais?.length ? (
            <p className="aviso" data-estoque-parcial-de-lado style={{ margin: "6px 0" }}>
              <b>Análise parcial (não substitui o total):</b>{" "}
              {d.foto.parciais.map((p) => `o relatório de ${p.data.split("-").reverse().join("/")}${p.loja ? ` (${p.loja})` : ""} trouxe só parte do estoque (${[p.pecas != null ? `${Number(p.pecas).toLocaleString("pt-BR")} peças` : "", doisPrecos(p.valor_custo != null ? Number(p.valor_custo) : null, p.valor_venda != null ? Number(p.valor_venda) : null, centavos)].filter(Boolean).join(" · ")})`).join("; ")}. Vale o relatório completo de {d.foto.data.split("-").reverse().join("/")}.
            </p>
          ) : null}
          {d.foto && (
            <p className="frente-frase" style={{ marginTop: 4 }}>
              Relatório de {d.foto.data.split("-").reverse().join("/")}:{" "}
              {[d.foto.pecas != null ? `${Number(d.foto.pecas).toLocaleString("pt-BR")} peças` : "",
                doisPrecos(d.foto.valor_custo != null ? Number(d.foto.valor_custo) : null, d.foto.valor_venda != null ? Number(d.foto.valor_venda) : null, centavos)].filter(Boolean).join(" · ")}.
            </p>
          )}
        </>
      ) : d.manual ? (
        <div className="frente-numero">{moeda(Number(d.manual.valor))}<small className="frente-sub"> à mão, semana de {d.manual.semana.split("-").reverse().join("/")}</small></div>
      ) : d.emLeitura.length ? null : (
        <p className="frente-frase">Para esta parte funcionar, falta o relatório de estoque. {FRENTES.find((f) => f.id === "estoque")?.ativar} <Link className="link-loja" href="/estoque-compras/relatorios#relatorios">Enviar o relatório</Link></p>
      )}
      {d.vendoAnterior && (
        <div className="aviso mt">Você está vendo a foto de {d.foto?.data.split("-").reverse().slice(0, 2).join("/")}, que já foi a vigente. <button type="button" className="link-loja" onClick={() => setEscolhida("")}>Voltar para a foto vigente</button></div>
      )}
      {d.historico.length > 1 && (
        <div className="mt">
          <b>Histórico por data</b> <small className="mudo">cada relatório gera uma foto; a nova vira a vigente e as anteriores ficam guardadas</small>
          <div className="chips" style={{ marginTop: 6 }}>
            {d.historico.map((h, i) => {
              const ativa = escolhida ? escolhida === h.id : i === 0;
              return (
                <button key={h.id} type="button" className={`chip${ativa ? " escolhido" : ""}`} onClick={() => setEscolhida(i === 0 ? "" : h.id)}>
                  {h.data.split("-").reverse().slice(0, 2).join("/")}{i === 0 ? " · vigente" : ""}{h.valor_custo != null ? ` · ${moeda(Number(h.valor_custo))}` : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {d.envios.length > 0 && (
        <div className="mt">
          <b>Os envios de estoque e o que o Hub fez</b>
          {d.envios.map((e) => (
            <div key={e.nome + e.em} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)", alignItems: "flex-start" }}>
              <span style={{ minWidth: 0 }}><small className="mudo" style={{ overflowWrap: "anywhere" }}>{e.nome} · recebido em {new Date(e.em).toLocaleString("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small><br />{e.texto}</span>
              <span className={`selo ${e.estado === "gerada" ? "feito" : e.estado === "falhou" ? "erro" : "andamento"}`}>{e.estado === "gerada" ? "análise gerada" : e.estado === "falhou" ? "falhou" : e.estado === "lendo" ? "em leitura" : "recebido"}</span>
            </div>
          ))}
        </div>
      )}
      {d.porLojaPede && lojas.length > 1 && <p className="ajuda mt">Escolha uma loja no topo para ver o histórico e os envios de estoque de cada loja.</p>}
      {d.emLeitura.length > 0 && (
        // Relatório mais novo ainda sendo lido em partes: o número acima é a última foto completa.
        <div className="aviso mt">
          {fraseEmLeitura(d.emLeitura).replace(/^./, (c) => c.toUpperCase())}.{" "}
          {r.valor != null ? "O número acima continua sendo o da última foto completa até a última parte ser lida." : "O número aparece quando a última parte for lida."}
        </div>
      )}
      <div className="grade g2 mt">
        <div>
          <b>Produtos parados</b> <small className="mudo">sem venda há 60 dias</small> <EmAtualizacao portalId={portalId} superficie="estoque_parados" />
          {/* Sem a lista inteira lida, a análise sai com o que foi lido e a regra fica escrita embaixo (análise parcial). */}
          {d.parados && d.parados.produtosLidos === 0 ? <p className="mudo" style={{ margin: "4px 0 0" }}>Aguardando a leitura do estoque por produto.</p>
          : d.parados ? (d.parados.lista.length ? (
            <>
              <p className="frente-frase">{d.parados.lista.length} {d.parados.lista.length === 1 ? "produto parado soma" : "produtos parados somam"} {doisPrecos(d.parados.somaCusto, d.parados.somaVenda, moeda).replace("Preço de custo", "preço de custo")}.</p>
              <ol className="lista-curta">{d.parados.lista.slice(0, 8).map((p) => <li key={p.produto + (p.codigo ?? "")}>{p.produto} <small className="mudo">· {p.quantidade} un. · {moeda(p.valor)}</small></li>)}</ol>
              <ParadosPorCategoria grupos={d.parados.porCategoria} />
              <RegraDaLeitura parcial={d.parados.parcial} cobertura={d.parados.cobertura} diasVendas={d.parados.diasVendas} />
            </>
          ) : <p className="frente-frase">Nenhum produto parado: tudo o que está no estoque vendeu nos últimos 60 dias.</p>)
          : <p className="mudo" style={{ margin: "4px 0 0" }}>{!d.temDetalhe ? "Falta o relatório de vendas por produto no Fechamento de caixa para saber o que parou." : "O detalhe de vendas por produto ainda não cobre 60 dias. Os parados aparecem quando cobrir."}</p>}
        </div>
        <div>
          {/* Regra universal: campeões por categoria, em peças (nunca por item). */}
          <CampeoesPorCategoria portalId={portalId} loja={loja} de={somarDias(hoje(), -30)} ate={hoje()} periodo="Mais vendidos em 30 dias"
            titulo={<><b>Campeões</b> <EmAtualizacao portalId={portalId} superficie="campeoes_ranking" /></>}
            semDado="Aparecem quando o relatório de vendas por produto entrar no Fechamento de caixa." />
        </div>
      </div>
    </section>
  );
}
