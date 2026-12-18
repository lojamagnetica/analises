"use client";

// Leituras da semana: a Camilla passa loja por loja (as do acompanhamento), vê os números da semana passada,
// parte do rascunho do Hub e escreve a visão e a orientação dela. Publicou, aparece no topo do Início da loja.
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { BASE } from "@/lib/config";
import { dia, hoje, moeda } from "@/lib/formato";
import { diaDeLoja } from "@/lib/feriados";
import { somarDias } from "@/lib/acoes-mes";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarLeitura, encaminharLeitura, montarRascunho, numerosDaLoja, publicarLeitura, semanaDe, semanaPassada, type Leitura } from "@/lib/leitura";
import { exibirLoja } from "@/lib/nome-loja";

type Loja = { id: string; loja: string; tipo: string; whatsapp: string | null; responsavel: string | null };

async function buscarLojas() {
  const sb = supabaseBrowser();
  const semana = semanaDe(), passada = semanaPassada();
  const [{ data: portais }, { data: leituras }, { data: caixa }] = await Promise.all([
    sb.from("portais").select("id, loja, tipo, whatsapp, responsavel").eq("ativo", true).eq("cs_acompanha", true).neq("tipo", "Curso").order("loja"),
    sb.from("loja_leituras").select("portal_id, publicada, texto, rascunho").eq("semana", semana),
    sb.from("loja_caixa").select("portal_id, dia").gte("dia", passada).lt("dia", semana),
  ]);
  const diasLoja = Array.from({ length: 6 }, (_, i) => somarDias(passada, i)).filter(diaDeLoja);
  return {
    lojas: (portais ?? []) as Loja[],
    situacao: (id: string) => {
      const l = (leituras ?? []).find((x) => x.portal_id === id);
      if (l?.publicada) return { txt: "publicada", cls: "feito" };
      if (l?.texto || l?.rascunho) return { txt: "rascunho pronto", cls: "alerta" };
      const lancados = new Set((caixa ?? []).filter((c) => c.portal_id === id).map((c) => c.dia));
      const faltam = diasLoja.filter((d) => !lancados.has(d)).length;
      return faltam ? { txt: faltam === diasLoja.length ? "sem caixa" : `faltam ${faltam} dias de caixa`, cls: "espera" } : { txt: "sem rascunho", cls: "espera" };
    },
  };
}

function Editor({ loja, aoPublicar }: { loja: Loja; aoPublicar: () => void }) {
  const { nome, abrirPortal } = useEquipe();
  const { dados, recarregar } = useDados(async () => ({ ...(await buscarLeitura(loja.id, true)), numeros: await numerosDaLoja(loja.id).catch(() => null) }), [loja.id]);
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
    <div className="card" style={{ flex: 1, minWidth: 0 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{exibirLoja(loja.loja)}</h2>
        <span className={`selo ${publicada ? "feito" : "espera"}`}>{publicada ? `publicada por ${publicada.autor_nome}` : dados.rascunho ? "rascunho" : "ainda sem rascunho"}</span>
      </div>
      {n && (
        <div className="grade g4 mt mb" style={{ gap: 8 }}>
          <div className="kpi"><small>Vendeu na semana{n.informados ? " (informado)" : ""}</small><b>{moeda(n.semanaPassada)}</b></div>
          <div className="kpi"><small>Dias de caixa</small><b>{n.diasLancados} de 6</b></div>
          <div className="kpi"><small>Vendeu no mês</small><b>{moeda(n.noMes)}</b></div>
          <div className="kpi"><small>Meta do mês</small><b>{n.meta ? moeda(n.meta) : "—"}</b>{n.meta ? <small className="mudo">{Math.round((n.noMes / n.meta) * 100)}% · o ritmo pede {ritmo}%</small> : null}</div>
        </div>
      )}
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
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [montando, setMontando] = useState("");
  if (!dados) return <Carregando />;
  const { lojas, situacao } = dados;
  const atual = lojas.find((l) => l.id === escolhida) ?? lojas.find((l) => situacao(l.id).txt !== "publicada") ?? lojas[0];
  const proxima = () => {
    const i = lojas.findIndex((l) => l.id === atual?.id);
    const depois = [...lojas.slice(i + 1), ...lojas.slice(0, i)].find((l) => situacao(l.id).txt !== "publicada");
    if (depois) setEscolhida(depois.id);
    recarregar();
  };
  const publicadas = lojas.filter((l) => situacao(l.id).txt === "publicada").length;

  return (
    <>
      <Titulo titulo="Leituras da semana" sub={`Semana de ${dia(semanaPassada())} a ${dia(somarDias(semanaPassada(), 5))}. Loja por loja: os números da semana, o rascunho do Hub como ponto de partida e a sua visão e orientação. Publicou, aparece no topo do Início da loja.`} />
      <div className="linha mb" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <span className="mudo">{publicadas} de {lojas.length} publicadas</span>
        <button type="button" className="btn s peq" onClick={async () => {
          setMontando("Pedindo…");
          try { const r = await montarRascunho({ todas: true }); setMontando(`Montando os rascunhos de ${r.lojas ?? 0} lojas. Em alguns minutos estão prontos.`); } catch (e) { setMontando((e as Error).message); }
        }}>Montar os rascunhos de todas</button>
        {montando && <small className="mudo">{montando}</small>}
      </div>
      {!lojas.length ? <div className="card mudo">Nenhuma loja no acompanhamento.</div> : (
        <div className="linha" style={{ gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div className="card" style={{ width: 280, padding: 8 }}>
            {lojas.map((l) => {
              const s = situacao(l.id);
              return (
                <button key={l.id} type="button" onClick={() => setEscolhida(l.id)} className="linha entre"
                  style={{ width: "100%", gap: 8, padding: "10px 12px", borderRadius: 10, border: 0, textAlign: "left", cursor: "pointer", background: atual?.id === l.id ? "var(--line)" : "transparent", fontWeight: atual?.id === l.id ? 700 : 400, color: "inherit", font: "inherit" }}>
                  <span>{exibirLoja(l.loja)}</span><span className={`selo ${s.cls}`} style={{ whiteSpace: "nowrap" }}>{s.txt}</span>
                </button>
              );
            })}
          </div>
          {atual && <Editor key={atual.id} loja={atual} aoPublicar={proxima} />}
        </div>
      )}
    </>
  );
}
