"use client";

// Leituras da semana: o agente gera no domingo e a Leitura publica na segunda de manhã.
// Resumo da semana: todas as lojas numa tela, exceções (retidas pela conferência) em destaque; vetar, editar, liberar.
// Loja por loja: os números da semana, o rascunho do Hub e o texto da Camilla. Publicou, aparece no topo do Início da loja.
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { AjustesDaSemana } from "@/components/AjustesDaSemana";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { BASE } from "@/lib/config";
import { dia, hoje, moeda } from "@/lib/formato";
import { diaDeLoja } from "@/lib/feriados";
import { somarDias } from "@/lib/acoes-mes";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarLeitura, corteDaLeitura, despublicar, desfazerVeto, encaminharLeitura, liberarLeituras, montarRascunho, numerosDaLoja, publicarLeitura, semanaDaLeitura, vetarLeitura, type Leitura } from "@/lib/leitura";
import { confirmar } from "@/components/Confirmar";
import { exibirLoja } from "@/lib/nome-loja";
import { NumerosPorLoja } from "@/components/LeituraDaSemana";

type Loja = { id: string; loja: string; tipo: string; whatsapp: string | null; responsavel: string | null };
type Linha = Pick<Leitura, "id" | "portal_id" | "publicada" | "texto" | "rascunho" | "tipo" | "falta" | "retida" | "vetada" | "vetada_motivo" | "acoes">;
type Situacao = { txt: string; cls: string; motivo?: string; excecao?: boolean; liberavel?: boolean; l?: Linha; vendeu: number };

async function buscarLojas() {
  const sb = supabaseBrowser();
  const semana = semanaDaLeitura(), passada = somarDias(semana, -7);
  const [{ data: portais }, { data: leituras }, { data: caixa }] = await Promise.all([
    sb.from("portais").select("id, loja, tipo, whatsapp, responsavel, cs_acompanha").eq("ativo", true).neq("tipo", "Curso").order("loja"),
    sb.from("loja_leituras").select("id, portal_id, publicada, publicada_em, publicada_por_nome, texto, rascunho, tipo, falta, retida, vetada, vetada_motivo, acoes").eq("semana", semana),
    sb.from("loja_caixa").select("portal_id, dia, faturamento").gte("dia", passada).lt("dia", semana),
  ]);
  const diasLoja = Array.from({ length: 6 }, (_, i) => somarDias(passada, i)).filter(diaDeLoja);
  return {
    semana, passada,
    // As do acompanhamento e qualquer outra que tenha Leitura ou aviso nesta semana (o portão de domingo cobre todas as lojas com acesso).
    lojas: ((portais ?? []) as (Loja & { cs_acompanha: boolean })[]).filter((p) => p.cs_acompanha || (leituras ?? []).some((l) => l.portal_id === p.id)),
    situacao: (id: string): Situacao => {
      const l = (leituras ?? []).find((x) => x.portal_id === id) as Linha | undefined;
      const dela = (caixa ?? []).filter((c) => c.portal_id === id);
      const vendeu = dela.reduce((s, c) => s + Number(c.faturamento ?? 0), 0);
      const base = { l, vendeu };
      if (l?.publicada) return { ...base, txt: l.tipo === "aviso" ? "aviso publicado" : "publicada", cls: "feito" };
      if (l?.tipo === "aviso") return { ...base, txt: "aviso: sem caixa", cls: "espera", motivo: `Faltou ${(l.falta ?? []).join(", ")}.`, liberavel: true };
      if (l?.vetada) return { ...base, txt: "vetada", cls: "espera", motivo: l.vetada_motivo ?? "" };
      if (l?.retida) return { ...base, txt: "retida", cls: "alerta", motivo: l.retida, excecao: true };
      if (l?.texto || l?.rascunho) return { ...base, txt: "vai sair", cls: "feito", liberavel: true };
      const lancados = new Set(dela.map((c) => c.dia));
      const faltam = diasLoja.filter((d) => !lancados.has(d)).length;
      return faltam ? { ...base, txt: faltam === diasLoja.length ? "sem caixa" : `faltam ${faltam} dias de caixa`, cls: "espera" } : { ...base, txt: "sem rascunho", cls: "espera", excecao: !!l };
    },
  };
}

/** A frase principal: o começo do texto da Leitura (até o primeiro ponto final). */
function fraseDe(l?: Linha) {
  const t = (l?.texto || l?.rascunho?.texto || "").replace(/^#+\s*\S.*\n/, "").replace(/\s+/g, " ").trim();
  const m = t.match(/^.{20,220}?[.!?](\s|$)/);
  return m ? m[0].trim() : t.slice(0, 200);
}

function Resumo({ dados, aoEditar, recarregar }: { dados: Awaited<ReturnType<typeof buscarLojas>>; aoEditar: (id: string) => void; recarregar: () => void }) {
  const [vetando, setVetando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const linhas = dados.lojas.map((l) => ({ loja: l, s: dados.situacao(l.id) }));
  // Liberada para a loja sobe para o topo, em verde; depois as exceções, as que vão sair e o resto.
  const ordem = (x: Situacao) => (x.l?.publicada ? 0 : x.excecao ? 1 : x.liberavel ? 2 : x.txt.startsWith("aviso") ? 3 : 4);
  linhas.sort((a, b) => ordem(a.s) - ordem(b.s));
  const liberaveis = linhas.filter((x) => x.s.liberavel && x.s.l).map((x) => x.s.l!.id);
  const excecoes = linhas.filter((x) => x.s.excecao).length;
  const tentar = async (f: () => Promise<unknown>, ok: string) => {
    setMsg(""); setOcupado(true);
    try { await f(); setMsg(ok); setVetando(null); setMotivo(""); recarregar(); } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  return (
    <div className="card">
      <div className="linha entre mb" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div>
          <h2 style={{ margin: 0 }}>Resumo da semana</h2>
          <small className="mudo">Gera no domingo e publica na segunda de manhã. {excecoes ? `${excecoes} ${excecoes === 1 ? "exceção" : "exceções"} para você olhar (em destaque).` : "Nenhuma exceção."}</small>
        </div>
        <button type="button" className="btn p peq" disabled={ocupado || !liberaveis.length}
          onClick={async () => { if (await confirmar(`Liberar ${liberaveis.length} ${liberaveis.length === 1 ? "Leitura" : "Leituras e avisos"} agora? As retidas e vetadas ficam de fora.`, "Liberar")) tentar(async () => { const n = await liberarLeituras(liberaveis); setMsg(`${n} liberadas ✓`); }, `Liberadas ✓`); }}>
          Liberar todas sem exceção ({liberaveis.length})
        </button>
      </div>
      {msg && <div className="aviso mb">{msg}</div>}
      <div style={{ display: "grid", gap: 8 }}>
        {linhas.map(({ loja, s }) => (
          <div key={loja.id} className={s.l?.publicada ? "leitura-liberada" : undefined} data-loja={loja.id} style={s.l?.publicada ? { borderRadius: 12, padding: "10px 14px" } : { border: "1px solid var(--line)", borderLeft: s.excecao ? "4px solid var(--orange)" : "1px solid var(--line)", borderRadius: 12, padding: "10px 14px", background: s.excecao ? "var(--orange-soft)" : "transparent" }}>
            <div className="linha entre" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <div className="linha" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <b>{exibirLoja(loja.loja)}</b>
                <span className={`selo ${s.cls}`}>{s.txt}</span>
                <small className="mudo">{s.vendeu ? `vendeu ${moeda(s.vendeu)} na semana` : "sem venda lançada"}</small>
                {s.l?.publicada && (s.l as { publicada_por_nome?: string | null }).publicada_por_nome && <small data-liberada-por>liberada por <b>{(s.l as { publicada_por_nome?: string | null }).publicada_por_nome}</b></small>}
              </div>
              <div className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
                {s.l && <button type="button" className="btn s peq" onClick={() => aoEditar(loja.id)}>Editar</button>}
                {/* Publicada mantém a gestão: editar (salva a publicada), recolher (volta para rascunho, texto guardado) e liberar de novo. */}
                {s.l?.publicada && <button type="button" className="btn s peq" disabled={ocupado} onClick={async () => { if (await confirmar(`Recolher a Leitura da ${exibirLoja(loja.loja)}? Ela sai do Início da loja e volta para rascunho; o texto fica guardado para republicar.`, "Sim, recolher")) tentar(() => despublicar(s.l!.id), "Recolhida. O texto ficou guardado: use Liberar para republicar."); }}>Recolher</button>}
                {s.l && !s.l.publicada && s.l.tipo !== "aviso" && !s.l.vetada && <button type="button" className="btn s peq" onClick={() => { setVetando(loja.id); setMotivo(""); }}>Vetar</button>}
                {s.l?.vetada && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => tentar(() => desfazerVeto(s.l!.id), "Veto desfeito.")}>Desfazer veto</button>}
                {s.liberavel && s.l && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => tentar(() => liberarLeituras([s.l!.id]), `${exibirLoja(loja.loja)} liberada ✓`)}>Liberar</button>}
              </div>
            </div>
            {s.motivo && <div style={{ marginTop: 6, whiteSpace: "pre-line" }}><small><b>{s.excecao ? "Por que ficou retida: " : s.txt === "vetada" ? "Motivo do veto: " : ""}</b>{s.motivo}</small></div>}
            {!s.motivo && s.l && s.l.tipo !== "aviso" && fraseDe(s.l) && <div style={{ marginTop: 6 }}><small className="mudo">{fraseDe(s.l)}</small></div>}
            {vetando === loja.id && (
              <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
                <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por que não sai? (o agente aprende com isso)" style={{ flex: 1, minWidth: 220 }} />
                <button type="button" className="btn p peq" disabled={ocupado || !motivo.trim()} onClick={() => tentar(() => vetarLeitura(s.l!.id, motivo.trim()), "Vetada. Não sai para a loja.")}>Vetar</button>
                <button type="button" className="btn s peq" onClick={() => setVetando(null)}>Cancelar</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Editor({ loja, aoPublicar, nav, aoEntrar }: { loja: Loja; aoPublicar: () => void; nav?: React.ReactNode; aoEntrar?: () => void }) {
  const { nome, abrirPortal } = useEquipe();
  const { dados, recarregar } = useDados(async () => {
    const l = await buscarLeitura(loja.id, true);
    // O mês do cabeçalho corta no mesmo dia que o texto do rascunho (o mesmo caixa, o mesmo total).
    return { ...l, numeros: await numerosDaLoja(loja.id, undefined, "", corteDaLeitura(l.rascunho)).catch(() => null) };
  }, [loja.id]);
  const [texto, setTexto] = useState<string | null>(null);
  const [acoes, setAcoes] = useState<string[] | null>(null);
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  if (!dados) return <div className="card" style={{ flex: 1 }}><Carregando /></div>;
  const publicada = dados.publicadaNestaSemana ? dados.leitura : null;
  const base: Leitura | null = dados.rascunho ?? publicada;
  const tx = texto ?? (base?.texto || base?.rascunho?.texto || "");
  const ac = acoes ?? [...(base?.acoes?.length ? base.acoes.map((a) => a.t) : base?.rascunho?.acoes ?? []), "", "", "", "", ""].slice(0, 5);
  const n = dados.numeros;
  const mes = hoje().slice(0, 7);
  const diasNoMes = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0).getDate();
  const ritmo = Math.round(((Number(hoje().slice(8)) - 1) / diasNoMes) * 100);
  const lista = () => ac.filter((a) => a.trim()).map((t) => ({ t: t.trim(), feita: base?.acoes?.find((x) => x.t === t.trim())?.feita ?? false }));
  const quem = nome.split(" ")[0] || "Camilla";
  const tentar = async (f: () => Promise<unknown>, ok: string, depois?: () => void) => {
    setMsg(""); setOcupado(true);
    try { await f(); setMsg(ok); setTexto(null); setAcoes(null); recarregar(); depois?.(); } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  const zap = (loja.whatsapp ?? "").replace(/\D/g, "").replace(/^55/, "");

  return (
    // Começou a escrever no texto: a lista lateral recolhe e o editor ocupa a largura toda.
    <div className="card" style={{ flex: 1, minWidth: 0 }} onFocusCapture={(e) => { if ((e.target as HTMLElement).tagName === "TEXTAREA") aoEntrar?.(); }}>
      {nav}
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: nav ? "var(--fs-tela)" : undefined }}>{exibirLoja(loja.loja)}</h2>
        <span className={`selo ${publicada ? "feito" : "espera"}`}>{publicada ? `publicada por ${publicada.autor_nome}` : dados.rascunho ? "rascunho" : "ainda sem rascunho"}</span>
      </div>
      {n && (
        <div className="grade g4 mt mb" style={{ gap: 8 }}>
          <div className="kpi"><small>Vendeu na semana{n.informados ? " (informado)" : ""}</small><b>{moeda(n.semanaPassada)}</b></div>
          <div className="kpi"><small>Dias de caixa</small><b>{n.diasLancados} de 6</b></div>
          <div className="kpi"><small>Vendeu no mês{n.noMesAte ? ` até ${n.noMesAte.slice(8, 10)}/${n.noMesAte.slice(5, 7)}` : ""}</small><b>{moeda(n.noMes)}</b></div>
          <div className="kpi"><small>Meta do mês</small><b>{n.meta ? moeda(n.meta) : "—"}</b>{n.meta ? <small className="mudo">{Math.round((n.noMes / n.meta) * 100)}% · o ritmo pede {ritmo}%</small> : null}</div>
        </div>
      )}
      {n && <NumerosPorLoja n={n} />}
      {n?.informados?.obs && <div className="aviso mb"><b>A loja contou:</b> {n.informados.obs}</div>}
      {dados.rascunho?.rascunho?.para_camilla && <div className="aviso mb"><b>Para você conferir (do Hub):</b> {dados.rascunho.rascunho.para_camilla}</div>}
      <label className="rotulo">A sua visão e orientação</label>
      <textarea rows={tx.length > 600 ? 14 : 6} value={tx} onChange={(e) => setTexto(e.target.value)} placeholder="Como a loja foi na semana e o que ela precisa fazer agora." />
      <label className="rotulo">Ações da semana (até 5; a vazia não entra)</label>
      {ac.map((a, i) => (
        <div key={i} className="linha" style={{ gap: 10, alignItems: "flex-start", marginBottom: 8 }}>
          <b style={{ minWidth: 22, paddingTop: 10 }}>{i + 1}.</b>
          <textarea value={a} placeholder={`Ação ${i + 1}`} onChange={(e) => setAcoes(ac.map((x, j) => (j === i ? e.target.value : x)))}
            rows={Math.max(1, a.split("\n").reduce((n, l) => n + Math.ceil((l.length || 1) / 95), 0))}
            style={{ flex: 1, width: "100%", minHeight: 0, lineHeight: 1.45 }} />
        </div>
      ))}
      {msg && <div className="aviso mt">{msg}</div>}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn p peq" disabled={ocupado || (!tx.trim() && !lista().length)}
          onClick={() => tentar(() => publicarLeitura(loja.id, tx, lista(), quem, dados.rascunho?.rascunho ?? null), "Publicada ✓ Já aparece no Início da loja.", aoPublicar)}>
          {publicada ? "Salvar a leitura publicada" : "Publicar e ir para a próxima loja"}
        </button>
        {!publicada && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => tentar(() => encaminharLeitura(loja.id, tx, lista(), quem, false), "Salvo. A loja ainda não vê.")}>Salvar e continuar depois</button>}
        {!publicada && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => tentar(() => montarRascunho({ portal_id: loja.id }), "Pedi o rascunho ao Hub. Em instantes ele aparece aqui.")}>{dados.rascunho ? "Montar o rascunho de novo" : "Montar o rascunho"}</button>}
        <button type="button" className="btn s peq" onClick={() => abrirPortal(loja.id, "/inicio")}>Abrir o Início da loja</button>
        {publicada && zap && (
          <a className="btn s peq" target="_blank" rel="noopener" href={`https://wa.me/55${zap}?text=${encodeURIComponent(`Oi, ${loja.responsavel?.split(" ")[0] ?? ""}! A leitura da sua semana já está no Hub, com as ações para esta semana: ${typeof window !== "undefined" ? window.location.origin : ""}${BASE}/inicio/`)}`}>Avisar a loja no WhatsApp</a>
        )}
      </div>
    </div>
  );
}

export default function Leituras() {
  useEquipe();
  const { dados, recarregar } = useDados(() => buscarLojas(), []);
  // ?loja=<id> (vindo do "Ajustar" da Sua semana): abre direto a leitura dessa loja, com os ajustes abaixo.
  const lojaUrl = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("loja") : null;
  const [escolhida, setEscolhida] = useState<string | null>(lojaUrl);
  const [montando, setMontando] = useState("");
  const [aba, setAba] = useState<"resumo" | "loja">(lojaUrl ? "loja" : "resumo");
  const [todas, setTodas] = useState(false);
  // Editando uma loja: a lista lateral recolhe; "Voltar para a lista" devolve a lista ao lado do rascunho.
  const [focado, setFocado] = useState(!!lojaUrl);
  if (!dados) return <Carregando />;
  const { lojas, situacao } = dados;
  const atual = lojas.find((l) => l.id === escolhida) ?? lojas.find((l) => !situacao(l.id).txt.includes("publicad")) ?? lojas[0];
  const proxima = () => {
    const i = lojas.findIndex((l) => l.id === atual?.id);
    const depois = [...lojas.slice(i + 1), ...lojas.slice(0, i)].find((l) => !situacao(l.id).txt.includes("publicad"));
    if (depois) setEscolhida(depois.id);
    recarregar();
  };
  const publicadas = lojas.filter((l) => situacao(l.id).txt.includes("publicad")).length;

  return (
    <>
      <Titulo titulo="Leituras da semana" sub={`Semana de ${dia(dados.passada)} a ${dia(somarDias(dados.passada, 5))}. A Leitura gera no domingo e publica na segunda de manhã. No resumo você veta, edita ou libera; loja por loja, ajusta o texto.`} />
      <div className="linha mb" style={{ gap: 8 }}>
        <button type="button" className={`btn ${aba === "resumo" ? "p" : "s"} peq`} onClick={() => setAba("resumo")}>Resumo da semana</button>
        <button type="button" className={`btn ${aba === "loja" ? "p" : "s"} peq`} onClick={() => setAba("loja")}>Loja por loja</button>
      </div>
      {aba === "resumo" ? <Resumo dados={dados} recarregar={recarregar} aoEditar={(id) => { setEscolhida(id); setAba("loja"); setFocado(true); }} /> : <>
      <div className="linha mb" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <span className="mudo">{publicadas} de {lojas.length} publicadas</span>
        <button type="button" className="btn s peq" onClick={async () => {
          setMontando("Pedindo…");
          try { const r = await montarRascunho({ todas: true }); setMontando(`Montando os rascunhos de ${r.lojas ?? 0} lojas. Em alguns minutos estão prontos.`); } catch (e) { setMontando((e as Error).message); }
        }}>Montar os rascunhos de todas</button>
        {montando && <small className="mudo">{montando}</small>}
        <button type="button" className={`btn ${todas ? "p" : "s"} peq`} onClick={() => setTodas(!todas)}>{todas ? "Voltar para a loja" : "Ajustes de todas as lojas"}</button>
      </div>
      {todas ? <AjustesDaSemana /> : !lojas.length ? <div className="card mudo">Nenhuma loja no acompanhamento.</div> : (<>
        {focado && atual ? (() => {
          const i = lojas.findIndex((l) => l.id === atual.id);
          const ant = lojas[(i - 1 + lojas.length) % lojas.length];
          const prox = lojas[(i + 1) % lojas.length];
          return (
            <Editor key={atual.id} loja={atual} aoPublicar={proxima} nav={
              <div className="linha entre mb leitura-nav" style={{ gap: 8, flexWrap: "wrap", paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
                <button type="button" className="btn s peq" onClick={() => setFocado(false)}>← Voltar para a lista</button>
                {lojas.length > 1 && (
                  <div className="linha" style={{ gap: 6, alignItems: "center" }}>
                    <button type="button" className="btn s peq" onClick={() => setEscolhida(ant.id)} title={exibirLoja(ant.loja)}>‹ Anterior</button>
                    <small className="mudo">{i + 1} de {lojas.length}</small>
                    <button type="button" className="btn s peq" onClick={() => setEscolhida(prox.id)} title={exibirLoja(prox.loja)}>Próxima loja ›</button>
                  </div>
                )}
              </div>
            } />
          );
        })() :
        <div className="linha" style={{ gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div className="card" style={{ width: 280, padding: 8 }}>
            {[...lojas].sort((a, b) => Number(!!situacao(b.id).l?.publicada) - Number(!!situacao(a.id).l?.publicada)).map((l) => {
              const s = situacao(l.id);
              const lib = !!s.l?.publicada;
              return (
                <button key={l.id} type="button" onClick={() => { setEscolhida(l.id); setFocado(true); }} className={`linha entre${lib ? " leitura-liberada" : ""}`}
                  style={{ width: "100%", gap: 8, padding: "10px 12px", borderRadius: 10, border: lib ? undefined : 0, textAlign: "left", cursor: "pointer", background: atual?.id === l.id ? (lib ? undefined : "var(--line)") : lib ? undefined : "transparent", fontWeight: atual?.id === l.id ? 700 : 400, color: "inherit", font: "inherit", marginBottom: lib ? 4 : 0 }}>
                  <span>{exibirLoja(l.loja)}</span><span className={`selo ${s.cls}`} style={{ whiteSpace: "nowrap" }}>{s.txt}</span>
                </button>
              );
            })}
          </div>
          {atual && <Editor key={atual.id} loja={atual} aoPublicar={proxima} aoEntrar={() => setFocado(true)} />}
        </div>}
        {/* Abaixo da análise: os ajustes da sua semana desta loja (itens em aberto e histórico corrigível). */}
        {atual && <div className="mt"><AjustesDaSemana key={atual.id} portalId={atual.id} /></div>}
      </>)}
      </>}
    </>
  );
}
