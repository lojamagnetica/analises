"use client";

// Combinado vencido não acumula: entra sozinho na pauta da próxima reunião da loja, para ser renegociado no encontro.
// Refazer = novo prazo (o antigo fica no histórico). Cancelar = só com o motivo escrito. Nada é cancelado sozinho.
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { useDados, useEquipe } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cancelarCombinado, nomeQuem, refazerCombinado, type Combinado } from "@/lib/combinados";

const dataHora = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

function Linha({ c, mudou }: { c: Combinado; mudou: () => void }) {
  const { nome } = useEquipe();
  const por = nome?.split(" ")[0] ?? "Equipe";
  const [modo, setModo] = useState<"" | "refazer" | "cancelar">("");
  const [prazo, setPrazo] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const fazer = async (fn: () => Promise<void>) => {
    setErro(""); setOcupado(true);
    try { await fn(); setModo(""); mudou(); } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  };
  const refeitas = (c.historico ?? []).filter((h) => h.acao === "refeito").length;
  return (
    <div style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span style={{ flex: "1 1 260px", minWidth: 0 }}>
          <b style={{ fontWeight: 600 }}>{c.texto}</b>
          <small className="mudo" style={{ display: "block" }}>
            {nomeQuem(c.quem)} · venceu {c.prazo ? dataCurta(c.prazo) : ""}{refeitas ? ` · já refeito ${refeitas}×` : ""}
          </small>
        </span>
        {!modo && (
          <span className="linha" style={{ gap: 6 }}>
            <button type="button" className="btn p peq" onClick={() => setModo("refazer")}>Refazer</button>
            <button type="button" className="btn s peq" onClick={() => setModo("cancelar")}>Cancelar</button>
          </span>
        )}
      </div>
      {modo === "refazer" && (
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <div><label className="rotulo">Novo prazo, combinado na reunião</label><input type="date" value={prazo} min={hoje()} onChange={(e) => setPrazo(e.target.value)} /></div>
          <button type="button" className="btn p peq" disabled={!prazo || ocupado} onClick={() => fazer(() => refazerCombinado(c, prazo, por))}>Salvar o novo prazo</button>
          <button type="button" className="btn s peq" onClick={() => setModo("")}>Voltar</button>
        </div>
      )}
      {modo === "cancelar" && (
        <div className="mt">
          <label className="rotulo">Por que sai? (fica no histórico do combinado)</label>
          <textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: a loja resolveu por outro caminho na reunião de hoje" />
          <div className="linha mt" style={{ gap: 8 }}>
            <small>Cancelar este combinado?</small>
            <button type="button" className="btn p peq" disabled={!motivo.trim() || ocupado} onClick={() => fazer(() => cancelarCombinado(c, motivo, por))}>Sim, cancelar</button>
            <button type="button" className="btn s peq" onClick={() => setModo("")}>Voltar</button>
          </div>
        </div>
      )}
      {erro && <small style={{ color: "var(--red)" }}>{erro}</small>}
    </div>
  );
}

export function ParaProximaReuniao({ portalId, proxima, mudou }: { portalId: string; proxima: { titulo: string; data: string } | null; mudou?: () => void }) {
  const { dados, recarregar } = useDados(async () => {
    const { data } = await supabaseBrowser().from("loja_combinados").select("*").eq("portal_id", portalId).eq("status", "aberto").lt("prazo", hoje()).order("prazo");
    return (data ?? []) as Combinado[];
  }, [portalId]);
  const atualizar = () => { recarregar(); mudou?.(); };
  if (!dados) return <div className="card mb mudo">Montando a pauta da próxima reunião…</div>;
  const daLoja = dados.filter((c) => c.quem === "loja");
  const daEquipe = dados.filter((c) => c.quem !== "loja");
  return (
    <div className="card card-borda mb para-reuniao" style={{ ["--c" as string]: dados.length ? "var(--red)" : "var(--line)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}><Icone nome="cal" /> Para a próxima reunião</h3>
        <small className="mudo">{proxima ? `${proxima.titulo} · ${dataHora(proxima.data)}` : "Nenhuma reunião marcada: marque para renegociar"}</small>
      </div>
      {!dados.length ? (
        <p className="mudo" style={{ margin: "8px 0 0" }}>Nenhum combinado vencido. A próxima reunião começa sem nada para renegociar.</p>
      ) : (
        <>
          <p className="ajuda" style={{ margin: "6px 0 0" }}>Os combinados vencidos entram sozinhos aqui. Na reunião, cada um sai pelo encontro: com novo prazo ou cancelado com o motivo.</p>
          {daLoja.length > 0 && <div className="secao" style={{ marginTop: 12 }}>Da loja · {daLoja.length}</div>}
          {daLoja.map((c) => <Linha key={c.id} c={c} mudou={atualizar} />)}
          {daEquipe.length > 0 && <div className="secao" style={{ marginTop: 12 }}>Da equipe · {daEquipe.length} · não conta contra a loja</div>}
          {daEquipe.map((c) => <Linha key={c.id} c={c} mudou={atualizar} />)}
        </>
      )}
    </div>
  );
}
