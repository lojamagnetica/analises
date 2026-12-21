"use client";

// Formação Gerencial Presencial (Recife): área interna da empresa. Camilla e Claudia planejam a turma aqui:
// visão geral do evento, planejamento com dona e prazo, inscritas (vêm do Respondi) e a prova da edição anterior.
import Link from "next/link";
import { useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { Copiar } from "@/components/Copiar";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta, dia, diasAte, moeda } from "@/lib/formato";
import { linkWhats } from "@/lib/clientes";
import { STATUS_INSCRITO, buscarInscritos, buscarRecebimento, excluirInscrito, mudarInscrito, type Inscrito } from "@/lib/iscas";
import {
  AJUDA_FRENTE, DONOS, ESTADOS_EVENTO, EVENTO_PRESENCIAL, FRENTES, buscarEvento, buscarTarefas, excluirTarefa, incluirInscrita,
  marcarTarefa, mensagemInscrita, salvarEvento, salvarTarefa, type Evento, type Tarefa,
} from "@/lib/formacao";

const SELO_ESTADO: Record<string, string> = { "Planejamento": "espera", "Inscrições abertas": "andamento", "Encerrado": "alerta", "Realizado": "feito" };
const SELO_INSCRITA: Record<string, string> = { "Aguardando contato": "alerta", "Link enviado": "andamento", "Cadastro feito": "andamento", "Pago": "feito", "Vaga confirmada": "feito", "Cancelada": "erro" };
const ocupa = (i: Inscrito) => (i.status === "Pago" || i.status === "Vaga confirmada" ? i.pessoas || 1 : 0);

/* ---------- 1. Visão geral ---------- */
function VisaoGeral({ ev, inscritas, recarregar }: { ev: Evento; inscritas: Inscrito[]; recarregar: () => void }) {
  const [ed, setEd] = useState<Evento | null>(null);
  const [msg, setMsg] = useState("");
  const confirmadas = inscritas.reduce((s, i) => s + ocupa(i), 0);
  const faltam = diasAte(ev.data);
  const salvar = async () => {
    if (!ed) return;
    setMsg("");
    try {
      await salvarEvento(ev.evento, {
        data: ed.data || null, cidade: ed.cidade.trim() || "Recife, PE", local: ed.local.trim() || "a definir", vagas: Number(ed.vagas) || 0,
        lote1_nome: ed.lote1_nome.trim() || "Lote de lançamento", lote1_preco: ed.lote1_preco ?? null,
        lote2_nome: ed.lote2_nome.trim() || "Segundo lote", lote2_preco: ed.lote2_preco ?? null, estado: ed.estado,
      });
      setEd(null); setMsg("Evento salvo ✓"); recarregar();
    } catch (e) { setMsg((e as Error).message); }
  };
  const preco = (v: number | null) => (v == null ? "a definir" : moeda(v));
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/\./g, "").replace(",", ".")));

  return (
    <div className="card mb">
      <div className="linha entre" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="secao" style={{ marginTop: 0 }}>1 · Visão geral do evento</div>
          <span className={`selo ${SELO_ESTADO[ev.estado] ?? "espera"}`}>{ev.estado}</span>
        </div>
        {!ed && <button type="button" className="btn s peq" onClick={() => setEd({ ...ev })}>Editar</button>}
      </div>
      {msg && <div className={`aviso ${msg.endsWith("✓") ? "ok" : ""} mt`}>{msg}</div>}

      {!ed ? (
        <div className="grade g4 mt">
          <div className="kpi"><small>Data</small><b>{dia(ev.data)}</b><small>{ev.data ? (faltam > 0 ? `faltam ${faltam} dias` : faltam === 0 ? "é hoje" : "já passou") : ""}</small></div>
          <div className="kpi"><small>Cidade · local</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{ev.cidade}</b><small>{ev.local}</small></div>
          <div className="kpi"><small>Vagas</small><b>{confirmadas}/{ev.vagas}</b><small>{Math.max(ev.vagas - confirmadas, 0)} livres (pagas ou confirmadas)</small></div>
          <div className="kpi"><small>Preço e lotes</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{preco(ev.lote1_preco)}</b><small>{ev.lote1_nome} · {ev.lote2_nome}: {preco(ev.lote2_preco)}</small></div>
        </div>
      ) : (
        <div className="controles mt">
          <label>Data<input type="date" value={ed.data ?? ""} onChange={(e) => setEd({ ...ed, data: e.target.value })} /></label>
          <label>Cidade<input value={ed.cidade} onChange={(e) => setEd({ ...ed, cidade: e.target.value })} /></label>
          <label>Local<input value={ed.local} onChange={(e) => setEd({ ...ed, local: e.target.value })} /></label>
          <label>Vagas<input type="number" min={0} value={ed.vagas} onChange={(e) => setEd({ ...ed, vagas: Number(e.target.value) })} /></label>
          <label>Estado do evento<select value={ed.estado} onChange={(e) => setEd({ ...ed, estado: e.target.value })}>{ESTADOS_EVENTO.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Nome do 1º lote<input value={ed.lote1_nome} onChange={(e) => setEd({ ...ed, lote1_nome: e.target.value })} /></label>
          <label>Preço do 1º lote (R$)<input inputMode="decimal" value={ed.lote1_preco ?? ""} placeholder="a definir" onChange={(e) => setEd({ ...ed, lote1_preco: num(e.target.value) })} /></label>
          <label>Nome do 2º lote<input value={ed.lote2_nome} onChange={(e) => setEd({ ...ed, lote2_nome: e.target.value })} /></label>
          <label>Preço do 2º lote (R$)<input inputMode="decimal" value={ed.lote2_preco ?? ""} placeholder="a definir" onChange={(e) => setEd({ ...ed, lote2_preco: num(e.target.value) })} /></label>
          <div className="linha" style={{ gap: 8, width: "100%" }}>
            <button type="button" className="btn p peq" onClick={salvar}>Salvar</button>
            <button type="button" className="btn s peq" onClick={() => setEd(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- 2. Planejamento ---------- */
const VAZIA = (frente: string): Omit<Tarefa, "id" | "ordem" | "feito"> & { id?: string; feito?: boolean } => ({ evento: EVENTO_PRESENCIAL, frente, texto: "", dono: "Claudia", prazo: "" });

function Planejamento({ tarefas, recarregar }: { tarefas: Tarefa[]; recarregar: () => void }) {
  const [dona, setDona] = useState("Todas");
  const [ed, setEd] = useState<ReturnType<typeof VAZIA> | null>(null);
  const [msg, setMsg] = useState("");
  const feitos = tarefas.filter((t) => t.feito).length;
  const atrasados = tarefas.filter((t) => !t.feito && diasAte(t.prazo) < 0).length;
  const fazer = async (f: () => Promise<void>) => { setMsg(""); try { await f(); recarregar(); } catch (e) { setMsg((e as Error).message); } };
  const visiveis = tarefas.filter((t) => dona === "Todas" || t.dono === dona);

  const form = (frente: string) => ed && ed.frente === frente ? (
    <div className="controles" style={{ marginTop: 8 }}>
      <label style={{ flex: 3 }}>O que precisa ser feito<input autoFocus value={ed.texto} onChange={(e) => setEd({ ...ed, texto: e.target.value })} /></label>
      <label>Dona<select value={ed.dono} onChange={(e) => setEd({ ...ed, dono: e.target.value })}>{DONOS.map((d) => <option key={d}>{d}</option>)}</select></label>
      <label>Prazo<input type="date" value={ed.prazo} onChange={(e) => setEd({ ...ed, prazo: e.target.value })} /></label>
      {ed.id && <label>Frente<select value={ed.frente} onChange={(e) => setEd({ ...ed, frente: e.target.value })}>{FRENTES.map((f) => <option key={f}>{f}</option>)}</select></label>}
      <div className="linha" style={{ gap: 8, width: "100%" }}>
        <button type="button" className="btn p peq" onClick={() => fazer(async () => { await salvarTarefa(ed); setEd(null); })}>Salvar</button>
        <button type="button" className="btn s peq" onClick={() => setEd(null)}>Cancelar</button>
      </div>
    </div>
  ) : null;

  return (
    <div className="card mb">
      <div className="linha entre">
        <div className="secao" style={{ marginTop: 0 }}>2 · Planejamento</div>
        <div className="chips">
          {["Todas", ...DONOS].map((d) => <button key={d} type="button" className={`chip ${dona === d ? "ativo" : ""}`} onClick={() => setDona(d)}>{d === "Todas" ? "Todas" : `Só ${d}`}</button>)}
        </div>
      </div>
      <p className="ajuda" style={{ marginTop: 4 }}>{feitos} de {tarefas.length} feitos{atrasados ? ` · ${atrasados} com prazo vencido` : ""}. Todo item tem dona e prazo.</p>
      <div className="barra mb"><i style={{ width: `${tarefas.length ? (feitos / tarefas.length) * 100 : 0}%` }} /></div>
      {msg && <div className="aviso mb">{msg}</div>}

      {FRENTES.map((f) => {
        const lista = visiveis.filter((t) => t.frente === f);
        const todos = tarefas.filter((t) => t.frente === f);
        return (
          <div key={f} className="card-borda mb" style={{ "--c": "var(--orange)", padding: "12px 14px" } as React.CSSProperties}>
            <div className="linha entre">
              <span><b>{f}</b> <small className="mudo">· {AJUDA_FRENTE[f]}</small></span>
              <small className="mudo">{todos.filter((t) => t.feito).length}/{todos.length}</small>
            </div>
            {lista.map((t) => {
              const d = diasAte(t.prazo);
              return ed?.id === t.id ? <div key={t.id}>{form(ed.frente)}</div> : (
                <div key={t.id} className="linha entre" style={{ padding: "8px 0", borderTop: "1px solid var(--line)", gap: 10, flexWrap: "nowrap" }}>
                  <label className="linha" style={{ gap: 10, flex: 1, cursor: "pointer", flexWrap: "nowrap" }}>
                    <input type="checkbox" checked={t.feito} onChange={(e) => fazer(() => marcarTarefa(t.id, e.target.checked))} aria-label={`Marcar ${t.texto}`} />
                    <span style={{ textDecoration: t.feito ? "line-through" : undefined, opacity: t.feito ? 0.6 : 1 }}>{t.texto}</span>
                  </label>
                  <span className="selo espera" style={{ whiteSpace: "nowrap" }}>{t.dono}</span>
                  <small style={{ whiteSpace: "nowrap", color: !t.feito && d < 0 ? "var(--red)" : !t.feito && d <= 3 ? "var(--orange)" : "var(--muted)" }}>{dia(t.prazo).slice(0, 5)}</small>
                  <span className="linha" style={{ gap: 8, flexWrap: "nowrap" }}>
                    <button type="button" className="link-loja" onClick={() => setEd({ ...t })}>Editar</button>
                    <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if (await confirmar(`Excluir "${t.texto}" do planejamento?`)) fazer(() => excluirTarefa(t.id)); }}>Excluir</button>
                  </span>
                </div>
              );
            })}
            {ed && !ed.id && ed.frente === f ? form(f) : (
              <button type="button" className="link-loja" style={{ marginTop: 6 }} onClick={() => setEd(VAZIA(f))}>+ Novo item</button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- 3. Inscritas ---------- */
function Inscritas({ ev, inscritas, funilLigado, recarregar }: { ev: Evento; inscritas: Inscrito[]; funilLigado: boolean | null; recarregar: () => void }) {
  const [msg, setMsg] = useState("");
  const [ed, setEd] = useState<Inscrito | null>(null);
  const [nova, setNova] = useState<{ nome: string; whatsapp: string; loja: string; cidade: string; pessoas: string } | null>(null);
  const fazer = async (f: () => Promise<void>, ok = "") => { setMsg(""); try { await f(); setMsg(ok); recarregar(); } catch (e) { setMsg((e as Error).message); } };
  const conta = (s: string) => inscritas.filter((i) => i.status === s).length;
  const ativas = inscritas.filter((i) => i.status !== "Cancelada");
  const pessoas = ativas.reduce((s, i) => s + (i.pessoas || 1), 0);

  return (
    <div className="card mb">
      <div className="linha entre">
        <div className="secao" style={{ marginTop: 0 }}>3 · Inscritas</div>
        {!nova && <button type="button" className="btn s peq" onClick={() => setNova({ nome: "", whatsapp: "", loja: "", cidade: "", pessoas: "1" })}>Incluir à mão</button>}
      </div>
      <p className="ajuda" style={{ marginTop: 4 }}>
        {ativas.length} {ativas.length === 1 ? "inscrição" : "inscrições"} ({pessoas} {pessoas === 1 ? "pessoa" : "pessoas"}) · {conta("Aguardando contato")} aguardando contato · {conta("Link enviado")} com link enviado · {conta("Pago") + conta("Vaga confirmada")} pagas ou confirmadas.
        {" "}Quem se inscreve no formulário do Respondi entra aqui sozinha. A Claudia manda o link do InfinitePay no WhatsApp e muda a situação aqui mesmo.
      </p>
      {funilLigado === false && (
        <div className="aviso mb">O recebimento do formulário da Formação 2027.1 está <b>desligado</b>: as inscrições ficam guardadas no Radar das iscas, sem entrar nesta lista. <Link href="/empresa/iscas">Ligar no Radar das iscas</Link>.</div>
      )}
      {msg && <div className={`aviso ${msg.endsWith("✓") ? "ok" : ""} mb`}>{msg}</div>}

      {nova && (
        <div className="controles mb">
          <label>Nome<input autoFocus value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} /></label>
          <label>Loja<input value={nova.loja} onChange={(e) => setNova({ ...nova, loja: e.target.value })} /></label>
          <label>Cidade<input value={nova.cidade} onChange={(e) => setNova({ ...nova, cidade: e.target.value })} /></label>
          <label>WhatsApp<input inputMode="tel" value={nova.whatsapp} onChange={(e) => setNova({ ...nova, whatsapp: e.target.value })} /></label>
          <label>Nº de pessoas<input type="number" min={1} value={nova.pessoas} onChange={(e) => setNova({ ...nova, pessoas: e.target.value })} /></label>
          <div className="linha" style={{ gap: 8, width: "100%" }}>
            <button type="button" className="btn p peq" onClick={() => fazer(async () => { await incluirInscrita({ ...nova, pessoas: Number(nova.pessoas) || 1 }, ev.evento); setNova(null); }, "Inscrita incluída ✓")}>Salvar</button>
            <button type="button" className="btn s peq" onClick={() => setNova(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {inscritas.length === 0 ? (
        <p className="mudo" style={{ margin: 0 }}>Ainda não chegou nenhuma inscrição.</p>
      ) : (
        <div className="tabela-wrap">
          <table className="tabela">
            <thead><tr><th>Inscrita</th><th>Loja · cidade</th><th>Pessoas</th><th>Pagamento</th><th></th></tr></thead>
            <tbody>
              {inscritas.map((i) => ed?.id === i.id ? (
                <tr key={i.id}>
                  <td><input value={ed.nome} aria-label="Nome" onChange={(e) => setEd({ ...ed, nome: e.target.value })} /><input value={ed.whatsapp ?? ""} aria-label="WhatsApp" placeholder="WhatsApp" style={{ marginTop: 4 }} onChange={(e) => setEd({ ...ed, whatsapp: e.target.value })} /></td>
                  <td><input value={ed.loja ?? ""} aria-label="Loja" placeholder="Loja" onChange={(e) => setEd({ ...ed, loja: e.target.value })} /><input value={ed.cidade ?? ""} aria-label="Cidade" placeholder="Cidade" style={{ marginTop: 4 }} onChange={(e) => setEd({ ...ed, cidade: e.target.value })} /></td>
                  <td><input type="number" min={1} style={{ width: 70 }} aria-label="Nº de pessoas" value={ed.pessoas ?? ""} onChange={(e) => setEd({ ...ed, pessoas: e.target.value ? Number(e.target.value) : null })} /></td>
                  <td colSpan={2} style={{ whiteSpace: "nowrap" }}>
                    <button type="button" className="btn p peq" onClick={() => fazer(async () => { await mudarInscrito(ed.id, { nome: ed.nome.trim(), whatsapp: ed.whatsapp?.trim() || null, loja: ed.loja?.trim() || null, cidade: ed.cidade?.trim() || null, pessoas: ed.pessoas }); setEd(null); }, "Inscrita salva ✓")}>Salvar</button>{" "}
                    <button type="button" className="btn s peq" onClick={() => setEd(null)}>Cancelar</button>
                  </td>
                </tr>
              ) : (
                <tr key={i.id} style={{ opacity: i.status === "Cancelada" ? 0.55 : 1 }}>
                  <td><b>{i.nome}</b><div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{i.whatsapp ?? "sem WhatsApp"} · {dataCurta(i.created_at)}</div></td>
                  <td>{i.loja || <span className="mudo">—</span>}<div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{[i.funcao, i.cidade].filter(Boolean).join(" · ")}</div>{i.autoriza_stories != null && <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{i.autoriza_stories ? "Autorizou postar nos Stories" : "Não autorizou postar nos Stories"}</div>}</td>
                  <td>{i.pessoas ?? 1}</td>
                  <td>
                    <select aria-label={`Pagamento de ${i.nome}`} value={i.status} onChange={(e) => fazer(() => mudarInscrito(i.id, { status: e.target.value }))}>{STATUS_INSCRITO.map((s) => <option key={s}>{s}</option>)}</select>
                    <div><span className={`selo ${SELO_INSCRITA[i.status] ?? "espera"}`} style={{ marginTop: 4 }}>{i.status}</span></div>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {linkWhats(i.whatsapp, mensagemInscrita(i.nome, ev)) && <a className="btn s peq" href={linkWhats(i.whatsapp, mensagemInscrita(i.nome, ev))!} target="_blank" rel="noreferrer">WhatsApp</a>}{" "}
                    {i.lead_id && <Link className="btn s peq" href={`/equipe/comercial/leads?lead=${i.lead_id}`}>Lead</Link>}{" "}
                    <button type="button" className="link-loja" onClick={() => setEd({ ...i })}>Editar</button>{" "}
                    <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if (await confirmar(`Excluir ${i.nome} da lista de inscritas?`)) fazer(() => excluirInscrito(i.id)); }}>Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="ajuda" style={{ marginBottom: 0 }}>O botão WhatsApp abre a conversa com a mensagem pronta; é só colar o link do InfinitePay no fim e mudar a situação para “Link enviado”.</p>
    </div>
  );
}

/* ---------- 4. Prova da edição anterior ---------- */
function Prova({ ev, recarregar }: { ev: Evento; recarregar: () => void }) {
  const [ed, setEd] = useState<{ f: string; v: string; o: string } | null>(null);
  const [msg, setMsg] = useState("");
  const salvar = async () => {
    if (!ed) return;
    setMsg("");
    try { await salvarEvento(ev.evento, { prova_feedbacks: ed.f.trim() || null, prova_videos: ed.v.trim() || null, prova_obs: ed.o.trim() || null }); setEd(null); setMsg("Links salvos ✓"); recarregar(); }
    catch (e) { setMsg((e as Error).message); }
  };
  const Link_ = ({ rotulo, url }: { rotulo: string; url: string | null }) => (
    <div className="linha entre" style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
      <b>{rotulo}</b>
      {url ? <span className="linha" style={{ gap: 8 }}><a className="btn s peq" href={url} target="_blank" rel="noreferrer">Abrir</a><Copiar texto={url} rotulo="Copiar link" /></span> : <small className="mudo">falta colar o link</small>}
    </div>
  );
  return (
    <div className="card mb">
      <div className="linha entre">
        <div className="secao" style={{ marginTop: 0 }}>4 · Prova da edição anterior</div>
        {!ed && <button type="button" className="btn s peq" onClick={() => setEd({ f: ev.prova_feedbacks ?? "", v: ev.prova_videos ?? "", o: ev.prova_obs ?? "" })}>Editar</button>}
      </div>
      <p className="ajuda" style={{ marginTop: 4 }}>Os feedbacks e vídeos da turma anterior. A divulgação desta edição puxa daqui.</p>
      {msg && <div className={`aviso ${msg.endsWith("✓") ? "ok" : ""} mb`}>{msg}</div>}
      {!ed ? (
        <>
          <Link_ rotulo="Destaque de feedbacks no Instagram" url={ev.prova_feedbacks} />
          <Link_ rotulo="Pasta de vídeos no Drive" url={ev.prova_videos} />
          {ev.prova_obs && <p style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>{ev.prova_obs}</p>}
        </>
      ) : (
        <div className="controles">
          <label style={{ minWidth: "100%" }}>Link do destaque de feedbacks (Instagram)<input type="url" placeholder="https://www.instagram.com/stories/highlights/…" value={ed.f} onChange={(e) => setEd({ ...ed, f: e.target.value })} /></label>
          <label style={{ minWidth: "100%" }}>Link da pasta de vídeos (Drive)<input type="url" placeholder="https://drive.google.com/…" value={ed.v} onChange={(e) => setEd({ ...ed, v: e.target.value })} /></label>
          <label style={{ minWidth: "100%" }}>Anotações (os melhores depoimentos, quem falou o quê)<textarea rows={3} value={ed.o} onChange={(e) => setEd({ ...ed, o: e.target.value })} /></label>
          <div className="linha" style={{ gap: 8, width: "100%" }}>
            <button type="button" className="btn p peq" onClick={salvar}>Salvar</button>
            <button type="button" className="btn s peq" onClick={() => setEd(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FormacaoPresencial() {
  useEquipe();
  const ev = useDados(() => buscarEvento(), []);
  const tarefas = useDados(() => buscarTarefas(), []);
  const inscritas = useDados(async () => (await buscarInscritos()).filter((i) => i.evento === EVENTO_PRESENCIAL), []);
  const funil = useDados(async () => (await buscarRecebimento()).funis.find((f) => f.funil === "presencial")?.ativo ?? null, []);

  if (ev.dados === null || tarefas.dados === null || inscritas.dados === null) return <Carregando />;
  if (!ev.dados) return <div className="card">A área do evento ainda não foi criada no banco.</div>;

  return (
    <>
      <Titulo titulo="Formação — Gestão de Loja Magnética 2027.1" sub={`${ev.dados.cidade} · ${dia(ev.dados.data)} · área interna da Camilla e da Claudia`} />
      <VisaoGeral ev={ev.dados} inscritas={inscritas.dados} recarregar={ev.recarregar} />
      <Planejamento tarefas={tarefas.dados} recarregar={tarefas.recarregar} />
      <Inscritas ev={ev.dados} inscritas={inscritas.dados} funilLigado={funil.dados} recarregar={() => { inscritas.recarregar(); ev.recarregar(); }} />
      <Prova ev={ev.dados} recarregar={ev.recarregar} />
    </>
  );
}
