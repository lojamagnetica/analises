"use client";

import { useState } from "react";
import { SITUACOES, chaveSituacao, type Campo, type Respostas, type Situacao } from "@/lib/conteudo";
import { escreverBR, formatoBR, leituraProvavel } from "@/lib/numero-br";

/** Um campo da etapa. Os dados (números, relatório) têm as 3 opções: tenho, estimativa, ainda não tenho. */
export function CampoEtapa({ c, r, padrao }: { c: Campo; r: Respostas; padrao: string }) {
  const [st, setSt] = useState<Situacao>((r[chaveSituacao(c.id)] as Situacao) || "tenho");
  const valor = typeof r[c.id] === "string" ? (r[c.id] as string) : padrao;
  const lista = Array.isArray(r[c.id]) ? (r[c.id] as string[]) : [];
  const fora = st === "nao_tenho";
  return (
    <div style={{ marginBottom: 6 }}>
      <label className="rotulo" htmlFor={c.id}>{c.rotulo}</label>
      {c.tipo === "textarea" ? (
        <textarea id={c.id} name={c.id} defaultValue={valor} disabled={fora} />
      ) : c.tipo === "opcao" ? (
        <select id={c.id} name={c.id} defaultValue={valor} disabled={fora}>
          <option value="">Escolha…</option>
          {c.opcoes!.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : c.tipo === "multi" ? (
        c.opcoes!.map((o) => (
          <label key={o} className="marcar">
            <input type="checkbox" name={c.id} value={o} defaultChecked={lista.includes(o)} disabled={fora} />
            <span>{o}</span>
          </label>
        ))
      ) : (
        c.tipo === "numero" ? <CampoNumero id={c.id} valor={valor} fora={fora} /> : <input id={c.id} name={c.id} type="text" defaultValue={valor} disabled={fora} />
      )}
      {c.ajuda && <div className="ajuda">{c.ajuda}</div>}
      {c.dado && (
        <div className="linha" style={{ gap: 6, marginTop: 6 }} role="radiogroup" aria-label={`Situação: ${c.rotulo}`}>
          <input type="hidden" name={chaveSituacao(c.id)} value={st} />
          {SITUACOES.map((s) => (
            <button key={s.valor} type="button" className="chip" aria-pressed={st === s.valor} onClick={() => setSt(s.valor)}
              style={st === s.valor ? { background: "var(--ink)", color: "var(--card)", borderColor: "var(--ink)", fontSize: "var(--fs-apoio)" } : { fontSize: "var(--fs-apoio)" }}>
              {s.rotulo}
            </button>
          ))}
        </div>
      )}
      {fora && <div className="ajuda">Sem problema: isso vira uma tarefa no seu Plano e você completa quando tiver.</div>}
    </div>
  );
}


/** Número no formato brasileiro (ponto no milhar, vírgula nos centavos). Fora do formato, a tela pede confirmação:
 *  o Hub não adivinha se "416.59494" é 416 mil ou 416 reais. */
function CampoNumero({ id, valor, fora }: { id: string; valor: string; fora: boolean }) {
  const [v, setV] = useState(valor);
  const [conferir, setConferir] = useState(!formatoBR(valor));
  const lido = leituraProvavel(v);
  return (
    <>
      <input id={id} name={id} type="text" inputMode="decimal" value={v} disabled={fora} placeholder="Ex.: 392.566,94"
        onChange={(e) => { setV(e.target.value); if (formatoBR(e.target.value)) setConferir(false); }}
        onBlur={() => setConferir(!formatoBR(v))} aria-invalid={conferir || undefined} />
      {conferir && !fora && (
        <div className="aviso" role="alert" style={{ marginTop: 6 }}>
          Não deu para ler <b>{v}</b> com certeza. Escreva com ponto no milhar e vírgula nos centavos (ex.: 416.594,94).
          {lido != null && (
            <div className="linha" style={{ gap: 6, marginTop: 6 }}>
              <button type="button" className="btn s peq" onClick={() => { setV(escreverBR(lido)); setConferir(false); }}>Está certo: {escreverBR(lido)}</button>
              <button type="button" className="btn s peq" onClick={() => document.getElementById(id)?.focus()}>Vou corrigir</button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
