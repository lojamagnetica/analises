"use client";

// Os 3 blocos que abrem o Plano Mensal (método da Camilla), nesta ordem: Esse mês no ano passado, Meta do mês e
// Estoque de hoje. Tudo LIDO da fonte única (lib/plano-base.ts). Sem base, o bloco diz o que enviar; nunca fica mudo.
import Link from "next/link";
import { useState } from "react";
import { avisar } from "@/components/Confirmar";
import { RegraDaLeitura } from "@/components/FrenteEstoque";
import { moeda } from "@/lib/formato";
import { useEscondida } from "@/lib/hub";
import { nomeMes } from "@/lib/caixa";
import { doisPrecos } from "@/lib/numeros-calculo";
import { marcarAcaoPassada, type BaseDoMes } from "@/lib/plano-base";
import type { Resultado } from "@/lib/plano-mes";
import { portaPeloTexto } from "@/lib/mapa-final";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;
// Cada relatório sobe na área dona do dado (mapa final, G1): o link leva direto para lá.
const SemBase = ({ o }: { o: string }) => (
  <p className="aviso" style={{ margin: "6px 0 0" }}><b>Sem base</b> — enviar {o} para montar o plano. <Link href={portaPeloTexto(o)}>Abrir onde se manda</Link></p>
);

/** Movimento do parado pelo tempo parado: exposição → desejo → oferta (sem a data de entrada, começa pela exposição). */
export function movimento(dias: number | null) {
  if (dias == null || dias <= 90) return "exposicao" as const;
  if (dias <= 150) return "desejo" as const;
  return "oferta" as const;
}
const MOV = { exposicao: "Exposição", desejo: "Desejo", oferta: "Oferta" };

export function BlocosDoMes({ base, mes, vendido, portalId, podeMarcar, aoMudar }: { base: BaseDoMes; mes: string; vendido: number | null; portalId: string; podeMarcar: boolean; aoMudar: () => void }) {
  const escondida = useEscondida();
  const mp = nomeMes(base.mesPassado).toLowerCase();
  const [marcando, setMarcando] = useState("");
  const marcar = async (titulo: string, r: Resultado) => {
    setMarcando(titulo);
    try { await marcarAcaoPassada(portalId, mes, titulo, r); aoMudar(); } catch (e) { avisar((e as Error).message); } finally { setMarcando(""); }
  };
  const p = base.estoque?.parados ?? null;
  const metaEditada = base.meta != null && base.proposta != null && base.meta !== base.proposta;
  return (
    <div className="mb plano-blocos">
    <div className="grade g2 mb">
      {/* a) Esse mês no ano passado */}
      <div className="card card-borda" style={{ ["--c" as string]: "var(--ink)" }}>
        <small className="mudo">ESSE MÊS NO ANO PASSADO · {mp}</small>
        {base.venda ? <div style={{ ...NUM, fontSize: "var(--fs-cartao)", fontWeight: 700 }}>{moeda(base.venda.valor)}</div> : null}
        {base.venda ? <small className="mudo">{base.venda.fonte}</small> : <SemBase o={`o relatório de vendas de ${mp}`} />}
        <div className="mt"><b>Mais vendidos por categoria</b></div>
        {base.categorias.length ? (
          <>
            <ol className="lista-curta">{base.categorias.slice(0, 5).map((c) => <li key={c.categoria} style={NUM}>{c.categoria} — {c.pecas.toLocaleString("pt-BR")} peças · {moeda(c.valor)}</li>)}</ol>
            <small className="mudo"><i>Análise de números de peças por categoria</i></small>
          </>
        ) : <SemBase o={`o relatório de vendas por produto de ${mp}, com a categoria`} />}
        <div className="mt"><b>Ações daquele mês</b></div>
        {base.acoes.length ? base.acoes.map((a) => (
          <div key={a.titulo} style={{ borderTop: "1px solid var(--line)", padding: "6px 0" }}>
            <div>{a.titulo} <small className="mudo">· {a.vendido != null ? `vendeu ${moeda(a.vendido)} no período` : a.origem === "anotada" ? "anotada no Planeje" : "sem venda registrada no período"}</small></div>
            <div className="chips" style={{ marginTop: 4 }}>
              {(["repetir", "trocar"] as const).map((r) => (
                <button key={r} type="button" className={`chip ${a.resultado === r ? "escolhido" : ""}`} aria-pressed={a.resultado === r}
                  disabled={!podeMarcar || marcando === a.titulo} onClick={() => marcar(a.titulo, r)}>{r === "repetir" ? "REPETIR" : "TROCAR"}</button>
              ))}
              {a.resultado === "melhorar" && <span className="selo andamento">repetir melhorando</span>}
            </div>
          </div>
        )) : <SemBase o={`as ações e campanhas de ${mp} (ou anote no Planejar o próximo mês)`} />}
      </div>

      {/* b) Meta do mês: proposta = ano passado + 20%, com a conta; a meta que vale é a do plano (a mesma das outras telas) */}
      <div className="card card-borda" style={{ ["--c" as string]: "var(--red)" }}>
        <small className="mudo">META DO MÊS</small>
        <div style={{ ...NUM, fontSize: "var(--fs-cartao)", fontWeight: 700 }}>{base.meta ? moeda(base.meta) : "—"}</div>
        {base.proposta != null && base.venda
          ? <p style={{ ...NUM, margin: "4px 0 0" }}>Proposta pelo método: ano passado {moeda(base.venda.valor)} → meta {moeda(base.proposta)} <small className="mudo">(+{base.crescimento}%)</small></p>
          : <SemBase o={`as vendas de ${mp}`} />}
        {metaEditada && <p className="ajuda" style={{ margin: "4px 0 0" }}>A meta foi editada; a conta original continua acima.</p>}
        {!base.meta && <p className="ajuda" style={{ margin: "4px 0 0" }}>A meta ainda não foi definida no plano do mês.</p>}
        {vendido != null && <small className="mudo" style={NUM}>Vendido: {moeda(vendido)}{base.meta ? ` · ${Math.round((vendido / base.meta) * 100)}% da meta` : ""}</small>}
        {!escondida("/planeje/mes") && <div className="mt"><Link className="btn s peq" href={`/planeje/mes?m=${mes}`}>{base.meta ? "Editar a meta" : "Definir a meta"}</Link></div>}
      </div>

    </div>
      {/* c) Estoque de hoje: parados por categoria (mesma foto do Diagnóstico) e o que chegou (isca que empurra o antigo) */}
      <div className="card card-borda" style={{ ["--c" as string]: "var(--green)" }}>
        <small className="mudo">ESTOQUE DE HOJE{base.estoque?.foto ? ` · foto de ${base.estoque.foto.data.split("-").reverse().join("/")}` : ""}</small>
        {base.estoque?.foto ? <p style={{ ...NUM, margin: "4px 0 0" }}>{doisPrecos(base.estoque.foto.valor_custo != null ? Number(base.estoque.foto.valor_custo) : null, base.estoque.foto.valor_venda != null ? Number(base.estoque.foto.valor_venda) : null, moeda)}</p>
          : <SemBase o="o relatório de estoque" />}
        <div className="mt"><b>Parados por categoria</b></div>
        {p && p.produtosLidos > 0 ? (p.porCategoria.length ? (
          <>
            <div className="tabela-wrap"><table className="tabela">
              <thead><tr><th>Categoria</th><th>Peças</th><th>R$</th><th>Tempo parado</th><th>Movimento</th></tr></thead>
              <tbody>{p.porCategoria.slice(0, 8).map((g) => {
                const m = movimento(g.diasParado);
                return (
                  <tr key={g.categoria} style={NUM}><td>{g.categoria}</td><td>{g.pecas.toLocaleString("pt-BR")}</td><td>{moeda(g.custo ?? g.venda ?? 0)}</td>
                    <td>{g.diasParado != null ? `${g.diasParado} dias` : "sem data de entrada"}</td>
                    <td>{(["exposicao", "desejo", "oferta"] as const).map((x, i) => <span key={x}>{i ? " → " : ""}{x === m ? <b>{MOV[x]}</b> : MOV[x]}</span>)}</td></tr>
                );
              })}</tbody>
            </table></div>
            <RegraDaLeitura parcial={p.parcial} cobertura={p.cobertura} diasVendas={p.diasVendas} periodo={(p as { periodo?: string }).periodo} indicio={p.parcialDias} />
          </>
        ) : <p className="mudo" style={{ margin: "4px 0 0" }}>Nenhum produto parado no que foi lido.</p>)
          : base.estoque?.motivoParado ? <p className="mudo" style={{ margin: "4px 0 0" }}>{base.estoque.motivoParado}</p> : <SemBase o="o relatório de estoque por produto e as vendas por produto do caixa" />}
        <div className="mt"><b>O que chegou</b> <small className="mudo">(novidade é isca: traz a cliente e empurra o antigo)</small></div>
        {base.novidades.length ? (
          <ul className="lista-curta">{base.novidades.slice(0, 6).map((n, i) => <li key={i} style={NUM}>{n.categoria} — {n.pecas.toLocaleString("pt-BR")} peças{n.valor ? ` · ${moeda(n.valor)}` : ""} <small className="mudo">· {n.fonte}</small></li>)}</ul>
        ) : <SemBase o="o que chegou (Minhas compras ou o relatório de estoque com a data da última entrada)" />}
      </div>
    </div>
  );
}
