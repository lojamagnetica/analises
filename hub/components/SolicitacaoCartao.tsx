"use client";

// Um cartão de solicitação: tipo, loja, dono, prazo e status sempre à vista; abre para o roteiro de suporte,
// o histórico, os arquivos, escalar e concluir. Usado na fila (/empresa/solicitacoes) e no Meu dia.
import Link from "next/link";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { useEquipe } from "@/lib/hub";
import { dataHora, hoje } from "@/lib/formato";
import {
  anotar, atrasada, avisarLojaResolvido, DONOS, escalar, mostrarParaLoja, mudarSolicitacao, rotuloDono, rotuloStatus, rotuloTipo,
  STATUS, TIPOS, validarTriagem, ondeFicaArquivo, type Dono, type Solicitacao, type StatusSol, type TipoSol,
} from "@/lib/fila";
import { ROTEIROS, roteiro as acharRoteiro, roteiroDoTexto } from "@/lib/suporte";

const COR_TIPO: Record<TipoSol, string> = { acesso: "var(--purple)", suporte: "var(--red)", informacao: "var(--ink)", decisao: "var(--orange)", conteudo: "var(--green)" };
const dataBr = (d: string | null) => (d ? d.split("-").reverse().slice(0, 2).join("/") : "sem prazo");

export function SolicitacaoCartao({ s, mudou, aberto: abertoInicial = false }: { s: Solicitacao; mudou: () => void; aberto?: boolean }) {
  const { nome, userId, abrirPortal } = useEquipe();
  const por = (nome ?? "").split(" ")[0] || "equipe";
  const [aberto, setAberto] = useState(abertoInicial);
  const [erro, setErro] = useState("");
  const [nota, setNota] = useState("");
  const [motivo, setMotivo] = useState<string | null>(null);
  // Triagem: dono e prazo escolhidos juntos (pedido sem dono e sem prazo não existe).
  const [tri, setTri] = useState<{ dono: Dono; prazo: string; tipo: TipoSol }>({ dono: s.dono === "a_definir" ? "cs" : s.dono, prazo: s.prazo && s.prazo >= hoje() ? s.prazo : "", tipo: s.tipo });
  const comRoteiro = s.tipo === "suporte" || !!s.roteiro;
  const r = comRoteiro ? acharRoteiro(s.roteiro) ?? (s.tipo === "suporte" ? roteiroDoTexto(s.titulo) : null) : null;
  const vencida = atrasada(s);

  const fazer = async (fn: () => Promise<unknown>) => { setErro(""); try { await fn(); mudou(); } catch (e) { setErro((e as Error).message); } };
  const mudar = (m: Parameters<typeof mudarSolicitacao>[1], n?: string) => fazer(() => mudarSolicitacao(s, m, por, n));
  const concluir = () => fazer(async () => { await mudarSolicitacao(s, { status: "concluida" }, por); await avisarLojaResolvido(s, { id: userId, nome: por }); });

  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: vencida ? "var(--red)" : COR_TIPO[s.tipo], opacity: s.status === "concluida" ? 0.7 : 1 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
        <button type="button" onClick={() => setAberto(!aberto)} style={{ flex: "1 1 260px", textAlign: "left", background: "transparent", border: 0, padding: 0, color: "inherit", cursor: "pointer" }}>
          <small className="mudo" style={{ display: "block", textTransform: "uppercase", letterSpacing: ".04em", fontWeight: 700 }}>
            {rotuloTipo(s.tipo)} · {s.loja ?? "Sem loja"}{s.escalada ? " · escalada" : ""}
          </small>
          <span style={{ fontWeight: 600 }}>{s.titulo}</span>
        </button>
        <span className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
          <span className={`selo ${s.dono === "a_definir" ? "alerta" : s.dono === "camilla" ? "andamento" : "espera"}`}>{rotuloDono(s.dono)}</span>
          <span className={`selo ${s.status === "concluida" ? "feito" : vencida ? "erro" : "espera"}`}>{s.status === "concluida" ? "concluída" : vencida ? `venceu ${dataBr(s.prazo)}` : `até ${dataBr(s.prazo)}`}</span>
          {s.status !== "concluida" && s.status !== "aberta" && <span className="selo andamento">{rotuloStatus(s.status)}</span>}
        </span>
      </div>

      {s.dono === "a_definir" && s.status !== "concluida" && (
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <label className="ajuda">Tipo<select value={tri.tipo} onChange={(e) => setTri({ ...tri, tipo: e.target.value as TipoSol, dono: e.target.value === "decisao" ? "camilla" : tri.dono })}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select></label>
          <label className="ajuda">Dono<select value={tri.dono} onChange={(e) => setTri({ ...tri, dono: e.target.value as Dono })}>{DONOS.filter((d) => d.id !== "a_definir").map((d) => <option key={d.id} value={d.id}>{d.rotulo}</option>)}</select></label>
          <label className="ajuda">Prazo<input type="date" min={hoje()} value={tri.prazo} onChange={(e) => setTri({ ...tri, prazo: e.target.value })} /></label>
          <button type="button" className="btn p peq" onClick={() => { const v = validarTriagem(tri.dono, tri.prazo || null); if (v) { setErro(v); return; } mudar({ dono: tri.dono, prazo: tri.prazo, tipo: tri.tipo }, "Triagem feita."); }}>Definir</button>
          <button type="button" className="btn s peq" onClick={() => mudar({ status: "concluida" }, "Não precisa mais (triagem).")}>Não precisa mais</button>
        </div>
      )}
      {erro && <div className="aviso mt">{erro}</div>}

      {aberto && (
        <div className="mt">
          {s.detalhe && <p style={{ whiteSpace: "pre-wrap", margin: "0 0 8px" }}>{s.detalhe}</p>}
          <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
            <label className="ajuda">Tipo<select value={s.tipo} onChange={(e) => mudar({ tipo: e.target.value as TipoSol })}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select></label>
            {s.dono !== "a_definir" && <label className="ajuda">Dono<select value={s.dono} onChange={(e) => mudar({ dono: e.target.value as Dono })}>{DONOS.filter((d) => d.id !== "a_definir").map((d) => <option key={d.id} value={d.id}>{d.rotulo}</option>)}</select></label>}
            {s.dono !== "a_definir" && <label className="ajuda">Prazo<input type="date" value={s.prazo ?? ""} onChange={(e) => e.target.value && mudar({ prazo: e.target.value })} /></label>}
            <label className="ajuda">Status<select value={s.status} onChange={(e) => (e.target.value === "concluida" ? concluir() : mudar({ status: e.target.value as StatusSol }))}>{STATUS.map((x) => <option key={x.id} value={x.id}>{x.rotulo}</option>)}</select></label>
          </div>

          <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
            {s.link && (s.link.startsWith("http") ? <a className="btn s peq" href={s.link} target="_blank" rel="noopener"><Icone nome="external" /> Resolver</a> : <Link className="btn s peq" href={s.link}>Resolver</Link>)}
            {s.portal_id && <Link className="btn s peq" href={`/equipe/loja?id=${s.portal_id}`}>Ficha da loja</Link>}
            {s.portal_id && (s.tipo === "acesso" || s.tipo === "suporte") && <Link className="btn s peq" href={`/equipe/loja?id=${s.portal_id}&aba=acesso`}><Icone nome="lock" /> Acesso da loja</Link>}
            {s.conversa_id && s.portal_id && <Link className="btn s peq" href={`/equipe/conversas?loja=${s.portal_id}`}><Icone nome="chat" /> Ver a conversa</Link>}
          </div>

          {s.arquivos?.length > 0 && (
            <div className="mt">
              <b style={{ fontSize: 14 }}>Arquivos</b>
              {s.arquivos.map((a) => (
                <div key={a.caminho} style={{ fontSize: 14 }}>
                  {a.nome} {a.arquivado && s.portal_id
                    ? <Link className="link-loja" href={ondeFicaArquivo(s.portal_id)}>arquivado em Arquivos da loja</Link>
                    : <span className="mudo">(ainda só na conversa)</span>}
                </div>
              ))}
            </div>
          )}

          {comRoteiro && (
            <div className="card mt" style={{ background: "var(--soft)" }}>
              <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                <b>Roteiro de resolução</b>
                <select value={r?.id ?? ""} onChange={(e) => mudar({ roteiro: e.target.value || null, passos: [] })} style={{ width: "auto" }}>
                  <option value="">Escolha o roteiro</option>
                  {ROTEIROS.map((x) => <option key={x.id} value={x.id}>{x.titulo}</option>)}
                </select>
              </div>
              {!r && <p className="mudo">Nenhum roteiro escolhido. Se o problema não é de nenhum deles, resolva e anote o que fez, ou escale.</p>}
              {r && r.passos.map((p, i) => {
                const feito = s.passos.includes(p.id);
                return (
                  <label key={p.id} className="linha" style={{ gap: 8, padding: "6px 0", borderTop: i ? "1px solid var(--line)" : 0, alignItems: "flex-start", cursor: "pointer" }}>
                    <input type="checkbox" checked={feito} onChange={() => mudar({ passos: feito ? s.passos.filter((x) => x !== p.id) : [...s.passos, p.id], status: s.status === "aberta" ? "andamento" : s.status }, `${feito ? "Desmarcou" : "Fez"}: ${p.texto}`)} />
                    <span style={{ flex: 1, textDecoration: feito ? "line-through" : "none" }}>{i + 1}. {p.texto}</span>
                    {p.acao === "acesso" && s.portal_id && <Link className="btn s peq" href={`/equipe/loja?id=${s.portal_id}&aba=acesso`}>Abrir</Link>}
                    {p.acao === "ver_como" && s.portal_id && <button type="button" className="btn s peq" onClick={(e) => { e.preventDefault(); abrirPortal(s.portal_id, "/inicio", true); }}>Abrir a loja</button>}
                  </label>
                );
              })}
              {r && s.passos.length >= r.passos.length && s.status !== "concluida" && <button type="button" className="btn p peq mt" onClick={concluir}>Roteiro completo: concluir</button>}
              <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
                {!s.solicitacao_loja_id && s.portal_id && <button type="button" className="btn s peq" onClick={() => fazer(() => mostrarParaLoja(s, { id: userId, nome: por }))}>Mostrar o andamento para a loja</button>}
                {s.solicitacao_loja_id && <small className="mudo">A loja acompanha este suporte no Fale com a Camilla.</small>}
              </div>
            </div>
          )}

          {s.dono !== "camilla" && s.status !== "concluida" && (
            motivo === null
              ? <button type="button" className="btn s peq mt" onClick={() => setMotivo("")}>Escalar para a Camilla</button>
              : <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
                  <label className="ajuda" style={{ flex: 1 }}>O que já foi tentado e por que precisa da Camilla<input type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
                  <button type="button" className="btn p peq" onClick={() => { if (!motivo.trim()) { setErro("Conte o que já foi tentado."); return; } fazer(() => escalar(s, por, motivo)).then(() => setMotivo(null)); }}>Escalar</button>
                  <button type="button" className="btn s peq" onClick={() => setMotivo(null)}>Cancelar</button>
                </div>
          )}

          <div className="mt">
            <b style={{ fontSize: 14 }}>Histórico</b>
            {(s.historico ?? []).map((h, i) => <div key={i} style={{ fontSize: 13.5, padding: "3px 0" }}><span className="mudo">{dataHora(h.em)} · {h.por}:</span> {h.texto}</div>)}
            {!s.historico?.length && <div className="mudo" style={{ fontSize: 13.5 }}>Veio {s.origem === "lembrete" ? "de um lembrete" : s.origem === "loja" ? "do Fale com a Camilla" : s.origem === "migracao" ? "da conversa (migrada em 18/12)" : "da conversa"}{s.criado_por ? `, de ${s.criado_por}` : ""}, em {dataHora(s.created_at)}.</div>}
            <div className="linha mt" style={{ gap: 6 }}>
              <input type="text" value={nota} placeholder="Anotar o que foi feito" onChange={(e) => setNota(e.target.value)} style={{ flex: 1 }} />
              <button type="button" className="btn s peq" disabled={!nota.trim()} onClick={() => fazer(() => anotar(s, por, nota)).then(() => setNota(""))}>Anotar</button>
            </div>
          </div>
        </div>
      )}

      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {s.status !== "concluida"
          ? <button type="button" className="btn p peq" onClick={concluir}><Icone nome="check" /> Concluir</button>
          : <button type="button" className="btn s peq" onClick={() => mudar({ status: "aberta" }, "Reaberta.")}>Reabrir</button>}
        <button type="button" className="btn s peq" onClick={() => setAberto(!aberto)}>{aberto ? "Fechar" : "Detalhes"}</button>
      </div>
    </div>
  );
}
