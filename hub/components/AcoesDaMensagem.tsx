"use client";

// As ações de 1 toque de uma mensagem das Conversas da equipe: lembrete, pendência da loja, combinado, contato e concluir.
import { avisar } from "@/components/Confirmar";
import { useState } from "react";
import { useEquipe } from "@/lib/hub";
import { converterMensagem, DONOS, donoPadrao, palpiteTipo, prazoPadrao, TIPOS, type Dono, type TipoDemanda } from "@/lib/demandas";
import { hoje } from "@/lib/formato";
import { concluirMensagem, criarLembrete, virarCombinado, virarContato, virarPendencia, type Mensagem, type Pessoa } from "@/lib/conversas";

export function AcoesDaMensagem({ m, pessoas, por, aoFeito }: { m: Mensagem; pessoas: Pessoa[]; por: string; aoFeito: () => void }) {
  const [aberto, setAberto] = useState<"lembrete" | "combinado" | "solicitacao" | null>(null);
  const { userId } = useEquipe();
  // Virar solicitação: tipo pelo texto, dono pelo tipo, prazo padrão (todo pedido nasce com dono e prazo).
  const [tipo, setTipo] = useState<TipoDemanda>(() => palpiteTipo(m.texto));
  const [dono, setDono] = useState<Dono>(() => donoPadrao(palpiteTipo(m.texto)));
  const [prazo, setPrazo] = useState(() => prazoPadrao(palpiteTipo(m.texto), m.tipo === "Urgente"));
  const [quando, setQuando] = useState("");
  const [quem, setQuem] = useState(m.para ?? "");
  const [impacta, setImpacta] = useState<boolean | null>(null);
  const tenta = async (fn: () => Promise<void>, fechar = true) => { try { await fn(); if (fechar) setAberto(null); aoFeito(); } catch (e) { avisar((e as Error).message); } };
  return (
    <div style={{ marginTop: 6 }}>
      <div className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
        <button type="button" className="btn p peq" onClick={() => setAberto(aberto === "solicitacao" ? null : "solicitacao")}>Virar solicitação</button>
        <button type="button" className="btn s peq" onClick={() => setAberto(aberto === "lembrete" ? null : "lembrete")}>Criar lembrete</button>
        <button type="button" className="btn s peq" onClick={() => tenta(() => virarPendencia(m, por).then(() => concluirMensagem(m.id, true)))}>Virar pendência da loja</button>
        <button type="button" className="btn s peq" onClick={() => setAberto(aberto === "combinado" ? null : "combinado")}>Virar combinado</button>
        <button type="button" className="btn s peq" onClick={() => tenta(() => virarContato(m, por))}>Registrar contato</button>
        <button type="button" className="btn s peq" onClick={() => tenta(() => concluirMensagem(m.id, m.status === "aberta"))}>{m.status === "aberta" ? "Concluir" : "Reabrir"}</button>
      </div>
      {aberto === "solicitacao" && (
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <div><label className="rotulo">Tipo</label><select value={tipo} onChange={(e) => { const t = e.target.value as TipoDemanda; setTipo(t); setDono(donoPadrao(t)); setPrazo(prazoPadrao(t, m.tipo === "Urgente")); }}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></div>
          <div><label className="rotulo">Dono</label><select value={dono} onChange={(e) => setDono(e.target.value as Dono)}>{DONOS.filter((x) => x.id !== "a_definir").map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></div>
          <div><label className="rotulo">Prazo</label><input type="date" value={prazo} min={hoje()} onChange={(e) => setPrazo(e.target.value)} /></div>
          <button type="button" className="btn p peq" disabled={!prazo} onClick={() => tenta(() => converterMensagem(m, tipo, dono, prazo, { id: userId, nome: por }).then(() => concluirMensagem(m.id, true)))}>Salvar</button>
        </div>
      )}
      {aberto && aberto !== "solicitacao" && (
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <div><label className="rotulo">{aberto === "lembrete" ? "Para quando" : "Prazo"}</label><input type="date" value={quando} min={hoje()} onChange={(e) => setQuando(e.target.value)} /></div>
          {aberto === "combinado" && (
            <div role="group" aria-label="Esse passo impacta o resultado?"><label className="rotulo">Impacta o resultado?</label>
              <span className="chips" style={{ margin: 0 }}>
                <button type="button" className={`chip${impacta === true ? " escolhido" : ""}`} aria-pressed={impacta === true} onClick={() => setImpacta(true)}>Sim · Claudia acompanha</button>
                <button type="button" className={`chip${impacta === false ? " escolhido" : ""}`} aria-pressed={impacta === false} onClick={() => setImpacta(false)}>Rotina · o Hub lembra</button>
              </span>
            </div>
          )}
          {aberto === "lembrete" && (
            <div><label className="rotulo">Quem lembra</label>
              <select value={quem} onChange={(e) => setQuem(e.target.value)}><option value="">As duas</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
            </div>
          )}
          <button type="button" className="btn p peq" disabled={aberto === "combinado" && impacta == null} title={aberto === "combinado" && impacta == null ? "Responda se impacta o resultado" : undefined} onClick={() => tenta(() => (aberto === "lembrete" ? criarLembrete(m, quando || null, quem || null, por).then(() => concluirMensagem(m.id, true)) : virarCombinado(m, quando || null, por, impacta).then(() => concluirMensagem(m.id, true))))}>Salvar</button>
        </div>
      )}
    </div>
  );
}

