"use client";

// Modelos de carrossel: o lote do mês por nicho, que aparece no Montador de carrossel das lojas. Só a Camilla libera.
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import type { ModeloMes } from "@/lib/montador";
import { excluirModelo, liberarLote, liberarModelo, listarModelos, salvarModelo, slidesParaTexto, textoParaSlides } from "@/lib/modelos-carrossel";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m: string) => `${MESES[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`;
const proximoMes = () => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 7); };

function Form({ m, nichos, aoSalvar, aoCancelar }: { m?: ModeloMes; nichos: string[]; aoSalvar: (f: FormData) => Promise<void>; aoCancelar: () => void }) {
  const [erro, setErro] = useState("");
  return (
    <form className="card mb" onSubmit={async (e) => { e.preventDefault(); setErro(""); try { await aoSalvar(new FormData(e.currentTarget)); } catch (x) { setErro((x as Error).message); } }}>
      <div className="grade g4" style={{ gap: 12 }}>
        <div><label className="rotulo">Mês</label><input type="month" name="mes" required defaultValue={m?.mes ?? proximoMes()} /></div>
        <div><label className="rotulo">Nicho</label><input type="text" name="segmento" required list="nichos" defaultValue={m?.segmento ?? ""} placeholder="Multimarca feminina" /></div>
        <div><label className="rotulo">Ordem</label><input type="number" name="ordem" min={1} defaultValue={m?.ordem ?? 1} /></div>
        <div><label className="rotulo">Referência (link do post)</label><input type="url" name="referencia_url" defaultValue={m?.referencia_url ?? ""} /></div>
      </div>
      <datalist id="nichos">{nichos.map((n) => <option key={n} value={n} />)}</datalist>
      <label className="rotulo">Nome do modelo</label><input type="text" name="nome" required defaultValue={m?.nome ?? ""} />
      <label className="rotulo">Para que serve</label><textarea name="descricao" rows={2} defaultValue={m?.descricao ?? ""} />
      <label className="rotulo">Slides (um por linha: formato | chamada pequena | título | linha de cima | dica da foto)</label>
      <textarea name="slides" rows={6} required defaultValue={m ? slidesParaTexto(m.slides ?? []) : "capa | CHEGOU | O título da capa | ARRASTA PRO LADO | Capa: a melhor foto"} style={{ fontFamily: "monospace", fontSize: 13 }} />
      {erro && <div className="aviso mb">{erro}</div>}
      <div className="linha mt" style={{ gap: 8 }}><button type="submit" className="btn p peq">Salvar</button><button type="button" className="btn s peq" onClick={aoCancelar}>Cancelar</button></div>
    </form>
  );
}

export default function ModelosCarrossel() {
  const { aprova } = useEquipe();
  const { dados, recarregar } = useDados(() => listarModelos(), []);
  const [mes, setMes] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | "novo" | null>(null);
  const [msg, setMsg] = useState("");
  if (!dados) return <Carregando />;
  const meses = [...new Set(dados.map((m) => m.mes))];
  const atual = mes ?? meses[0] ?? null;
  const doMes = dados.filter((m) => m.mes === atual);
  const nichos = [...new Set(dados.map((m) => m.segmento))].sort();
  const lotes = [...new Set(doMes.map((m) => m.segmento))].sort();
  const tentar = async (f: () => Promise<unknown>, ok = "") => { setMsg(""); try { await f(); setMsg(ok); recarregar(); } catch (x) { setMsg((x as Error).message); } };
  const salvar = (id: string | null) => async (f: FormData) => {
    const t = (k: string) => String(f.get(k) ?? "").trim();
    await salvarModelo(id, { mes: t("mes"), segmento: t("segmento"), ordem: Number(t("ordem") || 1), nome: t("nome"), descricao: t("descricao") || null, referencia_url: t("referencia_url") || null, slides: textoParaSlides(t("slides")) });
    setEditando(null); setMes(t("mes")); recarregar();
  };

  return (
    <>
      <Titulo titulo="Modelos de carrossel" sub="O lote de modelos do mês, por nicho. Liberado, aparece em “Modelos do mês” no Montador de carrossel das lojas daquele nicho. Rascunho só a equipe vê." />
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn p peq" onClick={() => setEditando("novo")}>+ Novo modelo</button>
        {msg && <small className="mudo">{msg}</small>}
      </div>
      {editando === "novo" && <Form nichos={nichos} aoSalvar={salvar(null)} aoCancelar={() => setEditando(null)} />}
      {meses.length > 1 && <div className="chips mb">{meses.map((m) => <button key={m} type="button" className={`chip${m === atual ? " escolhido" : ""}`} onClick={() => setMes(m)}>{nomeMes(m)}</button>)}</div>}
      {!atual && <div className="card mudo">Nenhum modelo ainda. Comece pelo &quot;Novo modelo&quot;.</div>}
      {lotes.map((seg) => {
        const lista = doMes.filter((m) => m.segmento === seg);
        const todos = lista.every((m) => m.liberado);
        return (
          <div key={seg} className="card mb">
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0 }}>{seg} <small className="mudo">· {lista.length} modelos</small></h2>
              <span className="linha" style={{ gap: 8 }}>
                <span className={`selo ${todos ? "feito" : "espera"}`}>{todos ? "Liberado para as lojas" : lista.some((m) => m.liberado) ? "Parte liberada" : "Rascunho"}</span>
                {aprova && <button type="button" className="btn s peq" onClick={() => tentar(() => liberarLote(atual!, seg, !todos), todos ? `${seg}: voltou para rascunho.` : `${seg}: liberado para as lojas.`)}>{todos ? "Voltar para rascunho" : "Liberar todos"}</button>}
              </span>
            </div>
            <div className="grade g3 mt">
              {lista.map((m) => editando === m.id ? (
                <div key={m.id} style={{ gridColumn: "1 / -1" }}><Form m={m} nichos={nichos} aoSalvar={salvar(m.id)} aoCancelar={() => setEditando(null)} /></div>
              ) : (
                <div key={m.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <small className="mudo" style={{ fontWeight: 700, letterSpacing: ".06em" }}>MODELO {m.ordem}{m.liberado ? "" : " · RASCUNHO"}</small>
                  <b>{m.nome}</b>
                  {m.descricao && <p style={{ margin: 0, fontSize: 14 }}>{m.descricao}</p>}
                  <ol style={{ margin: "2px 0 6px", paddingLeft: 18, fontSize: 13.5 }}>{(m.slides ?? []).map((s, i) => <li key={i}>{s.tit || s.kic}{s.dica ? <span className="mudo"> · {s.dica}</span> : null}</li>)}</ol>
                  {m.referencia_url && <small><a href={m.referencia_url} target="_blank" rel="noopener noreferrer">Ver a referência</a></small>}
                  <div className="linha" style={{ gap: 10, marginTop: "auto", flexWrap: "wrap" }}>
                    <button type="button" className="link-loja" onClick={() => setEditando(m.id)}>Editar</button>
                    {aprova && <button type="button" className="link-loja" onClick={() => tentar(() => liberarModelo(m.id, !m.liberado))}>{m.liberado ? "Voltar para rascunho" : "Liberar"}</button>}
                    <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={() => { if (confirm(`Excluir o modelo "${m.nome}"? As lojas deixam de ver.`)) tentar(() => excluirModelo(m.id), "Modelo excluído."); }}>Excluir</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <p className="ajuda">Para ver o modelo desenhado, abra o Montador de carrossel de uma loja do mesmo nicho (Minhas lojas › abrir o portal › Conteúdo › Montador de carrossel).</p>
    </>
  );
}
