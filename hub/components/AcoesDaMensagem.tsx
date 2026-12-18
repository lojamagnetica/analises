"use client";

// As ações de 1 toque de uma mensagem das Conversas da equipe: lembrete, pendência da loja, combinado, contato e concluir.
import Link from "next/link";
import { useEffect, useState } from "react";
import { hoje } from "@/lib/formato";
import { arquivarMensagem, converterMensagem, DONOS, donoPadrao, prazoPadrao, rotuloDono, solicitacaoDaMensagem, TIPOS, tipoDoTexto, type Dono, type TipoSol } from "@/lib/fila";
import { concluirMensagem, criarLembrete, virarCombinado, virarContato, virarPendencia, type Mensagem, type Pessoa } from "@/lib/conversas";

export function AcoesDaMensagem({ m, pessoas, por, aoFeito }: { m: Mensagem; pessoas: Pessoa[]; por: string; aoFeito: () => void }) {
  const [aberto, setAberto] = useState<"lembrete" | "combinado" | "solicitacao" | null>(null);
  // A mensagem já virou solicitação? Então mostra o dono e o prazo em vez do botão.
  const [ja, setJa] = useState<Awaited<ReturnType<typeof solicitacaoDaMensagem>> | undefined>(undefined);
  useEffect(() => { solicitacaoDaMensagem(m.id).then(setJa).catch(() => setJa(null)); }, [m.id]);
  const tipoSug: TipoSol = m.arquivos?.length ? "informacao" : tipoDoTexto(m.texto);
  const [sol, setSol] = useState<{ tipo: TipoSol; dono: Dono; prazo: string }>({ tipo: tipoSug, dono: donoPadrao(tipoSug), prazo: prazoPadrao(tipoSug) });
  const faltaArquivar = !!m.portal_id && (m.arquivos ?? []).some((a) => !a.arquivado);
  const [quando, setQuando] = useState("");
  const [quem, setQuem] = useState(m.para ?? "");
  const tenta = async (fn: () => Promise<void>, fechar = true) => { try { await fn(); if (fechar) setAberto(null); aoFeito(); } catch (e) { alert((e as Error).message); } };
  return (
    <div style={{ marginTop: 6 }}>
      {ja && (
        <div className="aviso ok" style={{ marginBottom: 6, fontSize: 13 }}>
          Virou solicitação · {rotuloDono(ja.dono)} · {ja.status === "concluida" ? "concluída" : `até ${ja.prazo ? ja.prazo.split("-").reverse().slice(0, 2).join("/") : "sem prazo"}`} · <Link className="link-loja" href="/empresa/solicitacoes">abrir</Link>
        </div>
      )}
      <div className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
        {ja === null && <button type="button" className="btn p peq" onClick={() => setAberto(aberto === "solicitacao" ? null : "solicitacao")}>Virar solicitação</button>}
        {faltaArquivar && <button type="button" className="btn s peq" onClick={() => tenta(() => arquivarMensagem(m, por).then(() => undefined))}>Arquivar na loja</button>}
        <button type="button" className="btn s peq" onClick={() => setAberto(aberto === "lembrete" ? null : "lembrete")}>Criar lembrete</button>
        <button type="button" className="btn s peq" onClick={() => tenta(() => virarPendencia(m, por).then(() => concluirMensagem(m.id, true)))}>Virar pendência da loja</button>
        <button type="button" className="btn s peq" onClick={() => setAberto(aberto === "combinado" ? null : "combinado")}>Virar combinado</button>
        <button type="button" className="btn s peq" onClick={() => tenta(() => virarContato(m, por))}>Registrar contato</button>
        <button type="button" className="btn s peq" onClick={() => tenta(() => concluirMensagem(m.id, m.status === "aberta"))}>{m.status === "aberta" ? "Concluir" : "Reabrir"}</button>
      </div>
      {aberto === "solicitacao" && (
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <div><label className="rotulo">Tipo</label><select value={sol.tipo} onChange={(e) => { const t = e.target.value as TipoSol; setSol({ tipo: t, dono: donoPadrao(t), prazo: prazoPadrao(t) }); }}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select></div>
          <div><label className="rotulo">Dono</label><select value={sol.dono} onChange={(e) => setSol({ ...sol, dono: e.target.value as Dono })}>{DONOS.filter((d) => d.id !== "a_definir").map((d) => <option key={d.id} value={d.id}>{d.rotulo}</option>)}</select></div>
          <div><label className="rotulo">Prazo</label><input type="date" min={hoje()} value={sol.prazo} onChange={(e) => setSol({ ...sol, prazo: e.target.value })} /></div>
          <button type="button" className="btn p peq" onClick={() => tenta(async () => { if (!sol.prazo) throw new Error("Escolha o prazo."); setJa(await converterMensagem(m, sol, por)); })}>Criar</button>
        </div>
      )}
      {(aberto === "lembrete" || aberto === "combinado") && (
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <div><label className="rotulo">{aberto === "lembrete" ? "Para quando" : "Prazo"}</label><input type="date" value={quando} min={hoje()} onChange={(e) => setQuando(e.target.value)} /></div>
          {aberto === "lembrete" && (
            <div><label className="rotulo">Quem lembra</label>
              <select value={quem} onChange={(e) => setQuem(e.target.value)}><option value="">As duas</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
            </div>
          )}
          <button type="button" className="btn p peq" onClick={() => tenta(() => (aberto === "lembrete" ? criarLembrete(m, quando || null, quem || null, por).then(() => concluirMensagem(m.id, true)) : virarCombinado(m, quando || null, por).then(() => concluirMensagem(m.id, true))))}>Salvar</button>
        </div>
      )}
    </div>
  );
}

