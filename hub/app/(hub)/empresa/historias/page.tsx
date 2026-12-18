"use client";

import { Icone } from "@/components/Icone";
import { confirmar } from "@/components/Confirmar";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dia } from "@/lib/formato";
import { supabaseBrowser } from "@/lib/supabase/client";
import {
  PERGUNTAS, TOTAL_PERGUNTAS, buscarHistorias, montarNarrativa, type Narrativa, excluirHistoria, salvarHistoria, subirFoto, tirarFoto, urlsDasFotos, type Historia, type Respostas,
} from "@/lib/historia";
import { exibirLoja } from "@/lib/nome-loja";

const LINK = "https://lojamagnetica.github.io/analises/portal/historia/";
const valoresEmTexto = (r: Respostas) => (r.valores ?? []).map((v) => `${v.nome}: ${v.como}`.trim()).join("\n");
const textoEmValores = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean)
  .map((l) => { const [nome, ...resto] = l.split(":"); return { nome: nome.trim(), como: resto.join(":").trim() }; });

/** Editar as respostas e as fotos de uma história (a Camilla revisa antes de liberar). */
function Editor({ h, urls: urls0, aoSalvar, aoCancelar }: { h: Historia; urls: Record<string, string>; aoSalvar: () => void; aoCancelar: () => void }) {
  const [r, setR] = useState<Respostas>(h.respostas ?? {});
  const [valores, setValores] = useState(valoresEmTexto(h.respostas ?? {}));
  const [fotos, setFotos] = useState(h.fotos ?? []);
  const [urls, setUrls] = useState(urls0);
  const [subindo, setSubindo] = useState(0);
  const [loja, setLoja] = useState(h.loja);
  const [erro, setErro] = useState("");
  // Fotos que a lojista mandou por fora (WhatsApp): a equipe sobe aqui. Já grava na história para não ficar foto solta.
  const adicionar = async (arquivos: File[]) => {
    setErro(""); setSubindo(arquivos.length);
    let lista = fotos;
    for (const f of arquivos) {
      try {
        const caminho = await subirFoto(h.token, f);
        lista = [...lista, { caminho, ano: "", legenda: "" }];
        await salvarHistoria(h.id, { fotos: lista });
        setFotos(lista);
      } catch (x) { setErro((x as Error).message); }
      setSubindo((n) => n - 1);
    }
    setUrls({ ...urls, ...(await urlsDasFotos(lista.filter((f) => !urls[f.caminho]))) });
  };
  return (
    <div className="mt">
      <label className="ajuda" style={{ display: "block" }}>Nome da loja (como aparece no título)<input type="text" value={loja} onChange={(e) => setLoja(e.target.value)} /></label>
      {PERGUNTAS.map((p) => (
        <label key={p.id} className="ajuda" style={{ display: "block" }}><b>{p.titulo}</b>
          <textarea rows={4} value={r[p.id] ?? ""} onChange={(e) => setR({ ...r, [p.id]: e.target.value })} />
        </label>
      ))}
      <label className="ajuda" style={{ display: "block" }}><b>Valores</b>: um por linha, &quot;Valor: como aparece no dia a dia&quot;
        <textarea rows={4} value={valores} onChange={(e) => setValores(e.target.value)} />
      </label>
      {fotos.length > 0 && <b style={{ fontSize: "var(--fs-texto-p)" }}>Fotos</b>}
      {fotos.map((f) => (
        <div key={f.caminho} className="linha mb" style={{ gap: 10, alignItems: "flex-start" }}>
          {urls[f.caminho] ? <img src={urls[f.caminho]} alt="" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 10 }} /> : <div style={{ width: 80, height: 80, display: "grid", placeItems: "center", color: "var(--muted)" }}><Icone nome="insta" tamanho={26} /></div>}
          <div style={{ flex: 1 }}>
            <input type="text" placeholder="Ano" value={f.ano} style={{ marginTop: 0 }} onChange={(e) => setFotos(fotos.map((x) => (x.caminho === f.caminho ? { ...x, ano: e.target.value } : x)))} />
            <input type="text" placeholder="Legenda" value={f.legenda} onChange={(e) => setFotos(fotos.map((x) => (x.caminho === f.caminho ? { ...x, legenda: e.target.value } : x)))} />
            <button type="button" className="link-loja" style={{ color: "var(--red)", fontSize: "var(--fs-apoio)" }} onClick={async () => {
              if (!(await confirmar("Excluir esta foto? Não dá para desfazer."))) return;
              try { await tirarFoto({ ...h, fotos }, f.caminho); setFotos(fotos.filter((x) => x.caminho !== f.caminho)); } catch (x) { setErro((x as Error).message); }
            }}>Excluir foto</button>
          </div>
        </div>
      ))}
      <label className="btn s peq mb" style={{ display: "inline-block", cursor: "pointer" }}>
        {subindo ? `Subindo… faltam ${subindo}` : "+ Adicionar fotos"}
        <input type="file" accept="image/*" multiple hidden disabled={subindo > 0} onChange={(e) => { const a = Array.from(e.target.files ?? []); e.target.value = ""; if (a.length) adicionar(a); }} />
      </label>
      <p className="ajuda" style={{ marginTop: 0 }}>Para as fotos que a loja mandou pelo WhatsApp: salve no aparelho e suba aqui. Depois coloque o ano e a legenda de cada uma e clique em Salvar.</p>
      {erro && <div className="aviso mb">{erro}</div>}
      <div className="linha" style={{ gap: 8 }}>
        <button type="button" className="btn p peq" onClick={async () => {
          setErro("");
          try { await salvarHistoria(h.id, { loja: loja.trim(), respostas: { ...r, valores: textoEmValores(valores) }, fotos }); aoSalvar(); } catch (x) { setErro((x as Error).message); }
        }}>Salvar</button>
        <button type="button" className="btn s peq" onClick={aoCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

function Cartao({ h, portais, recarregar }: { h: Historia; portais: { id: string; loja: string }[]; recarregar: () => void }) {
  const { abrirPortal, aprova } = useEquipe();
  const [editando, setEditando] = useState(false);
  const [urls, setUrls] = useState<Record<string, string> | null>(null);
  const [erro, setErro] = useState("");
  const respondidas = PERGUNTAS.filter((p) => h.respostas?.[p.id]?.trim()).length + (h.respostas?.valores?.length ? 1 : 0);
  const selo = h.liberado ? ["feito", "liberada"] : h.enviado ? ["andamento", "enviada · revisar"] : ["espera", "preenchendo"];
  const mudar = async (x: Partial<Historia>) => { setErro(""); try { await salvarHistoria(h.id, x); recarregar(); } catch (e) { setErro((e as Error).message); } };

  return (
    <div className="card mb">
      <div className="linha entre" style={{ alignItems: "flex-start", gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>{exibirLoja(h.loja) || "(sem nome)"}</h3>
          <small className="mudo">{h.nome}{h.whatsapp ? ` · ${h.whatsapp}` : ""} · {respondidas} de {TOTAL_PERGUNTAS} respostas · {h.fotos?.length ?? 0} fotos · {dia(h.updated_at.slice(0, 10))}</small>
        </div>
        <span className={`selo ${selo[0]}`}>{selo[1]}</span>
      </div>
      <label className="ajuda" style={{ display: "block" }}>Portal da loja
        <select value={h.portal_id ?? ""} onChange={(e) => mudar({ portal_id: e.target.value || null, ...(e.target.value ? {} : { liberado: false }) })}>
          <option value="">Escolher o portal…</option>
          {portais.map((p) => <option key={p.id} value={p.id}>{exibirLoja(p.loja)}</option>)}
        </select>
      </label>
      {erro && <div className="aviso mb">{erro}</div>}
      <div className="linha" style={{ gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        {!editando && <button type="button" className="btn s peq" onClick={async () => { setUrls(await urlsDasFotos(h.fotos ?? [])); setEditando(true); }}>Ver e editar</button>}
        {h.portal_id && <button type="button" className="link-loja" onClick={() => abrirPortal(h.portal_id, "/nossa-historia", true)}>Ver como fica no portal</button>}
        {aprova && (h.liberado
          ? <button type="button" className="link-loja" onClick={() => mudar({ liberado: false })}>Voltar para rascunho</button>
          : <button type="button" className="btn p peq" disabled={!h.portal_id} title={h.portal_id ? "" : "Escolha o portal primeiro"} onClick={async () => { if ((await confirmar(`Liberar a história para ${exibirLoja(h.loja)}?`))) mudar({ liberado: true }); }}>Liberar para a loja</button>)}
        <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => {
          if (!(await confirmar(`Excluir a história de ${exibirLoja(h.loja) || "esta loja"}, com as fotos? Não dá para desfazer.`))) return;
          try { await excluirHistoria(h); recarregar(); } catch (e) { setErro((e as Error).message); }
        }}>Excluir</button>
      </div>
      {editando && urls && <Editor h={h} urls={urls} aoSalvar={() => { setEditando(false); recarregar(); }} aoCancelar={() => setEditando(false)} />}
      {h.enviado && <Storytelling h={h} aprova={aprova} recarregar={recarregar} />}
    </div>
  );
}

/** O storytelling para a equipe e a cultura: o agente monta, a equipe revisa e encaminha, a Camilla aprova. Sem aprovar, a loja vê as respostas. */
function Storytelling({ h, aprova, recarregar }: { h: Historia; aprova: boolean; recarregar: () => void }) {
  const vazia: Narrativa = { titulo: h.loja, assinatura: "", capitulos: [], esperamos: "", pendencias: [] };
  const [n, setN] = useState<Narrativa | null>(null);
  const [montando, setMontando] = useState(false);
  const [erro, setErro] = useState("");
  const atual = n ?? h.narrativa ?? null;
  const salvar = async (x: Partial<Historia>) => { setErro(""); try { await salvarHistoria(h.id, x); setN(null); recarregar(); } catch (e) { setErro((e as Error).message); } };
  const muda = (x: Partial<Narrativa>) => setN({ ...(atual ?? vazia), ...x });
  // Já aprovado, só quem aprova mexe no texto (o banco também garante).
  const trava = !!h.narrativa_aprovada && !aprova;
  const selo = h.narrativa_aprovada ? ["feito", "aprovado · a loja vê esta versão"] : h.narrativa_pronta ? ["alerta", "pronto · esperando a Camilla aprovar"] : ["andamento", "rascunho"];
  const cap = (i: number, x: Partial<Narrativa["capitulos"][number]>) => muda({ capitulos: (atual?.capitulos ?? []).map((c, j) => (j === i ? { ...c, ...x } : c)) });

  return (
    <div style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 12 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span><b>Storytelling para a equipe</b> {h.narrativa ? <span className={`selo ${selo[0]}`}>{selo[1]}</span> : <small className="mudo">· ainda não montado</small>}
          <br /><small className="mudo">A história contada pela dona vira uma narrativa para quem chega na loja, sem mudar os fatos e na linguagem da cliente. O que não é para a equipe fica de fora.</small></span>
        <button type="button" className="btn s peq" disabled={montando || trava} onClick={async () => {
          if (h.narrativa && !(await confirmar("Montar de novo? O texto atual do storytelling é trocado pelo novo rascunho."))) return;
          setMontando(true); setErro("");
          try { await montarNarrativa(h.id); recarregar(); } catch (e) { setErro((e as Error).message); }
          setMontando(false);
        }}>{montando ? "Montando…" : "Montar o storytelling"}</button>
      </div>
      {erro && <div className="aviso mt">{erro}</div>}
      {!atual && <button type="button" className="link-loja mt" onClick={() => setN(vazia)}>Ou escrever à mão</button>}
      {atual && (
        <fieldset className="mt" disabled={trava} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          {trava && <p className="ajuda" style={{ marginTop: 0 }}>Aprovado pela Camilla. Para mudar alguma coisa, peça para ela voltar para rascunho.</p>}
          {atual.pendencias?.length > 0 && <div className="aviso mb"><b>O que falta ou ficou de fora:</b><ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{atual.pendencias.map((p) => <li key={p}>{p}</li>)}</ul></div>}
          <label className="ajuda" style={{ display: "block" }}>Título<input type="text" value={atual.titulo} onChange={(e) => muda({ titulo: e.target.value })} /></label>
          <label className="ajuda" style={{ display: "block" }}>Frase de abertura<input type="text" value={atual.assinatura} onChange={(e) => muda({ assinatura: e.target.value })} /></label>
          {atual.capitulos.map((c, i) => (
            <div key={i} style={{ background: "var(--soft)", borderRadius: 12, padding: 10, marginBottom: 8 }}>
              <div className="linha" style={{ gap: 8 }}>
                <input type="text" value={c.titulo} style={{ fontWeight: 700 }} onChange={(e) => cap(i, { titulo: e.target.value })} />
                <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if ((await confirmar(`Tirar o capítulo "${c.titulo}"?`))) muda({ capitulos: atual.capitulos.filter((_, j) => j !== i) }); }}>Tirar</button>
              </div>
              <textarea rows={4} value={c.texto} onChange={(e) => cap(i, { texto: e.target.value })} />
            </div>
          ))}
          <button type="button" className="btn s peq mb" onClick={() => muda({ capitulos: [...atual.capitulos, { titulo: "", texto: "" }] })}>+ Capítulo</button>
          <label className="ajuda" style={{ display: "block" }}>O que esperamos de quem chega<textarea rows={2} value={atual.esperamos} onChange={(e) => muda({ esperamos: e.target.value })} /></label>
          <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
            {n && <button type="button" className="btn p peq" onClick={() => salvar({ narrativa: n })}>Salvar o texto</button>}
            {n && <button type="button" className="btn s peq" onClick={() => setN(null)}>Descartar</button>}
            {!n && h.narrativa && aprova && (h.narrativa_aprovada
              ? <button type="button" className="link-loja" onClick={() => salvar({ narrativa_aprovada: false, narrativa_pronta: false })}>Voltar para rascunho</button>
              : <button type="button" className="btn p peq" disabled={!h.portal_id} title={h.portal_id ? "" : "Escolha o portal primeiro"} onClick={async () => {
                  if ((await confirmar(`Aprovar o storytelling${h.liberado ? "" : " e liberar a história"} para ${exibirLoja(h.loja)}? A loja e o onboarding passam a ver esta versão.`))) salvar({ narrativa_aprovada: true, narrativa_pronta: false, liberado: true });
                }}>{h.liberado ? "Aprovar o storytelling" : "Aprovar e liberar para a loja"}</button>)}
            {!n && h.narrativa && !aprova && !h.narrativa_aprovada && (h.narrativa_pronta
              ? <button type="button" className="link-loja" onClick={() => salvar({ narrativa_pronta: false })}>Tirar do encaminhamento</button>
              : <button type="button" className="btn p peq" disabled={!h.portal_id} title={h.portal_id ? "" : "Escolha o portal primeiro"} onClick={async () => { if ((await confirmar("Encaminhar para a Camilla aprovar? Confira antes fatos, fotos com legenda e a linguagem."))) salvar({ narrativa_pronta: true }); }}>Encaminhar para a Camilla aprovar</button>)}
          </div>
        </fieldset>
      )}
    </div>
  );
}

/** As histórias que chegaram pelo link do grupo: ligar ao portal, revisar e liberar. */
export default function Historias() {
  const { dados, recarregar } = useDados(async () => {
    const [historias, { data: portais }] = await Promise.all([
      buscarHistorias(),
      supabaseBrowser().from("portais").select("id, loja").eq("ativo", true).order("loja"),
    ]);
    return { historias, portais: (portais ?? []) as { id: string; loja: string }[] };
  }, []);
  const [copiado, setCopiado] = useState(false);
  if (!dados) return <Carregando />;
  // Fila: primeiro o encaminhado para a Camilla aprovar, depois o que espera análise, depois quem ainda está preenchendo, por último as já concluídas.
  const concluida = (h: Historia) => h.liberado && !!h.narrativa_aprovada;
  const grupo = (h: Historia) => (concluida(h) ? 3 : h.narrativa_pronta ? 0 : h.enviado || h.liberado ? 1 : 2);
  const fila = [...dados.historias].sort((a, b) => grupo(a) - grupo(b) || b.updated_at.localeCompare(a.updated_at));
  const prontas = fila.filter(concluida).length;
  return (
    <>
      <Titulo titulo="Histórias das lojas" sub="As lojas contam a própria história pelo link do grupo. Ligue cada uma ao portal, revise e libere: a loja vê em Nossa história." />
      <div className="card mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span style={{ wordBreak: "break-all" }}>{LINK}</span>
        <button type="button" className="btn s peq" onClick={() => navigator.clipboard.writeText(LINK).then(() => setCopiado(true))}>{copiado ? "Copiado ✓" : "Copiar link"}</button>
      </div>
      {!dados.historias.length && <div className="card mudo">Nenhuma história chegou ainda.</div>}
      {fila.map((h, i) => (
        <div key={h.id}>
          {concluida(h) && (i === 0 || !concluida(fila[i - 1])) && <h3 className="mudo" style={{ margin: "20px 0 8px" }}>Concluídas ({prontas}) · liberadas com o storytelling aprovado</h3>}
          <Cartao h={h} portais={dados.portais} recarregar={recarregar} />
        </div>
      ))}
    </>
  );
}
