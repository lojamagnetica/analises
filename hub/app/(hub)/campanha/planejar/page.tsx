"use client";

// Planejador de campanha (Vendas): Dia D, antecipação e janela da oferta. O Hub monta a régua e o quadro dos dias
// e salva como campanha em rascunho; a Camilla revisa em "Para revisar" e libera, e ela vira a "Sua campanha".
import { liberarOperacional } from "@/lib/liberacoes";
import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FASES_CICLO, MODELOS } from "@/lib/campanhas-modelo";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe, usePortal } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  FASES, FORMATOS_DIA, TIPOS, avisos, buscarPlanejadas, diaDaSemana, diaDoQuadro, diasDaAntecipacao, excluirPlanejada,
  planoDoModelo, planoVazio, regua, salvarPlanejada, somar, sugestaoFases, type Plano, type Planejada,
} from "@/lib/planejador";

const COR_FASE = ["var(--acento-suave)", "var(--acento)", "var(--acento-degrade-ate)"];
const TEXTO_FASE = ["var(--texto-forte)", "var(--sobre-acento)", "var(--sobre-acento)"];

function Opcoes({ valor, opcoes, mudar, outro, min, max }: { valor: number; opcoes: [number, string][]; mudar: (n: number) => void; outro: string; min: number; max: number }) {
  const livre = !opcoes.some(([n]) => n === valor);
  return (
    <div className="chips" style={{ alignItems: "center" }}>
      {opcoes.map(([n, r]) => <button key={n} type="button" className={`chip ${valor === n ? "escolhido" : ""}`} aria-pressed={valor === n} onClick={() => mudar(n)}>{r}</button>)}
      <label className="linha" style={{ gap: 6 }}><span className="mudo">{outro}</span>
        <input type="number" min={min} max={max} value={livre ? valor : ""} placeholder="dias" style={{ width: 76 }}
          onChange={(e) => { const n = Number(e.target.value); if (n >= min && n <= max) mudar(n); }} /></label>
    </div>
  );
}

export default function Planejador() {
  const { portal, equipe } = usePortal();
  const { monta } = useEquipe();
  const { dados: lista, recarregar } = useDados(() => buscarPlanejadas(portal.id), [portal.id]);
  const [id, setId] = useState<string | null>(null);
  const [p, setP] = useState<Plano | null>(null);
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");

  // Abre a campanha do link (?id=) ou uma nova, com o nome e o mês que vieram do Calendário anual de Ações estratégicas (?nome=&mes=).
  useEffect(() => {
    if (!lista || p) return;
    const q = new URLSearchParams(window.location.search);
    const c = lista.find((x) => x.id === q.get("id"));
    if (c) { abrir(c); return; }
    // Campanha-modelo do calendário (?modelo=&ano=): já vem no ciclo de 15 dias.
    const mod = MODELOS.find((x) => x.id === q.get("modelo"));
    if (mod) { setP(planoDoModelo(mod, Number(q.get("ano")) || Number(hoje().slice(0, 4)))); return; }
    const mes = q.get("mes");
    const dia = mes && `${mes}-15` > hoje() ? `${mes}-15` : somar(hoje(), 21);
    setP(planoVazio(dia, q.get("nome") ?? ""));
  }, [lista]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lista || !p) return <Carregando />;
  const atual = lista.find((c) => c.id === id) ?? null;
  const travada = !!atual && atual.status === "liberada" && !equipe;
  function abrir(c: Planejada) { setId(c.id); setP({ ...planoVazio(c.inicio, c.nome), ...c.plano } as Plano); setMsg(""); setErro(""); }
  const mudar = (n: Partial<Plano>) => { setP({ ...p, ...n }); setMsg(""); };
  const mudarAntecipacao = (n: number) => mudar({ antecipacao: n, fases: sugestaoFases(n) });
  // Muda uma fase e tira (ou põe) o dia da maior das outras, para a soma seguir igual à antecipação.
  const mudarFase = (f: number, d: number) => {
    const fs = [...p.fases] as [number, number, number];
    if (fs[f] + d < 1) return;
    const outra = [0, 1, 2].filter((k) => k !== f).sort((a, b) => fs[b] - fs[a])[0];
    if (fs[outra] - d < 1) return;
    fs[f] += d; fs[outra] -= d; mudar({ fases: fs });
  };
  const dias = p.diaD ? diasDaAntecipacao(p) : [];
  const mudarDia = (data: string, i: number, fase: 0 | 1 | 2, n: Partial<{ tipo: string; ideia: string; formato: string }>) =>
    mudar({ quadro: { ...p.quadro, [data]: { ...diaDoQuadro(p, data, i, fase), ...n } } });
  const prontos = dias.filter((d) => p.quadro[d.data]?.ideia?.trim()).length;

  const salvar = async () => {
    setErro(""); setMsg("");
    try {
      const novo = await salvarPlanejada(portal.id, id, p);
      setId(novo); await recarregar();
      setMsg(equipe ? "Salvo." : "Salvo. A Camilla revisa e libera; aí ela aparece em Sua campanha.");
    } catch (e) { setErro((e as Error).message); }
  };
  const excluir = async () => {
    if (!id || !(await confirmar(`Excluir a campanha "${p.nome}"? Não dá para desfazer.`))) return;
    try { await excluirPlanejada(id); setId(null); setP(planoVazio(somar(hoje(), 21))); await recarregar(); } catch (e) { setErro((e as Error).message); }
  };
  const liberar = async () => {
    if (!id || !(await confirmar(`Liberar "${p.nome}" para a loja? Ela passa a ver em Sua campanha.`))) return;
    // Trilha de montagem: o Hub confere o checklist (datas, passos, nenhum [colchete] por preencher) e registra quem liberou.
    try { await liberarOperacional("campanha", id); await recarregar(); setMsg("Liberada para a loja."); } catch (e) { setErro((e as Error).message); }
  };

  return (
    <>
      <Titulo titulo="Construir a campanha" voltar={{ href: "/campanha/calendario", rotulo: "Calendário anual de Ações estratégicas" }}
        sub="Escolha o Dia D, quantos dias de antecipação e quanto tempo a oferta fica aberta. A régua e o quadro dos dias aparecem prontos, nas 3 fases da antecipação." />

      <div className="chips mb">
        {lista.map((c) => (
          <button key={c.id} type="button" className={`chip ${c.id === id ? "escolhido" : ""}`} onClick={() => abrir(c)}>
            {c.nome} · {dataCurta(c.inicio)}{c.status === "rascunho" ? " · rascunho" : " · liberada"}
          </button>
        ))}
        <button type="button" className={`chip ${!id ? "escolhido" : ""}`} onClick={() => { setId(null); setP(planoVazio(somar(hoje(), 21))); setMsg(""); }}>+ Nova campanha</button>
      </div>

      {atual?.status === "liberada" && <div className="aviso ok mb">Liberada pela Camilla: está em <Link href="/campanha">Sua campanha</Link>.{travada ? " Para mudar, fale com a Camilla." : ""}</div>}
      {atual?.status === "rascunho" && <div className="ajuda mb">{equipe ? "Rascunho: a loja planejou e espera a sua revisão." : "Rascunho: a Camilla revisa e libera. Até lá você pode mudar ou excluir."}</div>}

      <fieldset disabled={travada} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 16, alignItems: "start" }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Datas da campanha</h3>
            <label className="rotulo">Nome da campanha</label>
            <input type="text" aria-label="Nome da campanha" maxLength={60} value={p.nome} placeholder="Ex.: Chegou o verão" onChange={(e) => mudar({ nome: e.target.value })} />
            <label className="rotulo">A oferta em uma frase</label>
            <input type="text" aria-label="A oferta em uma frase" maxLength={140} value={p.chamada} placeholder="Ex.: a coleção nova com brinde para as primeiras 20" onChange={(e) => mudar({ chamada: e.target.value })} />
            <div className="grade" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><label className="rotulo">Dia D (a oferta abre)</label><input type="date" aria-label="Dia D" value={p.diaD} onChange={(e) => e.target.value && mudar({ diaD: e.target.value })} /></div>
              <div><label className="rotulo">Horário</label><input type="text" aria-label="Horário" maxLength={10} value={p.hora} placeholder="Ex.: 16h" onChange={(e) => mudar({ hora: e.target.value })} /></div>
            </div>
            <label className="rotulo">Antecipação (dias de conteúdo antes do Dia D)</label>
            <Opcoes valor={p.antecipacao} opcoes={[[3, "3 dias"], [7, "1 semana"], [15, "15 dias"]]} mudar={mudarAntecipacao} outro="Outro" min={3} max={30} />
            <label className="rotulo">Janela da oferta (quanto tempo fica aberta)</label>
            <Opcoes valor={p.janela} opcoes={[[1, "24 horas"], [7, "1 semana"], [30, "1 mês"]]} mudar={(n) => mudar({ janela: n })} outro="Outro" min={1} max={60} />
            <label className="rotulo">Dias entre "tudo pronto" e o começo da antecipação</label>
            <input type="number" aria-label="Dias de preparo" min={0} max={14} value={p.preparo} style={{ width: 90 }} onChange={(e) => mudar({ preparo: Math.max(0, Math.min(14, Number(e.target.value) || 0)) })} />
            <label className="rotulo">Dias de cada fase</label>
            {FASES.map((f, k) => (
              <div key={f.nome} className="linha entre" style={{ gap: 8, padding: "4px 0" }}>
                <span className="linha" style={{ gap: 8 }}><i style={{ width: 12, height: 12, background: COR_FASE[k], display: "inline-block", borderRadius: 2 }} /><b>{f.nome}</b> <small className="mudo">{f.ajuda}</small></span>
                <span className="linha" style={{ gap: 4 }}>
                  <button type="button" className="btn s peq" aria-label={`Menos um dia em ${f.nome}`} onClick={() => mudarFase(k, -1)}>−</button>
                  <b style={{ minWidth: 54, textAlign: "center" }}>{p.fases[k]} {p.fases[k] === 1 ? "dia" : "dias"}</b>
                  <button type="button" className="btn s peq" aria-label={`Mais um dia em ${f.nome}`} onClick={() => mudarFase(k, 1)}>+</button>
                </span>
              </div>
            ))}
            <button type="button" className="link-loja" onClick={() => mudar({ fases: sugestaoFases(p.antecipacao) })}>Voltar à sugestão</button>
          </div>

          <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Régua de datas</h3>
              {regua(p).map((r) => (
                <div key={r.o_que} className="linha" style={{ gap: 12, padding: "8px 6px", borderTop: "1px solid var(--line)", background: r.principal ? "var(--accent-soft)" : undefined, alignItems: "baseline" }}>
                  <b style={{ minWidth: 92 }}>{dataCurta(r.data)} <small className="mudo">{diaDaSemana(r.data)}</small></b>
                  <span><b>{r.o_que}</b><br /><small className="mudo">{r.obs}</small></span>
                </div>
              ))}
              {avisos(p, hoje()).map((a) => <div key={a} className="aviso mt">{a}</div>)}
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>A onda da antecipação</h3>
              <div role="img" aria-label="Barras que crescem dia a dia até o Dia D" style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 110 }}>
                {dias.map((d, i) => (
                  <div key={d.data} style={{ flex: 1, minWidth: 0, height: `${Math.round(((i + 1) / dias.length) * 100)}%`, background: COR_FASE[d.fase], color: TEXTO_FASE[d.fase], borderRadius: "2px 2px 0 0", fontSize: "var(--fs-legenda)", textAlign: "center", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>{d.n}</div>
                ))}
                <b style={{ paddingLeft: 8, fontSize: "var(--fs-secao)" }}>D</b>
              </div>
              <small className="mudo">{FASES.map((f, k) => `${f.nome} ${p.fases[k]}`).join(" → ")} → {FASES_CICLO[3]} → {FASES_CICLO[4]}</small>
            </div>
          </div>
        </div>

        <div className="card mt">
          <div className="linha entre"><h3 style={{ margin: 0 }}>Quadro dos dias</h3><b className="mudo">{prontos} de {dias.length} com ideia</b></div>
          <p className="mudo">Cada dia tem 1 conteúdo principal e stories de apoio. O tipo sugerido pode ser trocado.</p>
          {dias.map((d, i) => {
            const x = diaDoQuadro(p, d.data, i, d.fase);
            const ex = TIPOS.flat().find((t) => t.nome === x.tipo)?.ex ?? "";
            return (
              <div key={d.data} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                <b style={{ fontSize: "var(--fs-secao)", width: 28 }}>{d.n}</b>
                <span style={{ width: 84 }}>{dataCurta(d.data)} <small className="mudo">{diaDaSemana(d.data)}</small></span>
                <span style={{ background: COR_FASE[d.fase], color: TEXTO_FASE[d.fase], borderRadius: 2, padding: "2px 8px", fontSize: "var(--fs-legenda)", justifySelf: "start" }}>{FASES[d.fase].nome}</span>
                <select style={{ flex: "1 1 170px" }} aria-label={`Tipo do dia ${d.n}`} value={x.tipo} onChange={(e) => mudarDia(d.data, i, d.fase, { tipo: e.target.value })}>
                  {[...new Set([x.tipo, ...TIPOS[d.fase].map((t) => t.nome)])].map((t) => <option key={t}>{t}</option>)}
                </select>
                <input type="text" style={{ flex: "3 1 240px" }} aria-label={`Ideia do dia ${d.n}`} value={x.ideia} placeholder={ex} onChange={(e) => mudarDia(d.data, i, d.fase, { ideia: e.target.value })} />
                <select style={{ flex: "0 1 170px" }} aria-label={`Formato do dia ${d.n}`} value={x.formato} onChange={(e) => mudarDia(d.data, i, d.fase, { formato: e.target.value })}>
                  {FORMATOS_DIA.map((f) => <option key={f}>{f}</option>)}
                </select>
              </div>
            );
          })}
        </div>
      </fieldset>

      {erro && <div className="aviso mt">{erro}</div>}
      {msg && <div className="aviso ok mt">{msg}</div>}
      <div className="linha mt" style={{ gap: 10, flexWrap: "wrap" }}>
        {!travada && <button type="button" className="btn p" disabled={!p.nome.trim()} onClick={salvar}>{id ? "Salvar as mudanças" : "Salvar a campanha"}</button>}
        {id && atual?.status === "rascunho" && <button type="button" className="btn s" onClick={excluir}>Excluir</button>}
        {equipe && monta && id && atual?.status === "rascunho" && <button type="button" className="btn s" onClick={liberar}>Liberar para a loja</button>}
      </div>
    </>
  );
}
