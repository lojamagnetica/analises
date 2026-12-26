"use client";

// O Plano de Ação do agente, para a Camilla ler, editar e aprovar num lugar só: cada mês com o tema e as tarefas (uma por
// linha) e o mês em que ele começa. Aprovar leva para o Plano Mensal da loja. Usado em Revisar e liberar e na preparação.
import { useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { nomeMes, somarMes } from "@/lib/caixa";
import { hoje } from "@/lib/formato";
import { aplicarPlano, buscarPreparo, mesDeInicio, mesesDoPlano, salvarPreparo, type PlanoAgente } from "@/lib/diagnostico-preparo";
import { planoMontado } from "@/lib/plano-mensal";

export function PlanoParaAprovar({ portalId, loja, aoMudar }: { portalId: string; loja: string; aoMudar: (msg: string) => void }) {
  const { aprova, nome } = useEquipe();
  const { dados, recarregar } = useDados(async () => {
    const [p, montado] = await Promise.all([buscarPreparo(portalId), planoMontado(portalId).catch(() => false)]);
    return { plano: p?.plano ?? null, montado };
  }, [portalId]);
  const [texto, setTexto] = useState<Record<number, { tema?: string; tarefas?: string }>>({});
  const [inicio, setInicio] = useState(mesDeInicio());
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");
  if (!dados) return <Carregando />;
  if (!dados.plano) return <p className="mudo">Esta loja ainda não tem Plano de Ação do agente.</p>;
  const plano = dados.plano;
  const mudou = Object.keys(texto).length > 0;
  const editado = (): PlanoAgente => ({ ...plano, meses: plano.meses.map((m) => ({
    ...m, tema: texto[m.mes]?.tema ?? m.tema,
    tarefas: texto[m.mes]?.tarefas != null ? texto[m.mes].tarefas!.split("\n").map((t) => t.trim()).filter(Boolean) : m.tarefas,
  })) });
  const agir = async (f: () => Promise<string | null>) => {
    setMsg(""); setOcupado(true);
    try { const r = await f(); if (r) { setTexto({}); setMsg(r); recarregar(); aoMudar(r); } } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  const daqui = hoje().slice(0, 7);
  return (
    <div data-plano-aprovar>
      <div className="grade g2" style={{ gap: 10 }}>
        {mesesDoPlano(plano, inicio).map((m) => {
          const tarefas = texto[m.mes]?.tarefas ?? m.tarefas.join("\n");
          return (
            <div key={m.mes} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
              <b>{nomeMes(m.quando)}</b>
              <input type="text" aria-label={`Tema de ${nomeMes(m.quando)}`} value={texto[m.mes]?.tema ?? m.tema} onChange={(e) => setTexto({ ...texto, [m.mes]: { ...texto[m.mes], tema: e.target.value } })} />
              <textarea aria-label={`Tarefas de ${nomeMes(m.quando)}`} rows={Math.min(16, tarefas.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 58)), 1))} value={tarefas}
                onChange={(e) => setTexto({ ...texto, [m.mes]: { ...texto[m.mes], tarefas: e.target.value } })} />
            </div>
          );
        })}
      </div>
      <p className="ajuda" style={{ margin: "6px 0" }}>Uma tarefa por linha. Apague a linha para tirar a tarefa.</p>
      {plano.aplicado_em && <p className="ajuda" style={{ margin: "6px 0" }}>✓ Já está no Plano Mensal, a partir de {nomeMes(plano.aplicado_mes ?? inicio)}. Aprovar de novo leva só as tarefas que ainda não estão lá.</p>}
      <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {aprova && <>
          <label className="linha" style={{ gap: 8, alignItems: "center" }}>Começa em
            <select value={inicio} style={{ width: "auto", margin: 0 }} onChange={(e) => setInicio(e.target.value)}>
              {[0, 1, 2, 3].map((n) => somarMes(daqui, n)).map((m) => <option key={m} value={m}>{nomeMes(m)}</option>)}
            </select>
          </label>
          <button type="button" className="btn p peq" disabled={ocupado} onClick={() => agir(async () => {
            const onde = dados.montado ? "A loja passa a ver." : "A loja vê quando o Plano Mensal dela for liberado.";
            if (!(await confirmar(`Aprovar o Plano de Ação de ${loja}? As tarefas entram no Plano Mensal a partir de ${nomeMes(inicio)}. ${onde}`, "Sim, aprovar"))) return null;
            const n = await aplicarPlano(portalId, editado(), inicio, nome);
            return `Aprovado ✓ ${n} ${n === 1 ? "tarefa entrou" : "tarefas entraram"} no Plano Mensal de ${loja}. ${onde}`;
          })}>{ocupado ? "Salvando…" : "Aprovar plano"}</button>
        </>}
        {mudou && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => agir(async () => { await salvarPreparo(portalId, { plano: editado() }); return "Edição salva ✓ O plano continua esperando a sua aprovação."; })}>Só salvar a edição</button>}
      </div>
      {msg && <div className={`aviso mt${msg.includes("✓") ? " ok" : ""}`}>{msg}</div>}
    </div>
  );
}
