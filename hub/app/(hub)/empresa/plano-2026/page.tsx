"use client";

import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { AtividadeRecente } from "@/components/AtividadeRecente";
import { MESES_ABREV, dia, diasAte } from "@/lib/formato";
import {
  buscarAcompanhamento, mesDe, momentoContrato, salvarGeral, salvarPlanoLoja, semValores, situacaoMarco,
  type LinhaPlano, type Marco,
} from "@/lib/acompanhamento";
import { exibirLoja } from "@/lib/nome-loja";

const ABAS = ["Por loja", "Dores e desejos", "O que o contrato promete", "Rotina e decisões"] as const;
const SELO_MARCO = { feito: ["feito", "feito"], atrasado: ["erro", "atrasado"], semana: ["alerta", "esta semana"], adiante: ["espera", ""] } as const;
const nomeMes = (m: string) => m === "sem data" ? "Sem data de fim" : `${MESES_ABREV[Number(m.slice(5)) - 1]}/${m.slice(0, 4)}`;

export default function Plano2026() {
  const { aprova } = useEquipe();
  const { dados, recarregar } = useDados(buscarAcompanhamento, []);
  const [aba, setAba] = useState<(typeof ABAS)[number]>("Por loja");
  const [filtro, setFiltro] = useState<"todas" | "atrasadas" | "60">("todas");
  // Os valores em R$ ficam escondidos até um clique, como no Painel da empresa.
  const [ver, setVer] = useState(false);
  if (!dados) return <Carregando />;
  const txt = (t: string | null | undefined) => (ver ? t ?? "" : semValores(t));

  const { lojas, geral } = dados;
  const marcos = lojas.flatMap((l) => (l.p?.marcos ?? []).map((m) => ({ l, m, s: situacaoMarco(m) })));
  const atrasados = marcos.filter((x) => x.s === "atrasado");
  const semana = marcos.filter((x) => x.s === "semana");
  const em60 = lojas.filter((l) => l.fim && diasAte(l.fim) <= 60);
  const semPlano = lojas.filter((l) => !l.p);
  const visiveis = lojas.filter((l) =>
    filtro === "atrasadas" ? (l.p?.marcos ?? []).some((m) => situacaoMarco(m) === "atrasado")
      : filtro === "60" ? l.fim && diasAte(l.fim) <= 60 : true);
  const meses = [...new Set(visiveis.map((l) => mesDe(l.fim)))];

  return (
    <>
      <Titulo titulo="Entregas" sub="Plano de acompanhamento 2026. Para cada mentorada: a dor, o desejo nas palavras dela, a entrega que garante o resultado e os marcos até o fim do contrato." />
      <div className="linha mb" style={{ justifyContent: "flex-end" }}>
        <button className="btn s peq" onClick={() => setVer(!ver)}>{ver ? "Ocultar os valores" : "Mostrar os valores"}</button>
      </div>

      <div className="grade g4 mb">
        <button className="card card-borda kpi" style={{ ["--c" as string]: "var(--red)", textAlign: "left", cursor: "pointer" }} onClick={() => { setAba("Por loja"); setFiltro("atrasadas"); }}>
          <small>Marcos atrasados</small><b>{atrasados.length}</b>
        </button>
        <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--orange)" }}>
          <small>Marcos desta semana</small><b>{semana.length}</b>
        </div>
        <button className="card card-borda kpi" style={{ ["--c" as string]: "var(--blue)", textAlign: "left", cursor: "pointer" }} onClick={() => { setAba("Por loja"); setFiltro("60"); }}>
          <small>Contratos que acabam em 60 dias</small><b>{em60.length}</b>
        </button>
        <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--purple)" }}>
          <small>Lojas no plano</small><b>{lojas.length - semPlano.length} de {lojas.length}</b>
        </div>
      </div>

      {(geral.resumo?.length ?? 0) > 0 && (
        <div className="card mb">
          <h2>Resumo</h2>
          {geral.resumo!.map((r, i) => <p key={i} style={{ margin: "6px 0" }}>{txt(r)}</p>)}
          {semana.length > 0 && (
            <>
              <p style={{ margin: "12px 0 4px" }}><b>Marcos desta semana</b></p>
              {semana.map(({ l, m }) => (
                <div key={m.id} className="linha entre"><span><b>{exibirLoja(l.loja.loja)}</b> · {txt(m.texto)}</span><small className="mudo">{dia(m.data)}</small></div>
              ))}
            </>
          )}
        </div>
      )}

      <div className="chips mb">
        {ABAS.map((a) => <button key={a} className={`chip ${aba === a ? "escolhido" : ""}`} onClick={() => setAba(a)}>{a}</button>)}
      </div>

      {aba === "Por loja" && (
        <>
          <div className="chips mb">
            <button className={`chip ${filtro === "todas" ? "escolhido" : ""}`} onClick={() => setFiltro("todas")}>Todas</button>
            <button className={`chip ${filtro === "atrasadas" ? "escolhido" : ""}`} onClick={() => setFiltro("atrasadas")}>Com marco atrasado</button>
            <button className={`chip ${filtro === "60" ? "escolhido" : ""}`} onClick={() => setFiltro("60")}>Acabam em 60 dias</button>
          </div>
          {visiveis.length === 0 && <p className="mudo">Nenhuma loja neste filtro.</p>}
          {meses.map((m) => (
            <div key={m} style={{ marginBottom: 20 }}>
              <p className="secao">Acabam em {nomeMes(m)}</p>
              <div className="grade g2">
                {visiveis.filter((l) => mesDe(l.fim) === m).map((l) => <CartaoLoja key={l.loja.id} l={l} txt={txt} salvo={recarregar} />)}
              </div>
            </div>
          ))}
        </>
      )}

      {aba === "Dores e desejos" && (
        <div className="grade g2">
          <div className="card">
            <h2>Dores, da mais comum à menos comum</h2>
            {(geral.dores ?? []).map((d, i) => (
              <div key={i} className="mb">
                <div className="linha entre"><b>{d.dor}</b><span className="selo espera">{d.lojas} lojas</span></div>
                <small className="mudo">{txt(d.exemplos)}</small>
              </div>
            ))}
          </div>
          <div className="card">
            <h2>Desejos, do mais comum ao menos comum</h2>
            {(geral.desejos ?? []).map((d, i) => (
              <div key={i} className="mb">
                <div className="linha entre"><b>{d.desejo}</b><span className="selo espera">{d.lojas} lojas</span></div>
                <small className="mudo">{d.voz}</small>
              </div>
            ))}
          </div>
        </div>
      )}

      {aba === "O que o contrato promete" && geral.contrato && (
        <div className="card">
          <p style={{ marginTop: 0 }}>{geral.contrato.intro}</p>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr>{geral.contrato.colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{geral.contrato.linhas.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{j === 0 ? <b>{c}</b> : c}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p>{geral.contrato.consultorias}</p>
          <div className="aviso">{geral.contrato.alerta}</div>
        </div>
      )}

      {aba === "Rotina e decisões" && (
        <div className="grade g2">
          <div className="card">
            <h2>Rotina que garante a satisfação</h2>
            {(geral.rotina ?? []).map((r, i) => <p key={i} style={{ margin: "6px 0" }}>{r}</p>)}
          </div>
          <div className="card">
            <h2>Para você decidir</h2>
            {(geral.decisoes ?? []).map((d) => (
              <label key={d.id} className="linha" style={{ gap: 8, alignItems: "flex-start", padding: "4px 0" }}>
                <input type="checkbox" checked={d.feito} onChange={async () => {
                  await salvarGeral({ ...geral, decisoes: geral.decisoes!.map((x) => x.id === d.id ? { ...x, feito: !x.feito } : x) });
                  recarregar();
                }} />
                <span style={{ textDecoration: d.feito ? "line-through" : undefined }}>{d.texto}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {geral.fonte && <p className="mudo" style={{ marginTop: 16 }}><small>Montado a partir do <a href={geral.fonte} target="_blank" rel="noreferrer">Plano de ação por mentorada</a> (14/12/2026).</small></p>}
      {/* O movimento da equipe no Hub (vinha do Painel da empresa): só a Camilla vê. */}
      {aprova && <AtividadeRecente />}
    </>
  );
}

function CartaoLoja({ l, txt, salvo }: { l: LinhaPlano; txt: (t: string | null | undefined) => string; salvo: () => void }) {
  const [editando, setEditando] = useState(false);
  const [rasc, setRasc] = useState({ dor: "", desejo: "", entrega: "", marcos: [] as Marco[] });
  const [salvando, setSalvando] = useState(false);
  const momento = momentoContrato(l.fim);
  const d = l.fim ? diasAte(l.fim) : null;

  async function marcar(m: Marco) {
    await salvarPlanoLoja(l.loja.id, { marcos: (l.p?.marcos ?? []).map((x) => x.id === m.id ? { ...x, feito: !x.feito } : x) });
    salvo();
  }
  function abrir() {
    setRasc({ dor: l.p?.dor ?? "", desejo: l.p?.desejo ?? "", entrega: l.p?.entrega ?? "", marcos: l.p?.marcos ?? [] });
    setEditando(true);
  }
  async function salvar() {
    setSalvando(true);
    try {
      const marcos = rasc.marcos.filter((m) => m.texto.trim())
        .sort((a, b) => (a.data ?? "9999").localeCompare(b.data ?? "9999"));
      await salvarPlanoLoja(l.loja.id, { dor: rasc.dor, desejo: rasc.desejo, entrega: rasc.entrega, marcos });
      setEditando(false);
      salvo();
    } finally { setSalvando(false); }
  }
  const mudarMarco = (id: string, campo: Partial<Marco>) => setRasc({ ...rasc, marcos: rasc.marcos.map((m) => m.id === id ? { ...m, ...campo } : m) });

  return (
    <div className="card card-borda" style={{ ["--c" as string]: momento ? (momento.classe === "erro" ? "var(--red)" : "var(--orange)") : "var(--line)" }}>
      <div className="linha entre" style={{ alignItems: "flex-start" }}>
        <div>
          <Link href={`/equipe/portal?id=${l.loja.id}#ficha`}><b>{exibirLoja(l.loja.loja)}</b></Link>
          <div><small className="mudo">{l.plano || "Sem plano"} · fim {dia(l.fim)}{d !== null && d >= 0 ? ` (em ${d} dias)` : ""}</small></div>
        </div>
        {momento && <span className={`selo ${momento.classe}`}>{momento.rotulo}</span>}
      </div>

      {!editando && (
        <>
          {!l.p && <p className="mudo">Ainda sem plano para esta loja.</p>}
          {l.p && (
            <>
              <p style={{ margin: "10px 0 4px" }}><small className="mudo">Dor</small><br />{txt(l.p.dor)}</p>
              <p style={{ margin: "4px 0" }}><small className="mudo">Desejo dela</small><br />{txt(l.p.desejo)}</p>
              <p style={{ margin: "4px 0 10px" }}><small className="mudo">Entrega que garante</small><br /><b>{txt(l.p.entrega)}</b></p>
              {l.p.marcos.map((m) => {
                const [classe, rotulo] = SELO_MARCO[situacaoMarco(m)];
                return (
                  <label key={m.id} className="linha entre" style={{ gap: 8, alignItems: "flex-start", padding: "3px 0" }}>
                    <span className="linha" style={{ gap: 8, alignItems: "flex-start" }}>
                      <input type="checkbox" checked={m.feito} onChange={() => marcar(m)} />
                      <span style={{ textDecoration: m.feito ? "line-through" : undefined }}>
                        {m.quando && <b>{m.quando}: </b>}{txt(m.texto)}
                      </span>
                    </span>
                    {rotulo && <span className={`selo ${classe}`}>{rotulo}</span>}
                  </label>
                );
              })}
            </>
          )}
          <p style={{ marginBottom: 0 }}><button className="btn s peq" onClick={abrir}>{l.p ? "Editar" : "Montar o plano"}</button></p>
        </>
      )}

      {editando && (
        <div style={{ marginTop: 10 }}>
          <label><small>Dor</small><textarea value={rasc.dor} onChange={(e) => setRasc({ ...rasc, dor: e.target.value })} style={{ minHeight: 50 }} /></label>
          <label><small>Desejo dela (nas palavras dela)</small><textarea value={rasc.desejo} onChange={(e) => setRasc({ ...rasc, desejo: e.target.value })} style={{ minHeight: 50 }} /></label>
          <label><small>Entrega que garante</small><textarea value={rasc.entrega} onChange={(e) => setRasc({ ...rasc, entrega: e.target.value })} style={{ minHeight: 50 }} /></label>
          <p style={{ margin: "8px 0 4px" }}><small>Marcos</small></p>
          {rasc.marcos.map((m) => (
            <div key={m.id} className="linha" style={{ gap: 6, marginBottom: 6 }}>
              <input type="date" value={m.data ?? ""} onChange={(e) => { const v = e.target.value || null; mudarMarco(m.id, { data: v, quando: v ? `${v.slice(8, 10)}/${v.slice(5, 7)}` : "" }); }} style={{ width: 150 }} />
              <input type="text" value={m.texto} onChange={(e) => mudarMarco(m.id, { texto: e.target.value })} style={{ flex: 1 }} />
              <button className="btn s peq" title="Tirar o marco" onClick={async () => { if ((await confirmar("Tirar este marco?"))) setRasc({ ...rasc, marcos: rasc.marcos.filter((x) => x.id !== m.id) }); }}>✕</button>
            </div>
          ))}
          <button className="btn s peq" onClick={() => setRasc({ ...rasc, marcos: [...rasc.marcos, { id: Math.random().toString(36).slice(2, 10), data: null, quando: "", texto: "", feito: false }] })}>+ Marco</button>
          <div className="linha" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn p peq" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : "Salvar"}</button>
            <button className="btn s peq" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
