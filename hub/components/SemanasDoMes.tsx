"use client";

// O mês dividido em semanas (método da Camilla): o sistema prepara o rascunho a partir dos 3 blocos, a Camilla
// edita e libera. A loja só vê depois de liberado; liberado, cada semana vira item do Plano Mensal (Sua semana).
import { useState } from "react";
import { avisar, confirmar } from "@/components/Confirmar";
import type { BaseDoMes } from "@/lib/plano-base";
import { ACOES_SEMANA, liberarSemanas, proporSemanas, salvarRascunhoSemanas, type AcaoSemana, type SemanaMetodo } from "@/lib/plano-semanas";

const dm = (d: string) => d.slice(5).split("-").reverse().join("/");
const COR: Record<AcaoSemana, string> = { CAMPANHA: "alerta", PARADO: "espera", NOVIDADE: "feito", "VENDA/CARTEIRA": "andamento" };

export function SemanasDoMes({ base, mes, loja, portalId, equipe, soLeitura, quem, aoMudar }: {
  base: BaseDoMes; mes: string; loja: string; portalId: string; equipe: boolean; soLeitura: boolean; quem: string; aoMudar: () => void;
}) {
  const salvo = base.semanas;
  const [ed, setEd] = useState<SemanaMetodo[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const lista = ed ?? salvo?.semanas ?? null;
  const liberada = !!salvo?.liberada_em;
  const mudouDepois = liberada && !!salvo?.editado_em && salvo.editado_em > (salvo.liberada_em ?? "");
  const fazer = async (f: () => Promise<unknown>) => { setOcupado(true); try { await f(); setEd(null); aoMudar(); } catch (e) { avisar((e as Error).message); } finally { setOcupado(false); } };
  const proposta = () => proporSemanas(mes, {
    campanhas: base.campanhasDoMes, parados: base.estoque?.parados?.porCategoria ?? [], novidades: base.novidades, campeoes: base.categorias,
  });

  // A loja: só o que foi liberado.
  if (!equipe) {
    if (!liberada || !salvo) return null;
    return (
      <div className="card mb">
        <b>As semanas do mês</b>
        {salvo.semanas.map((s) => (
          <div key={s.n} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
            <div className="linha" style={{ gap: 8 }}><b>Semana {s.n}</b> <small className="mudo">{dm(s.de)} a {dm(s.ate)}</small> <span className={`selo ${COR[s.acao]}`}>{s.acao}</span></div>
            <div>{s.foco}</div>
            {s.categorias.length > 0 && <small className="mudo">Categorias: {s.categorias.join(", ")}</small>}
          </div>
        ))}
      </div>
    );
  }

  const muda = (i: number, x: Partial<SemanaMetodo>) => setEd((lista ?? []).map((s, j) => (j === i ? { ...s, ...x } : s)));
  return (
    <div className="card mb">
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <b>As semanas do mês{loja ? ` · ${loja}` : ""}</b>
        {!lista ? <span className="selo espera">ainda não preparadas</span>
          : !liberada ? <span className="selo espera">rascunho · a loja ainda não vê</span>
          : mudouDepois || ed ? <span className="selo alerta">editado depois de liberar · libere de novo</span>
          : <span className="selo feito">liberado em {dm(salvo!.liberada_em!.slice(0, 10))}</span>}
      </div>
      <p className="ajuda" style={{ margin: "4px 0 8px" }}>O sistema prepara a partir do ano passado, da meta e do estoque de hoje. Edite o que quiser; nada chega à loja antes de liberar.</p>
      {!lista ? (
        !soLeitura && <button type="button" className="btn p peq" disabled={ocupado} onClick={() => fazer(() => salvarRascunhoSemanas(portalId, mes, loja, proposta()))}>Preparar as semanas</button>
      ) : (
        <>
          {lista.map((s, i) => (
            <div key={s.n} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
              <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
                <b>Semana {s.n}</b> <small className="mudo">{dm(s.de)} a {dm(s.ate)}</small>
                <select value={s.acao} disabled={soLeitura} aria-label={`Ação da semana ${s.n}`} onChange={(e) => muda(i, { acao: e.target.value as AcaoSemana })}>
                  {ACOES_SEMANA.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <input className="mt" value={s.foco} disabled={soLeitura} aria-label={`Foco da semana ${s.n}`} onChange={(e) => muda(i, { foco: e.target.value })} />
              <input className="mt" value={s.categorias.join(", ")} disabled={soLeitura} aria-label={`Categorias da semana ${s.n}`} placeholder="Categorias alvo, separadas por vírgula"
                onChange={(e) => muda(i, { categorias: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
            </div>
          ))}
          {!soLeitura && (
            <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}>
              {ed && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => fazer(() => salvarRascunhoSemanas(portalId, mes, loja, ed))}>Salvar o rascunho</button>}
              <button type="button" className="btn p peq" disabled={ocupado} onClick={() => fazer(async () => {
                if (ed) await salvarRascunhoSemanas(portalId, mes, loja, ed);
                await liberarSemanas(portalId, mes, loja, quem);
              })}>{liberada ? "Liberar de novo" : "Liberar para a loja"}</button>
              <button type="button" className="btn s peq" disabled={ocupado} onClick={async () => {
                if (!(await confirmar("Refazer a proposta do sistema? As edições deste rascunho saem.", "Sim, refazer"))) return;
                fazer(() => salvarRascunhoSemanas(portalId, mes, loja, proposta()));
              }}>Refazer a proposta</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
