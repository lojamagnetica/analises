"use client";

// Estoque pela fonte única (regra de 26/12/2026): o relatório inteiro lido por código, com a prova de completude, e o
// Diagnóstico do estoque feito só do resumo calculado. Nada aqui recalcula o arquivo. Só a equipe vê, até a ativação.
import Link from "next/link";
import type { ReactNode } from "react";
import { moeda } from "@/lib/formato";
import { baseDoParado, fotoUnica, notaDosPrecos, type AnaliseUnica, type EstoqueUnico, type ExtracaoUnica, type GrupoUnico } from "@/lib/estoque-unico-calculo";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;
const cent = (v: number | null | undefined) => (v == null ? "não veio no relatório" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const n = (v: number | null | undefined) => Number(v ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const dma = (d: string) => d.split("-").reverse().join("/");
const UNIDADES: Record<string, string> = { MT: "metros", M: "metros", MTS: "metros", KG: "quilos", KGS: "quilos", PC: "peças", "PÇ": "peças", UN: "unidades", "": "sem unidade no relatório" };
const VEREDITO = { saudavel: ["feito", "saudável"], atencao: ["andamento", "pede atenção"], critico: ["erro", "crítico"], sem_base: ["espera", "sem base para afirmar"] } as const;
const MOVIMENTO = { exposicao: "Exposição", desejo: "Desejo", oferta: "Oferta" } as const;

export function EstoqueConferido({ u, manual }: { u: EstoqueUnico; manual?: { valor: number | string; semana: string } | null }) {
  const f = fotoUnica(u), nota = notaDosPrecos(u.vigentes);
  return (
    <section className="card mb frente-pagina" data-estoque-conferido>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="frente-titulo">Estoque hoje</span>
        <span className={`selo ${f ? "feito" : "espera"}`}>{f ? "relatório lido inteiro" : "sem base"}</span>
      </div>
      <p className="ajuda" style={{ margin: "4px 0 0" }}>Só a equipe vê esta leitura. A loja continua com a tela de antes até a ativação.</p>
      {!f ? (
        <>
          <p className="frente-frase">Sem base: nenhum relatório de estoque desta loja foi lido inteiro. Nenhum número de estoque vale até o relatório entrar. <Link className="link-loja" href="/estoque-compras/relatorios#relatorios">Enviar o relatório</Link></p>
          {manual && <p className="ajuda">Declarado pela loja (digitado, semana de {dma(manual.semana)}): {cent(Number(manual.valor))}.</p>}
        </>
      ) : u.vigentes.length > 1 ? (
        <>
          <Precos custo={f.valor_custo} venda={f.valor_venda} />
          <p className="frente-frase" style={NUM}>{f.pecas != null ? `${n(f.pecas)} peças, somando ` : "Somando "}{u.vigentes.length} estoques.{nota ? ` ${nota}` : ""}</p>
        </>
      ) : null}
      {u.outras.map((o) => (
        <p key={o.nome + o.data} className="aviso" data-leitura-parcial style={{ margin: "8px 0 0" }}>
          <b>{o.status === "lendo" ? "Em leitura" : o.status === "parcial" ? "Leitura parcial" : o.status === "segurada" ? "Guardado, não vale como estoque" : "Não deu para ler"}:</b> {o.nome} ({dma(o.data)}{o.loja ? `, ${o.loja}` : ""}).{" "}
          {o.status === "lendo" ? `${n(o.unidades_lidas)} de ${n(o.unidades_total)} ${o.unidade_leitura} lidas. ` : ""}{o.motivo ? `${o.motivo[0].toUpperCase()}${o.motivo.slice(1)}. ` : ""}{o.status === "parcial" ? "Nenhum total sai daqui." : ""}
        </p>
      ))}
      {u.vigentes.map((x) => <UmEstoque key={x.id} x={x} so={u.vigentes.length === 1} />)}
    </section>
  );
}

function Precos({ custo, venda }: { custo: number | null; venda: number | null }) {
  return (
    <div className="frente-numero estoque-dois-precos" style={NUM}>
      <span><small className="frente-sub">Preço de custo</small> {custo != null ? cent(custo) : <small className="mudo">não veio no relatório</small>}</span>
      <span><small className="frente-sub">Preço de venda</small> {venda != null ? cent(venda) : <small className="mudo">não veio no relatório</small>}</span>
    </div>
  );
}

function UmEstoque({ x, so }: { x: ExtracaoUnica; so: boolean }) {
  const r = x.resumo, t = x.total_arquivo;
  const provas = t ? [t.produtos != null ? `${n(t.produtos)} produtos` : "", t.pecas != null ? `${n(t.pecas)} ${x.unidades ? "no total de quantidades" : "peças"}` : "", t.custo != null ? `${cent(t.custo)} a preço de custo` : "", t.venda != null ? `${cent(t.venda)} a preço de venda` : ""].filter(Boolean) : [];
  return (
    <div className={so ? "" : "mt"} style={so ? undefined : { borderTop: "1px solid var(--line)", paddingTop: 12 }}>
      {!so && <b>{x.loja || x.nome}</b>}
      <Precos custo={x.custo} venda={x.venda} />
      <p className="frente-frase" style={NUM}>
        {x.unidades ? `${n(x.produtos)} itens no relatório de ${dma(x.data)}` : `${n(x.pecas)} peças em ${n(r.produtos_com_saldo)} produtos com saldo, pelo relatório de ${dma(x.data)}`}{x.data_origem === "envio" ? " (data do envio: o arquivo não traz a data)" : ""}.
        {r.cobertura.meses != null ? ` Dá ${n(r.cobertura.meses)} meses de venda (média de ${moeda(r.cobertura.venda_media_mes ?? 0)} por mês no caixa).` : ` Meses de venda: sem conta, porque ${r.cobertura.motivo}.`}
      </p>
      {x.unidades && (
        <div className="tabela-wrap mt"><table className="tabela" data-unidades>
          <thead><tr><th>Unidade</th><th>Quantidade</th><th>Itens</th><th>Preço de custo</th></tr></thead>
          <tbody>{x.unidades.map((k) => <tr key={k.unidade} style={NUM}><td>{UNIDADES[k.unidade] ?? k.unidade}</td><td>{n(k.quantidade)}</td><td>{n(k.produtos)}</td><td>{cent(k.custo)}</td></tr>)}</tbody>
        </table><p className="ajuda">O relatório mistura unidades de medida, por isso não existe um total único de peças.</p></div>
      )}
      <details className="mt" data-prova><summary><b>Prova da leitura:</b> {n(x.unidades_lidas)} de {n(x.unidades_total)} {x.unidade_leitura}, {n(x.produtos)} itens</summary>
        <p className="ajuda" style={NUM}>
          Arquivo: {x.nome}. {provas.length ? `O total escrito no próprio arquivo é ${provas.join(" · ")}, e a soma dos itens lidos fecha com ele${x.soma_custo != null && x.custo != null && Math.abs(x.soma_custo - x.custo) >= 0.01 ? ` (diferença de ${cent(Math.abs(x.soma_custo - x.custo))}, do arredondamento por item)` : ""}.` : "A planilha não traz linha de total: a prova é que todas as linhas preenchidas foram lidas e entendidas."}
          {x.negativos ? ` ${n(x.negativos)} itens com saldo negativo: ${x.negativos_regra === "abatem" ? "o total do arquivo abate esse saldo" : "ficaram fora da soma"}.` : ""}
        </p>
      </details>
      <Diagnostico a={x.analise} status={x.analise_status} motivo={x.analise_motivo} />
      <div className="mt">
        <b>O que está parado</b>
        {r.parados ? <p className="frente-frase" style={NUM}>{n(r.parados.produtos)} produtos{r.parados.pecas != null && !x.unidades ? `, ${n(r.parados.pecas)} peças` : ""}: {cent(r.parados.valor)} em {r.valor_em}, {pct(r.parados.pct)} do estoque{x.negativos && x.negativos_regra === "abatem" ? `. Esta conta usa só os itens com saldo; o total do relatório abate ${n(x.negativos)} itens com saldo negativo no sistema` : ""}.</p> : null}
        <p className={r.vendas.tem && !r.vendas.janela_curta ? "ajuda" : "aviso"} style={{ margin: "4px 0 0" }}>{baseDoParado(r)}</p>
      </div>
      {r.idade && <Tabela titulo="Tempo desde a última entrada" cab={["Tempo", "Peças", `Valor (${r.valor_em})`, "% do estoque"]} linhas={r.idade.map((i) => [i.faixa, n(i.pecas), cent(i.valor), pct(i.pct)])} />}
      <Grupos titulo="Por categoria" g={r.por_categoria} tem={r.tem.categoria} falta="O relatório não traz a categoria dos produtos." vendas={r.vendas.tem} valorEm={r.valor_em} />
      <Grupos titulo="Por marca" g={r.por_marca} tem={r.tem.marca} falta="O relatório não traz a marca." vendas={r.vendas.tem} valorEm={r.valor_em} />
      {r.tem.fornecedor && <Grupos titulo="Por fornecedor" g={r.por_fornecedor} tem falta="" vendas={r.vendas.tem} valorEm={r.valor_em} />}
      {!!r.parados_lista?.length && <Tabela titulo="Parados que mais prendem dinheiro" cab={["Produto", "Peças", `Valor (${r.valor_em})`]} linhas={r.parados_lista.map((p) => [`${p.produto}${p.codigo ? ` · ${p.codigo}` : ""}`, n(p.pecas), cent(p.valor)])} />}
      {!!r.repor?.length && <Tabela titulo="Vendeu bem e tem pouco" cab={["Produto", "Vendidas", "No estoque"]} linhas={r.repor.map((p) => [`${p.produto}${p.codigo ? ` · ${p.codigo}` : ""}`, n(p.vendidas), n(p.pecas)])} />}
      {!r.parados && <Tabela titulo="Onde está o dinheiro" cab={["Produto", "Quantidade", `Valor (${r.valor_em})`]} linhas={r.maiores.map((p) => [`${p.produto}${p.codigo ? ` · ${p.codigo}` : ""}`, n(p.pecas), cent(p.valor)])} />}
    </div>
  );
}

function Tabela({ titulo, cab, linhas }: { titulo: string; cab: string[]; linhas: ReactNode[][] }) {
  return (
    <details className="mt"><summary><b>{titulo}</b> <small className="mudo">({linhas.length})</small></summary>
      <div className="tabela-wrap"><table className="tabela"><thead><tr>{cab.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l, i) => <tr key={i} style={NUM}>{l.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
    </details>
  );
}
function Grupos({ titulo, g, tem, falta, vendas, valorEm }: { titulo: string; g: GrupoUnico[]; tem: boolean; falta: string; vendas: boolean; valorEm: string }) {
  if (!tem) return <p className="ajuda mt" style={{ marginBottom: 0 }}>{falta}</p>;
  return <Tabela titulo={titulo} cab={["Nome", "Peças", `Valor (${valorEm})`, "% do estoque", ...(vendas ? ["Parado", "Vendidas"] : [])]}
    linhas={g.map((x) => [x.nome, n(x.pecas), cent(x.valor), pct(x.pct), ...(vendas ? [cent(x.parado_valor), n(x.vendidas)] : [])])} />;
}

function Diagnostico({ a, status, motivo }: { a: AnaliseUnica | null; status: string | null; motivo: string | null }) {
  if (!a) return <p className="ajuda mt" data-diagnostico-vazio>{status === "analisando" ? "O Diagnóstico do estoque está sendo escrito." : status === "falhou" ? `O Diagnóstico do estoque falhou e parou: ${motivo}.` : status === "teto" ? `O Diagnóstico do estoque não rodou: ${motivo}.` : "O Diagnóstico do estoque ainda não foi feito para esta leitura."}</p>;
  const [cor, nome] = VEREDITO[a.saude.veredito];
  const itens = (l: { nome: string; texto: string }[]) => l.length > 0 && <ul className="lista-curta">{l.map((i, k) => <li key={k}><b>{i.nome}</b>: {i.texto}</li>)}</ul>;
  return (
    <div className="mt" data-diagnostico-estoque style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}><b>Diagnóstico do estoque</b><span className={`selo ${cor}`}>{nome}</span></div>
      <p className="frente-frase">{a.saude.porque}</p>
      <div className="secao">O que está parado e onde</div><p>{a.parado.texto}</p>{itens(a.parado.onde)}
      {a.encalhadas.length > 0 && <><div className="secao">Linhas encalhadas</div>{itens(a.encalhadas)}</>}
      <div className="secao">Marca</div><p>{a.marca.texto}</p>{itens(a.marca.itens)}
      <div className="secao">O que não pode faltar</div><p>{a.repor.texto}</p>{itens(a.repor.itens)}
      {a.acoes.length > 0 && <><div className="secao">Ações de giro</div><ul className="lista-curta">{a.acoes.map((x, k) => <li key={k}><b>{MOVIMENTO[x.movimento]}</b>: {x.acao}{x.itens.length ? <small className="mudo"> ({x.itens.join(", ")})</small> : null}</li>)}</ul></>}
      {a.limites.length > 0 && <><div className="secao">O que este relatório não permite afirmar</div><ul className="lista-curta">{a.limites.map((l, k) => <li key={k}>{l}</li>)}</ul></>}
      {!!a.avisos?.length && <p className="aviso" data-avisos-da-conferencia><b>Conferir antes de usar:</b> {a.avisos.join("; ")}.</p>}
    </div>
  );
}
