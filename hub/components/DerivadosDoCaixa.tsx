"use client";

// REGRA GERAL: os três relatórios que o caixa diário completo já traz, montados pelo Hub (sem a loja mandar nada):
// Mais vendidos do mês, Produtos vendidos no período (por vendedora) e Estoque por marca (cruzado com a lista de estoque).
import { useDados } from "@/lib/hub";
import { moeda } from "@/lib/formato";
import { FORMAS, buscarCaixa, daLoja, fimDoMes, fmtPa, indicadores, nomeMes, somar, somarPagamentos, somarVendedoras } from "@/lib/caixa";
import { CampeoesPorCategoria } from "@/components/CampeoesPorCategoria";
import { NOME_DERIVADO, buscarDerivados, montarDerivados, type SlotDerivado } from "@/lib/derivados";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;
const SLOTS: SlotDerivado[] = ["mais_vendidos", "lista_vendas", "estoque_marca"];

export function DerivadosDoCaixa({ portalId, mes, loja = "" }: { portalId: string; mes: string; loja?: string }) {
  const { dados } = useDados(async () => {
    const [d, caixa] = await Promise.all([buscarDerivados(portalId, mes, loja), buscarCaixa(portalId, mes).catch(() => [])]);
    return { d, m: d && Object.keys(d.itens ?? {}).length ? await montarDerivados(portalId, mes, loja) : null, caixa: caixa.filter((c) => daLoja(c, loja)) };
  }, [portalId, mes, loja]);
  if (!dados) return null;
  const { d, m, caixa } = dados;
  // Tudo o que o caixa traz, em qualquer loja (com ou sem detalhe de produto): totais, ritmo, formas e vendedoras.
  const t = indicadores(somar(caixa));
  const pag = somarPagamentos(caixa);
  const vend = somarVendedoras(caixa).filter((v) => v.faturamento > 0).sort((a, b) => b.faturamento - a.faturamento);
  return (
    <div className="card mt" id="do-caixa">
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0 }}>Do caixa · {nomeMes(mes)}{loja ? ` · ${loja}` : ""}</h3>
        {d && <small className="mudo" style={NUM}>{d.dias_com_produtos} de {d.dias_caixa} dias do caixa com os produtos</small>}
      </div>
      <p className="ajuda" style={{ margin: "4px 0 0" }}>Com o caixa do dia lançado com os produtos, o Hub monta estes três sozinho. A loja não precisa mandar esses relatórios.</p>
      {caixa.length > 0 && (
        <div className="grade g2 mt">
          <div>
            <b>O que o caixa trouxe</b>
            <p className="frente-frase" style={NUM}>{moeda(t.faturamento)} em {t.dias} {t.dias === 1 ? "dia" : "dias"} · {t.vendas} vendas · {t.pecas} peças{t.pa != null ? ` · P.A. ${fmtPa(t.pa)}` : ""}{t.tkm != null ? ` · ticket ${moeda(t.tkm)}` : ""}</p>
            {Object.keys(pag).length > 0 && <small className="mudo" style={NUM}>{FORMAS.filter((f) => pag[f.chave]).map((f) => `${f.nome} ${moeda(pag[f.chave]!)}`).join(" · ")}</small>}
          </div>
          {vend.length > 0 && (
            <div>
              <b>Por vendedora</b>
              <ol className="lista-curta">{vend.map((v) => <li key={(v.pessoa_id ?? "o") + v.nome} style={NUM}>{v.nome}{v.dono ? " (dona)" : ""} <small className="mudo">· {moeda(v.faturamento)} · {v.vendas} vendas · {v.pecas} peças</small></li>)}</ol>
            </div>
          )}
        </div>
      )}
      {!m ? (
        <p className="ajuda" style={{ margin: "8px 0 0" }}>{caixa.length
          ? "Fonte parcial: o caixa desta loja traz valores e quantidades, sem o detalhe de cada produto. Os mais vendidos por item só aparecem se o sistema da loja trouxer os produtos no relatório do caixa; não precisa mandar outro relatório."
          : "Ainda sem caixa lançado neste mês."}</p>
      ) : (
        <>
          <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}>
            {SLOTS.map((s) => {
              const x = d?.itens?.[s];
              return <span key={s} className={`selo ${x?.estado === "derivado" ? "feito" : x ? "andamento" : "espera"}`} title={x?.texto}>{NOME_DERIVADO[s]}: {x?.estado === "derivado" ? "pronto pelo caixa" : x ? "derivado parcial" : "sem dado"}</span>;
            })}
          </div>
          <div className="grade g2 mt">
            <div>
              {/* Regra universal: por categoria, em peças (nunca por item). */}
              <CampeoesPorCategoria portalId={portalId} loja={loja} de={`${mes}-01`} ate={fimDoMes(mes)} periodo={`Mês de ${nomeMes(mes)}`} limite={10}
                titulo={<b>{NOME_DERIVADO.mais_vendidos}</b>} />
            </div>
            <div>
              <b>{NOME_DERIVADO.lista_vendas}</b>
              <p className="frente-frase" style={NUM}>{m.produtos.length} produtos · {m.pecas.toLocaleString("pt-BR")} peças · {moeda(m.valor)}</p>
              {m.vendedoras.length > 0 && <ol className="lista-curta">{m.vendedoras.map((v) => <li key={v.nome} style={NUM}>{v.nome} <small className="mudo">· {v.pecas} peças · {moeda(v.valor)}</small></li>)}</ol>}
            </div>
          </div>
          <div className="mt">
            <b>{NOME_DERIVADO.estoque_marca}</b> {m.fotoEstoque && <small className="mudo">· lista de estoque de {m.fotoEstoque.split("-").reverse().join("/")}</small>}
            {d?.itens?.estoque_marca && <p className="ajuda" style={{ margin: "2px 0 0" }}>{d.itens.estoque_marca.texto}</p>}
            {/* Leitura total: sem a lista inteira do estoque lida, nenhum número de amostra. */}
            {m.fotoEstoque && !m.listaCompleta && <p className="aviso mt" style={{ margin: "6px 0 0" }}>Aguardando a leitura completa do estoque: {Math.round(m.listaLida * 100)}% das peças da lista de {m.fotoEstoque.split("-").reverse().join("/")} já lidas. O estoque por marca aparece quando a lista inteira estiver lida.</p>}
            {m.listaCompleta && m.marcas.length > 0 && !(m.marcas.length === 1 && m.marcas[0].marca === "Sem marca na lista") && (
              <div className="tabela-wrap mt">
                <table className="tabela">
                  <thead><tr><th>Marca</th><th>Peças no estoque</th><th>Preço de custo</th><th>Preço de venda</th><th>Vendidas no mês</th></tr></thead>
                  <tbody>{m.marcas.slice(0, 15).map((x) => <tr key={x.marca} style={NUM}><td>{x.marca}</td><td>{x.pecas.toLocaleString("pt-BR")}</td><td>{x.custo ? moeda(x.custo) : "—"}</td><td>{x.venda ? moeda(x.venda) : "—"}</td><td>{x.vendidas}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
