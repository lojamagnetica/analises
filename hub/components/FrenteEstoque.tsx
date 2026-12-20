"use client";

// Frente Estoque (número de cabeça, parados e campeões), alimentada pelos relatórios que a loja já manda.
import Link from "next/link";
import { Carregando, useDados, useLojaFocoDe } from "@/lib/hub";
import { moeda } from "@/lib/formato";
import { buscarEstoqueDetalhe } from "@/lib/frentes";
import { fraseEmLeitura } from "@/lib/numeros-calculo";
import { FRENTES } from "@/lib/fontes";
import { SeloFonte } from "@/components/QuatroFrentes";

/** Valor com centavos (o número do relatório, sem arredondar). */
const centavos = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function FrenteEstoque({ portalId }: { portalId: string }) {
  const loja = useLojaFocoDe(portalId);
  const { dados: d } = useDados(() => buscarEstoqueDetalhe(portalId, loja), [portalId, loja]);
  if (!d) return <Carregando />;
  if (d.fonte.estado === "nao_se_aplica") return null;
  const r = d.resumo;
  const meses = (m: number) => m.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return (
    <section className="card mb frente-pagina">
      <div className="linha entre" style={{ gap: 8 }}>
        <span className="frente-titulo">Estoque hoje</span>
        <SeloFonte estado={r.valor != null ? (d.fonte.estado === "sem_fonte" ? "automatico" : d.fonte.estado) : d.manual ? "manual" : d.fonte.estado === "automatico" ? "sem_fonte" : d.fonte.estado} />
      </div>
      {r.valor != null ? (
        <>
          <div className="frente-numero">{moeda(r.valor)}{r.meses != null && <small className="frente-sub"> = {meses(r.meses)} {r.meses >= 1.5 ? "meses" : "mês"} de venda</small>}</div>
          <p className="frente-frase">{r.base === "custo" ? "A preço de custo" : "A preço de venda"}, pela foto de {r.data?.split("-").reverse().join("/")}{(d.foto?.lojas.length ?? 0) > 1 ? ` (${d.foto!.lojas.map((x) => `${x.loja}: ${x.data.split("-").reverse().join("/")}`).join(" · ")})` : ""}.{r.variacao != null ? ` ${r.variacao < 0 ? "Caiu" : "Subiu"} ${moeda(Math.abs(r.variacao))} desde a foto anterior.` : ""}</p>
          {d.foto && (
            <p className="frente-frase" style={{ marginTop: 4 }}>
              Relatório de {d.foto.data.split("-").reverse().join("/")}:{" "}
              {[d.foto.pecas != null ? `${Number(d.foto.pecas).toLocaleString("pt-BR")} peças` : "",
                d.foto.valor_venda != null ? `${centavos(Number(d.foto.valor_venda))} a preço de venda` : "",
                d.foto.valor_custo != null ? `${centavos(Number(d.foto.valor_custo))} a custo` : ""].filter(Boolean).join(" · ")}.
            </p>
          )}
        </>
      ) : d.manual ? (
        <div className="frente-numero">{moeda(Number(d.manual.valor))}<small className="frente-sub"> à mão, semana de {d.manual.semana.split("-").reverse().join("/")}</small></div>
      ) : d.emLeitura.length ? null : (
        <p className="frente-frase">Para esta parte funcionar, falta o relatório de estoque. {FRENTES.find((f) => f.id === "estoque")?.ativar} <Link className="link-loja" href="/envios">Enviar o relatório</Link></p>
      )}
      {d.emLeitura.length > 0 && (
        // Relatório mais novo ainda sendo lido em partes: o número acima é a última foto completa.
        <div className="aviso mt">
          {fraseEmLeitura(d.emLeitura).replace(/^./, (c) => c.toUpperCase())}.{" "}
          {r.valor != null ? "O número acima continua sendo o da última foto completa até a última parte ser lida." : "O número aparece quando a última parte for lida."}
        </div>
      )}
      <div className="grade g2 mt">
        <div>
          <b>Produtos parados</b> <small className="mudo">sem venda há 60 dias</small>
          {d.parados ? (d.parados.lista.length ? (
            <>
              <p className="frente-frase">{d.parados.parcial ? `Entre os ${d.parados.produtosLidos} produtos de maior valor lidos do relatório (${Math.round(d.parados.cobertura * 100)}% das peças), ` : ""}{d.parados.lista.length} {d.parados.lista.length === 1 ? (d.parados.parcial ? "está parado e soma" : "produto parado soma") : (d.parados.parcial ? "estão parados e somam" : "produtos parados somam")} {moeda(d.parados.soma)} {d.parados.base === "custo" ? "a custo" : "a preço de venda"}.</p>
              <ol className="lista-curta">{d.parados.lista.slice(0, 8).map((p) => <li key={p.produto + (p.codigo ?? "")}>{p.produto} <small className="mudo">· {p.quantidade} un. · {moeda(p.valor)}</small></li>)}</ol>
            </>
          ) : <p className="frente-frase">{d.parados.parcial ? `Nenhum parado entre os ${d.parados.produtosLidos} produtos de maior valor lidos do relatório (${Math.round(d.parados.cobertura * 100)}% das peças). O resto do estoque ainda não foi conferido.` : "Nenhum produto parado: tudo o que está no estoque vendeu nos últimos 60 dias."}</p>)
          : <p className="mudo" style={{ margin: "4px 0 0" }}>{!d.temDetalhe ? "Falta o relatório de vendas por produto no Fechamento de caixa para saber o que parou." : "O detalhe de vendas por produto ainda não cobre 60 dias. Os parados aparecem quando cobrir."}</p>}
        </div>
        <div>
          <b>Campeões</b> <small className="mudo">mais vendidos em 30 dias</small>
          {d.campeoes.length ? <ol className="lista-curta">{d.campeoes.slice(0, 8).map((c) => <li key={c.produto}>{c.produto} <small className="mudo">· {c.quantidade} un. · {moeda(c.valor)}</small></li>)}</ol>
            : <p className="mudo" style={{ margin: "4px 0 0" }}>Aparecem quando o relatório de vendas por produto entrar no Fechamento de caixa.</p>}
        </div>
      </div>
    </section>
  );
}
