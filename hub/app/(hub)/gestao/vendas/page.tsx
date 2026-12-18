"use client";

import { confirmar } from "@/components/Confirmar";
import { useState } from "react";
import Link from "next/link";
import { Titulo } from "@/components/Titulo";
import { CaixaAbas } from "@/components/CaixaAbas";
import { CampoReais } from "@/components/CampoReais";
import { Excluir } from "@/components/Excluir";
import { Copiar } from "@/components/Copiar";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { dia, hoje, moeda } from "@/lib/formato";
import { linkWhats, semAcento } from "@/lib/clientes";
import { mascaraDia } from "@/components/EscolherCliente";
import {
  FORMAS, listasDaLoja, buscarCrediario, buscarEstoque, buscarClientesSimples, emAberto, buscarVendas, gerarParcelas, nomeForma, mensagemVenda, novaCliente, removerVenda, salvarConta, salvarVenda, somarMeses,
  type ClienteSimples, type ItemVenda, type Venda, descreverItens,
} from "@/lib/loja-na-mao";
import { fimDoMes, type Forma } from "@/lib/caixa";

/** A venda: os itens já colocados e o item que está sendo montado agora (tipo, linha, peça, valor, peças). */
type Form = {
  id?: string; dia: string; categoria: string; produto: string; valor: number; pecas: number; forma: Forma; maleta: boolean;
  cliente: ClienteSimples | null; parcelas: number; primeira: string; linha: string; estoque_id: string | null;
  itens: ItemVenda[];
};
const ITEM_VAZIO = { categoria: "", produto: "", valor: 0, pecas: 1, linha: "", estoque_id: null };
const novo = (d = hoje()): Form => ({ dia: d, ...ITEM_VAZIO, forma: "pix", maleta: false, cliente: null, parcelas: 1, primeira: somarMeses(hoje(), 1), itens: [] });
/** O item em montagem, se já tem o tipo ou o valor. */
const itemAtual = (f: Form): ItemVenda | null =>
  f.categoria || f.valor > 0 ? { categoria: f.categoria, linha: f.linha || null, produto: f.produto.trim() || null, valor: f.valor, pecas: f.pecas || 1, estoque_id: f.estoque_id } : null;
const passarDia = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export default function VendasDoDia() {
  const { portal } = usePortal();
  const { tipos: CATEGORIAS, linhas: LINHAS, rotuloLinha } = listasDaLoja(portal.venda_listas);
  const [diaVer, setDiaVer] = useState(hoje());
  const [f, setF] = useState<Form>(() => novo());
  const [antes, setAntes] = useState<Venda | null>(null);
  const [busca, setBusca] = useState("");
  const [whats, setWhats] = useState("");
  const [aniv, setAniv] = useState("");
  const [cadastrando, setCadastrando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  /** Crediário: o registro da compra pronto para copiar e mandar no WhatsApp da cliente (logo depois de registrar, ou tocando em Registro na lista). */
  const [resumo, setResumo] = useState<{ texto: string; nome: string; whatsapp: string | null } | null>(null);
  const { dados, recarregar } = useDados(async () => {
    const [vendas, clientes, mes, estoque, contas] = await Promise.all([
      buscarVendas(portal.id, diaVer, diaVer), buscarClientesSimples(portal.id), buscarVendas(portal.id, `${diaVer.slice(0, 7)}-01`, fimDoMes(diaVer.slice(0, 7))), buscarEstoque(portal.id),
      buscarCrediario(portal.id),
    ]);
    return { vendas, clientes, mes, estoque, contas };
  }, [portal.id, diaVer]);
  if (!dados) return <Carregando />;
  const { vendas, clientes, mes, estoque, contas } = dados;
  const quem = (portal.responsavel ?? "").trim().split(" ")[0] || portal.loja;
  /** Monta o resumo de uma venda; no crediário, com as parcelas e o saldo de todas as contas da cliente. */
  const montarResumo = (v: { dia: string; itens: ItemVenda[]; valor: number; venda_id?: string },
    c: ClienteSimples | null, parcelasNovas: ReturnType<typeof gerarParcelas> | null, saldoExtra = 0) => {
    const daCliente = c ? contas.filter((x) => x.cliente_id === c.id) : [];
    const parcelas = parcelasNovas ?? (v.venda_id ? contas.find((x) => x.venda_id === v.venda_id)?.parcelas ?? null : null);
    const saldo = c ? daCliente.reduce((s, x) => s + emAberto(x.parcelas), 0) + saldoExtra : null;
    setResumo({ texto: mensagemVenda({ nome: c?.nome ?? "", quem, loja: portal.loja, itens: v.itens, valor: v.valor, dia: v.dia, parcelas, saldo }), nome: c?.nome ?? "", whatsapp: c?.whatsapp ?? null });
  };
  // Grupos do estoque do tipo escolhido (e da linha, se escolheu): tocar preenche o valor e baixa do estoque.
  const doTipo = estoque.filter((i) => i.categoria === f.categoria && (!f.linha || i.linha === f.linha));
  const mudar = (x: Partial<Form>) => setF((a) => ({ ...a, ...x }));
  const porId = new Map(clientes.map((c) => [c.id, c]));
  const achadas = busca.trim().length >= 2 ? clientes.filter((c) => semAcento(c.nome).includes(semAcento(busca)) || (c.whatsapp ?? "").replace(/\D/g, "").includes(busca.replace(/\D/g, "") || "§")).slice(0, 6) : [];
  const total = vendas.reduce((s, v) => s + v.valor, 0);
  const pecas = vendas.reduce((s, v) => s + v.pecas, 0);
  const totalMes = mes.reduce((s, v) => s + v.valor, 0);
  // Todos os itens desta venda (os já colocados e o que está sendo montado) e o total.
  const atual = itemAtual(f);
  const todos = [...f.itens, ...(atual ? [atual] : [])];
  const totalVenda = todos.reduce((s, i) => s + (i.valor || 0), 0);
  const adicionarItem = () => {
    setErro("");
    if (!atual?.categoria) { setErro("Escolha o tipo da peça antes de adicionar outro item."); return; }
    if (!(atual.valor > 0)) { setErro("Escreva o valor deste item antes de adicionar outro."); return; }
    mudar({ itens: [...f.itens, atual], ...ITEM_VAZIO });
  };
  const formas = FORMAS.map((x) => ({ ...x, v: vendas.filter((v) => v.forma === x.chave).reduce((s, v) => s + v.valor, 0) })).filter((x) => x.v);

  async function salvar() {
    setErro(""); setAviso("");
    if (f.forma === "crediario" && !f.cliente) { setErro("No crediário, escolha ou cadastre a cliente."); return; }
    setSalvando(true);
    try {
      const { id, valor } = await salvarVenda(portal.id, { id: f.id, dia: f.dia, forma: f.forma, maleta: f.maleta, cliente_id: f.cliente?.id ?? null, itens: todos }, antes);
      // Venda nova no crediário: abre a conta da cliente com as parcelas.
      const parcelas = !f.id && f.forma === "crediario" && f.cliente ? gerarParcelas(valor, f.parcelas, f.primeira) : null;
      if (parcelas && f.cliente) {
        await salvarConta(portal.id, { cliente_id: f.cliente.id, nome: f.cliente.nome, whatsapp: f.cliente.whatsapp, venda_id: id, descricao: descreverItens(todos).slice(0, 200), parcelas });
      }
      // Venda nova no crediário: o registro da compra aparece na hora para copiar e mandar à cliente.
      if (!f.id && f.cliente && parcelas) montarResumo({ dia: f.dia, itens: todos, valor }, f.cliente, parcelas, valor);
      else setResumo(null);
      setAviso(f.id ? "Venda corrigida ✓" : `Venda de ${moeda(valor)} registrada ✓${f.forma === "crediario" ? " · conta aberta no Crediário" : ""}`);
      setF(novo(f.dia)); setAntes(null); setBusca(""); setDiaVer(f.dia); recarregar();
    } catch (x) { setErro((x as Error).message); }
    setSalvando(false);
  }

  async function cadastrar() {
    setErro("");
    try {
      const c = await novaCliente(portal.id, busca, whats, aniv);
      mudar({ cliente: c }); setCadastrando(false); setBusca(""); setWhats(""); setAniv(""); recarregar();
    } catch (x) { setErro((x as Error).message); }
  }

  return (
    <>
      <Titulo titulo="Vendas do dia" sub="Cada venda numa linha: o que saiu, o valor e como pagou. O fechamento do dia e a ficha da cliente se atualizam sozinhos." />
      <CaixaAbas atual="fechar" />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        <div className="card" style={{ flex: "1 1 340px", maxWidth: 560 }}>
          <h2 style={{ marginTop: 0 }}>{f.id ? "Corrigir venda" : "Nova venda"}</h2>
          {f.itens.length > 0 && (
            <div className="card mb" style={{ background: "var(--soft)", padding: "8px 12px" }}>
              {f.itens.map((i, n) => (
                <div key={n} className="linha entre" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)", gap: 8 }}>
                  <span>{n + 1}. {descreverItens([i])} · <b>{moeda(i.valor)}</b></span>
                  <span className="linha" style={{ gap: 10 }}>
                    <button type="button" className="link-loja" onClick={() => mudar({ itens: f.itens.filter((_, k) => k !== n), categoria: i.categoria, linha: i.linha ?? "", produto: i.produto ?? "", valor: i.valor, pecas: i.pecas, estoque_id: i.estoque_id })}>editar</button>
                    <button type="button" className="link-loja" onClick={async () => { if ((await confirmar("Tirar este item da venda?"))) mudar({ itens: f.itens.filter((_, k) => k !== n) }); }}>tirar</button>
                  </span>
                </div>
              ))}
              <small className="mudo">Abaixo, o item {f.itens.length + 1}. Se já colocou tudo, é só registrar a venda.</small>
            </div>
          )}
          <label className="rotulo">{f.itens.length ? `Item ${f.itens.length + 1} · o que vendeu` : "O que vendeu"}</label>
          <div className="chips">
            {CATEGORIAS.map((c) => <button key={c} type="button" className={`chip ${f.categoria === c ? "escolhido" : ""}`} onClick={() => mudar({ categoria: c, estoque_id: null })}>{c}</button>)}
          </div>
          <label className="rotulo">{rotuloLinha}</label>
          <div className="chips">
            {LINHAS.map((l) => <button key={l} type="button" className={`chip ${f.linha === l ? "escolhido" : ""}`} onClick={() => mudar({ linha: f.linha === l ? "" : l, estoque_id: null })}>{l}</button>)}
          </div>
          {doTipo.length > 0 && (
            <>
              <label className="rotulo">Do estoque (toque no preço)</label>
              <div className="chips">
                {doTipo.map((i) => (
                  <button key={i.id} type="button" className={`chip ${f.estoque_id === i.id ? "escolhido" : ""}`}
                    onClick={() => mudar(f.estoque_id === i.id ? { estoque_id: null } : { estoque_id: i.id, linha: i.linha ?? f.linha, valor: i.preco * (f.pecas || 1) })}>
                    {moeda(i.preco)}{i.linha && !f.linha ? ` · ${i.linha}` : ""} <span className="mudo">({i.atual})</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <input type="text" className="mt" placeholder="Qual peça (opcional). Ex.: anel solitário prata" value={f.produto} onChange={(e) => mudar({ produto: e.target.value })} />
          <div className="grade" style={{ gridTemplateColumns: "1fr 110px", gap: 10 }}>
            <CampoReais key={`${f.itens.length}-${f.estoque_id ?? "livre"}`} rotulo={f.itens.length ? "Valor deste item" : "Valor"} valor={f.valor} mudar={(v) => mudar({ valor: v })} vazio />
            <div><label className="rotulo">Peças</label><input type="number" inputMode="numeric" min={1} value={f.pecas} onChange={(e) => mudar({ pecas: Number(e.target.value) || 1 })} /></div>
          </div>
          <button type="button" className="btn s peq mt" onClick={adicionarItem}>+ Adicionar outro item</button>
          {todos.length > 1 && <p style={{ margin: "10px 0 0" }}>Total da venda: <b>{moeda(totalVenda)}</b> · {todos.length} itens</p>}
          <label className="rotulo">Como pagou</label>
          <div className="chips">
            {FORMAS.map((x) => <button key={x.chave} type="button" className={`chip ${f.forma === x.chave ? "escolhido" : ""}`} onClick={() => mudar({ forma: x.chave })}>{x.nome}</button>)}
          </div>
          {f.forma === "crediario" && !f.id && (
            <div className="grade mt" style={{ gridTemplateColumns: "110px 1fr", gap: 10 }}>
              <div><label className="rotulo">Parcelas</label><input type="number" inputMode="numeric" min={1} max={24} value={f.parcelas} onChange={(e) => mudar({ parcelas: Number(e.target.value) || 1 })} /></div>
              <div><label className="rotulo">1º vencimento</label><input type="date" value={f.primeira} onChange={(e) => mudar({ primeira: e.target.value })} /></div>
            </div>
          )}
          {f.forma === "crediario" && f.id && <p className="ajuda">As parcelas desta venda você ajusta no <Link href="/gestao/crediario">Crediário</Link>.</p>}

          <label className="rotulo">Cliente {f.forma === "crediario" ? "" : "(opcional, mas é assim que a sua base cresce)"}</label>
          {f.cliente ? (
            <div className="linha entre card-borda" style={{ padding: "8px 12px" }}>
              <span><b>{f.cliente.nome}</b> <span className="mudo">{f.cliente.whatsapp ?? ""}</span></span>
              <button type="button" className="link-loja" onClick={() => mudar({ cliente: null })}>trocar</button>
            </div>
          ) : (
            <>
              <input type="text" placeholder="Nome ou WhatsApp da cliente" value={busca} onChange={(e) => { setBusca(e.target.value); setCadastrando(false); }} />
              {achadas.length > 0 && (
                <div className="chips mt">{achadas.map((c) => <button key={c.id} type="button" className="chip" onClick={() => { mudar({ cliente: c }); setBusca(""); }}>{c.nome}</button>)}</div>
              )}
              {busca.trim().length >= 2 && !cadastrando && <button type="button" className="btn s peq mt" onClick={() => setCadastrando(true)}>+ Cadastrar &quot;{busca.trim()}&quot;</button>}
              {cadastrando && (
                <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
                  <input type="text" inputMode="tel" placeholder="WhatsApp (com DDD)" value={whats} onChange={(e) => setWhats(e.target.value)} style={{ flex: "1 1 160px" }} />
                  <input type="text" inputMode="numeric" autoComplete="off" placeholder="Aniversário (dd/mm, opcional)" value={aniv} onChange={(e) => setAniv(mascaraDia(e.target.value))} maxLength={5} style={{ flex: "1 1 140px" }} />
                  <button type="button" className="btn p peq" onClick={cadastrar}>Cadastrar</button>
                </div>
              )}
            </>
          )}
          <label className="marcar mt"><input type="checkbox" checked={f.maleta} onChange={(e) => mudar({ maleta: e.target.checked })} /><span>Foi venda da maleta</span></label>
          <div className="grade" style={{ gridTemplateColumns: "1fr", gap: 6 }}>
            <label className="rotulo" style={{ marginTop: 4 }}>Dia</label>
            <input type="date" value={f.dia} max={hoje()} onChange={(e) => mudar({ dia: e.target.value })} />
          </div>
          {erro && <div className="aviso mt">{erro}</div>}
          {aviso && <div className="aviso ok mt">{aviso}</div>}
          {resumo && <ResumoCompra r={resumo} fechar={() => setResumo(null)} />}
          <div className="linha mt" style={{ gap: 8 }}>
            <button type="button" className="btn p" disabled={salvando} onClick={salvar} style={{ flex: 1 }}>{salvando ? "Salvando..." : f.id ? "Salvar correção" : "Registrar venda"}</button>
            {f.id && <button type="button" className="btn s" onClick={() => { setF(novo(f.dia)); setAntes(null); }}>Cancelar</button>}
          </div>
        </div>

        <div style={{ flex: "1 1 340px" }}>
          <div className="card mb">
            <div className="linha entre">
              <button type="button" className="btn s peq" onClick={() => setDiaVer(passarDia(diaVer, -1))}>‹</button>
              <b>{diaVer === hoje() ? "Hoje" : dia(diaVer)}</b>
              <button type="button" className="btn s peq" disabled={diaVer >= hoje()} onClick={() => setDiaVer(passarDia(diaVer, 1))}>›</button>
            </div>
            <div className="grade g3 mt" style={{ gap: 10, textAlign: "center" }}>
              <div><div style={{ fontSize: "var(--fs-numero-p)", fontWeight: 700 }}>{moeda(total)}</div><div className="mudo">vendido</div></div>
              <div><div style={{ fontSize: "var(--fs-numero-p)", fontWeight: 700 }}>{vendas.length}</div><div className="mudo">{vendas.length === 1 ? "venda" : "vendas"} · {pecas} {pecas === 1 ? "peça" : "peças"}</div></div>
              <div><div style={{ fontSize: "var(--fs-numero-p)", fontWeight: 700 }}>{vendas.length ? moeda(total / vendas.length) : "—"}</div><div className="mudo">por venda</div></div>
            </div>
            {formas.length > 0 && <p className="ajuda">{formas.map((x) => `${x.nome} ${moeda(x.v)}`).join(" · ")}</p>}
            <p className="ajuda" style={{ marginBottom: 0 }}>No mês: <b>{moeda(totalMes)}</b> em {mes.length} {mes.length === 1 ? "venda" : "vendas"}.</p>
          </div>
          <div className="card">
            {vendas.length === 0 && <p className="mudo" style={{ margin: 0 }}>Nenhuma venda registrada neste dia.</p>}
            {vendas.map((v) => {
              const c = v.cliente_id ? porId.get(v.cliente_id) : null;
              return (
                <div key={v.id} className="linha entre" style={{ padding: "10px 0", borderBottom: "1px solid var(--line)", gap: 10 }}>
                  <div>
                    <b>{moeda(v.valor)}</b> · {descreverItens(v.itens)}
                    <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{nomeForma(v.forma)}{v.maleta ? " · maleta" : ""}{c ? ` · ${c.nome}` : ""}</div>
                  </div>
                  <div className="linha" style={{ gap: 10 }}>
                    {c && v.forma === "crediario" && <button type="button" className="link-loja" onClick={() => { montarResumo({ dia: v.dia, itens: v.itens, valor: v.valor, venda_id: v.id }, c, null); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Registro</button>}
                    <button type="button" className="link-loja" onClick={() => { setAntes(v); setF({ id: v.id, dia: v.dia, ...ITEM_VAZIO, forma: v.forma, maleta: v.maleta, cliente: c ?? null, parcelas: 1, primeira: somarMeses(hoje(), 1), itens: v.itens }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
                    <Excluir pergunta={`Excluir a venda de ${moeda(v.valor)}?${v.forma === "crediario" ? " A conta dela no Crediário sai junto." : ""}`} fazer={() => removerVenda(portal.id, v)} aoFim={recarregar} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

/** O resumo da compra na tela: o texto inteiro, Copiar e, se tiver o WhatsApp da cliente, abrir a conversa com ele pronto. */
function ResumoCompra({ r, fechar }: { r: { texto: string; nome: string; whatsapp: string | null }; fechar: () => void }) {
  const link = linkWhats(r.whatsapp, r.texto);
  return (
    <div className="card card-borda mt" style={{ ["--c" as string]: "var(--green)" }}>
      <div className="linha entre"><b>Registro do crediário{r.nome ? ` · ${r.nome}` : ""}</b><button type="button" className="link-loja" onClick={fechar}>fechar</button></div>
      <div className="card mt" style={{ whiteSpace: "pre-wrap", background: "var(--soft)", fontSize: "var(--fs-texto-p)" }}>{r.texto}</div>
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        <Copiar texto={r.texto} rotulo="Copiar o registro" />
        {link
          ? <a className="btn p peq" href={link} target="_blank" rel="noopener">Abrir no WhatsApp da cliente</a>
          : <span className="ajuda" style={{ margin: 0 }}>Sem WhatsApp no cadastro: copie e cole na conversa dela.</span>}
      </div>
    </div>
  );
}
