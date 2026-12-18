"use client";

// O Plano de acompanhamento 2026 em formato de planilha: uma linha por loja, uma coluna por mês.
// Fica no Painel da empresa. Clicar na dor, no desejo ou na entrega edita; a caixinha marca o marco como feito.
import Link from "next/link";
import { useState } from "react";
import { MESES_ABREV, dia, diasAte, hoje } from "@/lib/formato";
import { salvarPlanoLoja, semValores, situacaoMarco, type LinhaPlano, type Marco } from "@/lib/acompanhamento";
import { exibirLoja } from "@/lib/nome-loja";

type Coluna = "loja" | "fim";
type Campo = "dor" | "desejo" | "entrega";
const COR = { feito: "var(--status-ok)", atrasado: "var(--status-urgente)", semana: "var(--status-atencao)", adiante: "var(--borda)" } as const;
const nomeMes = (m: string) => `${MESES_ABREV[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`;

export function PlanoTabela({ lojas, ver, salvo }: { lojas: LinhaPlano[]; ver: boolean; salvo: () => void }) {
  const [filtro, setFiltro] = useState<"todas" | "atrasadas" | "60">("todas");
  const [ordem, setOrdem] = useState<{ c: Coluna; d: 1 | -1 }>({ c: "fim", d: 1 });
  const [editando, setEditando] = useState<{ id: string; campo: Campo; valor: string } | null>(null);
  const txt = (t: string | null | undefined) => (ver ? t ?? "" : semValores(t));

  // Meses: do mês atual até o último mês com marco ou fim de contrato.
  const inicio = hoje().slice(0, 7);
  const ultimos = lojas.flatMap((l) => [l.fim, ...(l.p?.marcos ?? []).map((m) => m.data)]).filter(Boolean).map((d) => d!.slice(0, 7));
  const fimMeses = ultimos.reduce((a, b) => (b > a ? b : a), inicio);
  const meses: string[] = [];
  for (let m = inicio; m <= fimMeses && meses.length < 12; ) {
    meses.push(m);
    const [a, mm] = m.split("-").map(Number);
    m = mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, "0")}`;
  }
  // Marco sem data ou de mês que já passou: entra na coluna do primeiro mês (se atrasado) ou em "Depois".
  const colunaDo = (m: Marco) => !m.data ? "depois" : m.data.slice(0, 7) < inicio ? inicio : m.data.slice(0, 7);

  const visiveis = lojas
    .filter((l) => filtro === "atrasadas" ? (l.p?.marcos ?? []).some((m) => situacaoMarco(m) === "atrasado")
      : filtro === "60" ? !!l.fim && diasAte(l.fim) <= 60 : true)
    .sort((a, b) => ordem.c === "loja" ? a.loja.loja.localeCompare(b.loja.loja) * ordem.d
      : (a.fim ?? "9999").localeCompare(b.fim ?? "9999") * ordem.d);

  const ordenar = (c: Coluna) => setOrdem((o) => ({ c, d: o.c === c ? (o.d === 1 ? -1 : 1) : 1 }));
  const seta = (c: Coluna) => (ordem.c === c ? (ordem.d === 1 ? " ▲" : " ▼") : "");

  async function marcar(l: LinhaPlano, m: Marco) {
    await salvarPlanoLoja(l.loja.id, { marcos: (l.p?.marcos ?? []).map((x) => x.id === m.id ? { ...x, feito: !x.feito } : x) });
    salvo();
  }
  async function salvarCampo() {
    if (!editando) return;
    const e = editando;
    setEditando(null);
    await salvarPlanoLoja(e.id, { [e.campo]: e.valor });
    salvo();
  }

  function baixar() {
    const cab = ["Loja", "Plano", "Fim do contrato", "Dias que faltam", "Dor", "Desejo", "Entrega que garante", ...meses.map(nomeMes), "Depois"];
    const linhas = visiveis.map((l) => {
      const ms = l.p?.marcos ?? [];
      const porMes = (c: string) => ms.filter((m) => colunaDo(m) === c).map((m) => `${m.feito ? "[feito] " : situacaoMarco(m) === "atrasado" ? "[atrasado] " : ""}${m.quando ? m.quando + ": " : ""}${m.texto}`).join(" | ");
      return [l.loja.loja, l.plano, dia(l.fim), l.fim ? String(diasAte(l.fim)) : "", txt(l.p?.dor), txt(l.p?.desejo), txt(l.p?.entrega), ...meses.map(porMes), porMes("depois")];
    });
    const csv = [cab, ...linhas].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `plano-acompanhamento-${hoje()}.csv`;
    a.click();
  }

  const celula = (l: LinhaPlano, campo: Campo) => {
    const valor = l.p?.[campo] ?? "";
    if (editando?.id === l.loja.id && editando.campo === campo) {
      return (
        <textarea autoFocus value={editando.valor} style={{ minHeight: 70, fontSize: "var(--fs-apoio)" }}
          onChange={(e) => setEditando({ ...editando, valor: e.target.value })}
          onBlur={salvarCampo}
          onKeyDown={(e) => { if (e.key === "Escape") setEditando(null); }} />
      );
    }
    return (
      <div className="plano-cel" title={`${valor}\n\nClique para editar`} onClick={() => setEditando({ id: l.loja.id, campo, valor })}>
        {txt(valor) || <span className="mudo">—</span>}
      </div>
    );
  };

  return (
    <div className="card mb">
      <div className="linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
        <h2 style={{ margin: 0 }}>Plano de acompanhamento 2026</h2>
        <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
          <div className="chips">
            <button className={`chip ${filtro === "todas" ? "escolhido" : ""}`} onClick={() => setFiltro("todas")}>Todas ({lojas.length})</button>
            <button className={`chip ${filtro === "atrasadas" ? "escolhido" : ""}`} onClick={() => setFiltro("atrasadas")}>Com marco atrasado</button>
            <button className={`chip ${filtro === "60" ? "escolhido" : ""}`} onClick={() => setFiltro("60")}>Acabam em 60 dias</button>
          </div>
          <button className="btn s peq" onClick={baixar}>Baixar planilha</button>
          <Link className="btn s peq" href="/empresa/plano-2026">Abrir o plano completo</Link>
        </div>
      </div>
      <p className="mudo" style={{ margin: "6px 0 10px" }}>
        <small>
          <span className="plano-ponto" style={{ background: COR.atrasado }} /> atrasado
          <span className="plano-ponto" style={{ background: COR.semana, marginLeft: 12 }} /> esta semana
          <span className="plano-ponto" style={{ background: COR.feito, marginLeft: 12 }} /> feito
          · Clique na dor, no desejo ou na entrega para editar.
        </small>
      </p>
      <div className="plano-tabela-wrap">
        <table className="plano-tabela">
          <thead>
            <tr>
              <th className="fixa" onClick={() => ordenar("loja")}>Loja{seta("loja")}</th>
              <th onClick={() => ordenar("fim")}>Fim{seta("fim")}</th>
              <th>Dor</th>
              <th>Desejo</th>
              <th>Entrega que garante</th>
              {meses.map((m) => <th key={m}>{nomeMes(m)}</th>)}
              <th>Depois</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l) => {
              const d = l.fim ? diasAte(l.fim) : null;
              const ms = l.p?.marcos ?? [];
              return (
                <tr key={l.loja.id}>
                  <td className="fixa">
                    <Link href={`/equipe/portal?id=${l.loja.id}#ficha`}><b>{exibirLoja(l.loja.loja)}</b></Link>
                    <div><small className="mudo">{l.plano || "Sem plano"}</small></div>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {dia(l.fim)}
                    {d !== null && <div><span className={`selo ${d < 0 || d <= 30 ? "erro" : d <= 60 ? "alerta" : "espera"}`}>{d < 0 ? "venceu" : `${d} dias`}</span></div>}
                  </td>
                  <td>{celula(l, "dor")}</td>
                  <td>{celula(l, "desejo")}</td>
                  <td>{celula(l, "entrega")}</td>
                  {[...meses, "depois"].map((c) => (
                    <td key={c}>
                      {ms.filter((m) => colunaDo(m) === c).map((m) => {
                        const s = situacaoMarco(m);
                        return (
                          <label key={m.id} className="plano-marco" style={{ borderLeftColor: COR[s] }} title={`${m.data ? dia(m.data) + " · " : ""}${m.texto}`}>
                            <input type="checkbox" checked={m.feito} onChange={() => marcar(l, m)} />
                            <span className="plano-marco-txt" style={{ textDecoration: m.feito ? "line-through" : undefined }}>
                              {m.quando && /\d/.test(m.quando) && <b>{m.quando} </b>}{txt(m.texto)}
                            </span>
                          </label>
                        );
                      })}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
