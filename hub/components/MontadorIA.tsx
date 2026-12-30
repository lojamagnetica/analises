"use client";

// Montador com IA: manda as fotos, a IA monta o carrossel no estilo da loja, a pessoa ajusta (mexendo ou pedindo) e coloca no
// calendário. Fica dentro do Montador da equipe (nada de segunda tela) e só aparece para quem está em hub_config `montador_ia`.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { SlideVivo } from "@/components/CarrosselUnidade";
import { LegendaDoPost } from "@/components/LegendaDoPost";
import { ModeloEditor } from "@/components/ModeloEditor";
import { baixarImagens, TelaDoCarrossel, type SlideDaTela } from "@/components/TelaDoCarrossel";
import { useDados } from "@/lib/hub";
import { useMarcaParaPecas } from "@/lib/marca-pecas";
import { chaveAjuste, gerarImagem, htmlDoModelo, lerFoto, valoresPadrao, type Modelo, type Valores } from "@/lib/modelos";
import { arrumarSlides } from "@/lib/montador-ia-calculo";
import { pedirMontagem, prepararMontadorIA, type Preparo } from "@/lib/montador-ia";
import { agendarPeca } from "@/lib/montador-post";
import { diaCurto } from "@/lib/montador-post-calculo";
import { apagarRascunho, lerRascunho, useRascunho } from "@/lib/rascunho-carrossel";

const MAX_FOTOS = 10;
type Slide = { uid: string; modeloId: string; v: Valores };
type Guardado = { fotos: string[]; tema: string; postId: string; slides: Slide[]; legenda: string };
const VAZIO: Guardado = { fotos: [], tema: "", postId: "", slides: [], legenda: "" };

export function MontadorIA({ portalId }: { portalId: string }) {
  const { dados } = useDados(() => prepararMontadorIA(portalId), [portalId]);
  if (!dados) return null;
  if (dados === "outra") return portalId ? null : (
    <div className="card mb" data-montador-ia="escolher"><b>Montar com IA</b><p className="mudo" style={{ margin: "4px 0 0" }}>Escolha a loja do teste em “Ver com a marca de”, aqui em cima. Só você vê esta parte.</p></div>
  );
  return <Mesa key={portalId} portalId={portalId} preparo={dados} />;
}

function Mesa({ portalId, preparo: { modelos, lojas, posts } }: { portalId: string; preparo: Preparo }) {
  const marca = useMarcaParaPecas();
  const [d, setD] = useState<Guardado>(VAZIO);
  const [htmls, setHtmls] = useState<Record<string, string>>({});
  const [editando, setEditando] = useState<number | null>(null);
  const [sinc, setSinc] = useState(0);
  const [pedido, setPedido] = useState("");
  const [msg, setMsg] = useState("");
  const [aviso, setAviso] = useState("");
  const [fazendo, setFazendo] = useState<"" | "fotos" | "ia" | "imagens">("");
  const [agenda, setAgenda] = useState({ data: "", hora: "12:00", loja: lojas.length > 1 ? "" : lojas[0] ?? "" });
  const [feito, setFeito] = useState<{ id: string; data: string } | null>(null);
  const [lido, setLido] = useState(false);
  const [retomado, setRetomado] = useState<number | null>(null);
  const post = posts.find((p) => p.id === d.postId) ?? null;
  const mudarD = (n: Partial<Guardado>) => setD((x) => ({ ...x, ...n }));
  const modelo = useCallback((id: string) => modelos.find((m) => m.id === id)!, [modelos]);

  useEffect(() => { Promise.all(modelos.map(async (m) => [m.id, await htmlDoModelo(m)] as const)).then((l) => setHtmls(Object.fromEntries(l))).catch((e) => setMsg((e as Error).message)); }, [modelos]);
  const chave = `ia:${portalId}`;
  useEffect(() => {
    lerRascunho<Guardado>(chave).then((g) => {
      if (!g) return;
      setD({ ...VAZIO, ...g.dados, slides: g.dados.slides.filter((s) => modelos.some((m) => m.id === s.modeloId)), postId: posts.some((p) => p.id === g.dados.postId) ? g.dados.postId : "" });
      setRetomado(g.em);
    }).catch(() => null).finally(() => setLido(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const guardar = useMemo(() => (!feito && (d.fotos.length || d.slides.length) ? d : null), [d, feito]);
  const estado = useRascunho<Guardado>(chave, guardar, lido);
  const recomecar = () => { setD(VAZIO); setRetomado(null); setFeito(null); setEditando(null); setMsg(""); setAviso(""); apagarRascunho(chave).catch(() => null); };

  const porFotos = async (l: File[]) => {
    if (!l.length) return;
    setFazendo("fotos"); setMsg("");
    const novas: string[] = [], erros: string[] = [];
    for (const f of l.slice(0, MAX_FOTOS - d.fotos.length)) { try { novas.push(await lerFoto(f)); } catch { erros.push(f.name); } }
    setD((x) => ({ ...x, fotos: [...x.fotos, ...novas] }));
    setMsg([erros.length ? `Não consegui abrir: ${erros.join(", ")}.` : "", l.length > MAX_FOTOS - d.fotos.length ? `Cabem ${MAX_FOTOS} fotos: as outras ficaram de fora.` : ""].filter(Boolean).join(" "));
    setFazendo("");
  };
  const montar = async (ajuste?: string) => {
    if (!ajuste && d.slides.length && !(await confirmar("Montar de novo? O carrossel que está aqui é trocado pelo novo.", "Sim, montar de novo"))) return;
    setFazendo("ia"); setMsg(""); setAviso(""); setFeito(null);
    try {
      // Foto trocada direto num slide entra na lista, para a IA enxergar o carrossel como ele está.
      const fotos = [...d.fotos];
      const numero = (src?: string) => { if (!src?.startsWith("data:")) return null; let i = fotos.indexOf(src); if (i < 0 && fotos.length < MAX_FOTOS) i = fotos.push(src) - 1; return i < 0 ? null : i + 1; };
      const atual = ajuste ? d.slides.map((s) => {
        const m = modelo(s.modeloId);
        return { modelo: m.nome, fotos: m.campos.filter((c) => c.tipo === "foto").map((c) => numero(s.v[c.chave])), textos: Object.fromEntries(m.campos.filter((c) => c.tipo !== "foto").map((c) => [c.chave, s.v[c.chave] ?? ""])) };
      }) : undefined;
      const r = await pedirMontagem({ portalId, fotos, tema: d.tema, post, legenda: ajuste ? d.legenda : post?.legenda ?? "", atual, pedido: ajuste });
      const montados = arrumarSlides(r, modelos, fotos.length);
      if (!montados.length) throw new Error("A IA não conseguiu montar com estas fotos. Troque alguma foto ou conte melhor o assunto.");
      setD((x) => ({ ...x, fotos, legenda: r.legenda.trim() || x.legenda, slides: montados.map((s) => ({
        uid: crypto.randomUUID(), modeloId: s.modeloId,
        v: { ...valoresPadrao(modelo(s.modeloId)), ...s.textos, ...Object.fromEntries(Object.entries(s.fotos).flatMap(([k, f]) => [[k, fotos[f.foto]], [chaveAjuste(k), f.ajuste]])) },
      })) }));
      setAviso(r.aviso ?? ""); setPedido(""); setEditando(null);
    } catch (e) { setMsg((e as Error).message); }
    setFazendo("");
  };

  const mudarSlide = (i: number, fn: (v: Valores) => Valores) => { setD((x) => ({ ...x, slides: x.slides.map((s, k) => (k === i ? { ...s, v: fn(s.v) } : s)) })); setSinc((n) => n + 1); };
  const slides: SlideDaTela[] = d.slides.map((s) => {
    const m = modelo(s.modeloId);
    return {
      id: s.uid, nome: m.nome, previa: <SlideVivo modelo={m} html={htmls[m.id] ?? ""} v={s.v} marca={marca} />,
      fotos: m.campos.filter((c) => c.tipo === "foto").map((c) => ({ chave: c.chave, rotulo: c.rotulo, estado: s.v[c.chave]?.startsWith("data:") ? "sua" as const : "vazia" as const })),
      textos: m.campos.filter((c) => c.tipo !== "foto").map((c) => ({ chave: c.chave, rotulo: c.rotulo, valor: s.v[c.chave] ?? "", linhas: c.tipo === "linhas" })),
    };
  });
  const semFoto = slides.filter((s) => s.fotos.some((f) => f.estado === "vazia")).length;

  const imagens = async (quais: number[]) => {
    const out: Blob[] = [];
    for (const [n, i] of quais.entries()) { setMsg(`Gerando a imagem ${n + 1} de ${quais.length}…`); out.push(await gerarImagem(modelo(d.slides[i].modeloId), d.slides[i].v)); }
    return out;
  };
  const baixar = async (quais: number[]) => {
    setFazendo("imagens");
    try { const l = await imagens(quais); await baixarImagens(l.map((b, k) => new File([b], `carrossel-${String(quais[k] + 1).padStart(2, "0")}.png`, { type: "image/png" }))); setMsg(""); }
    catch (e) { setMsg((e as Error).message); }
    setFazendo("");
  };
  const data = post?.data ?? agenda.data;
  const colocar = async () => {
    setFazendo("imagens"); setFeito(null);
    try {
      const l = await imagens(d.slides.map((_, i) => i));
      let id = post?.id ?? null;
      for (let i = 0; i < l.length; i++) {
        setMsg(`Salvando a imagem ${i + 1} de ${l.length}…`);
        const m = modelo(d.slides[i].modeloId);
        id = await agendarPeca({ portalId, loja: agenda.loja, postId: id, data, hora: post ? post.hora ?? "" : agenda.hora, objetivo: post?.objetivo ?? "Atrair",
          nomeModelo: i === 0 && d.tema.trim() ? d.tema.trim().slice(0, 80) : m.nome, modeloId: m.id, formato: "Carrossel", legenda: d.legenda, png: l[i], valores: { ...d.slides[i].v, __slide: String(i + 1) } });
      }
      setFeito({ id: id!, data }); setMsg("");
    } catch (e) { setMsg((e as Error).message); }
    setFazendo("");
  };

  const ocupado = !!fazendo, atual = editando === null ? null : d.slides[editando];
  return (
    <section className="card mb" data-montador-ia="mesa">
      <div className="linha entre" style={{ gap: 8 }}><h2 style={{ margin: 0 }}>Montar com IA</h2><span className="selo espera">Teste: só você vê</span></div>
      <p className="mudo" style={{ margin: "4px 0 14px" }}>Mande as fotos e conte o assunto. A IA escolhe a ordem, monta no estilo da loja e escreve os textos. Depois é só ajustar.</p>

      <div className="linha" style={{ gap: 8, flexWrap: "wrap" }} data-fotos-ia>
        {d.fotos.map((f, i) => (
          <span key={i} style={{ position: "relative" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f} alt={`Foto ${i + 1}`} style={{ width: 84, height: 106, objectFit: "cover", borderRadius: 10, display: "block" }} />
            <button type="button" aria-label={`Tirar a foto ${i + 1}`} disabled={ocupado} onClick={() => mudarD({ fotos: d.fotos.filter((_, k) => k !== i) })}
              style={{ position: "absolute", top: 4, right: 4, width: 26, height: 26, borderRadius: 13, border: 0, background: "rgba(0,0,0,.65)", color: "#fff", cursor: "pointer" }}>×</button>
          </span>
        ))}
        {d.fotos.length < MAX_FOTOS && (
          <label className="btn s" aria-disabled={ocupado} style={{ cursor: "pointer", alignSelf: "center" }}>{fazendo === "fotos" ? "Abrindo…" : d.fotos.length ? "Colocar mais fotos" : "Escolher as fotos"}
            <input type="file" accept="image/*" multiple hidden disabled={ocupado} aria-label="Fotos para a IA montar" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; porFotos(l); }} /></label>
        )}
      </div>
      <div className="grade g3 mt" style={{ alignItems: "end" }}>
        <label className="texto-do-slide">Sobre o que é?
          <textarea rows={2} value={d.tema} placeholder="Ex.: um biquíni, três looks para a viagem" onChange={(e) => mudarD({ tema: e.target.value })} /></label>
        {posts.length > 0 && <label className="texto-do-slide">Para qual post?
          <select value={d.postId} onChange={(e) => { const p = posts.find((x) => x.id === e.target.value); mudarD({ postId: e.target.value, ...(p && !d.tema.trim() ? { tema: p.tema } : {}) }); }}>
            <option value="">Um post novo</option>
            {posts.map((p) => <option key={p.id} value={p.id}>{diaCurto(p.data)} · {p.tema}</option>)}
          </select></label>}
        <button type="button" className="btn p" disabled={ocupado || !d.fotos.length || !modelos.length} onClick={() => montar()}>{fazendo === "ia" ? "Montando…" : d.slides.length ? "Montar de novo" : "Criar com IA"}</button>
      </div>
      {fazendo === "ia" && <p className="mudo" role="status">A IA está olhando as fotos e montando os slides. Leva menos de um minuto.</p>}
      {aviso && <div className="aviso mt"><b>Sobre as fotos:</b> {aviso}</div>}
      {msg && <div className="aviso mt" role="status">{msg}</div>}

      {d.slides.length > 0 && (
        <div className="mt" data-carrossel-ia>
          <div className="linha mb" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
            <label className="texto-do-slide" style={{ flex: "1 1 280px" }}><b>Quer ajustar? É só pedir</b>
              <input type="text" value={pedido} maxLength={500} placeholder="Ex.: troca a capa pela foto 3 e tira o último slide" onChange={(e) => setPedido(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && pedido.trim() && !ocupado) montar(pedido.trim()); }} /></label>
            <button type="button" className="btn p" disabled={ocupado || !pedido.trim()} onClick={() => montar(pedido.trim())}>Pedir o ajuste</button>
            <button type="button" className="btn s" disabled={ocupado} onClick={() => montar("Monte de outro jeito: outra foto de capa, outra ordem e outros modelos no meio. Mantenha o assunto.")}>Me mostra outro jeito</button>
          </div>
          <TelaDoCarrossel slides={slides} mudarTexto={(i, k, t) => mudarSlide(i, (v) => ({ ...v, [k]: t }))}
            porFoto={async (i, k, f) => { const img = await lerFoto(f); mudarSlide(i, (v) => { const y = { ...v, [k]: img }; delete y[chaveAjuste(k)]; return y; }); return null; }}
            rascunho={{ estado, retomado, recomecar }} editando={editando} editar={setEditando} baixarUm={(i) => baixar([i])} ocupado={ocupado} avisarExemplo={false}
            tirar={async (i) => { if (await confirmar(`Tirar o slide ${i + 1} do carrossel?`)) { setEditando(null); mudarD({ slides: d.slides.filter((_, k) => k !== i) }); } }}
            editor={atual ? <ModeloEditor key={atual.uid} modelo={modelo(atual.modeloId)} rascunho={atual.v} sinc={sinc} aoMudar={(v) => setD((x) => ({ ...x, slides: x.slides.map((s) => (s.uid === atual.uid ? { ...s, v } : s)) }))} semBaixar /> : <></>}>
            <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}><span className="mudo">Acrescentar um slide:</span>
              {modelos.map((m) => <button key={m.id} type="button" className="chip" disabled={ocupado || d.slides.length >= 10} onClick={() => mudarD({ slides: [...d.slides, { uid: crypto.randomUUID(), modeloId: m.id, v: valoresPadrao(m) }] })}>{m.nome.split(" · ").pop()}</button>)}</div>
            <LegendaDoPost valor={d.legenda} mudar={(t) => mudarD({ legenda: t })} sugestao="" />
            {semFoto > 0 && <div className="aviso mt">{semFoto === 1 ? "Falta foto em 1 slide." : `Falta foto em ${semFoto} slides.`} Coloque a foto ou tire o slide antes de levar para o calendário.</div>}
            <div className="linha agenda-peca" style={{ gap: 8, flexWrap: "wrap", alignItems: "end", marginBottom: 8 }}>
              {post ? <span>Vai para o post de <b>{diaCurto(post.data)}</b> · {post.tema}</span> : <>
                {lojas.length > 1 && <label className="campo-mini">Loja<select value={agenda.loja} onChange={(e) => setAgenda({ ...agenda, loja: e.target.value })}><option value="">Escolha a loja</option>{lojas.map((l) => <option key={l}>{l}</option>)}</select></label>}
                <label className="campo-mini">Data da postagem<input type="date" value={agenda.data} onChange={(e) => setAgenda({ ...agenda, data: e.target.value })} /></label>
                <label className="campo-mini">Horário<input type="time" value={agenda.hora} onChange={(e) => setAgenda({ ...agenda, hora: e.target.value })} /></label></>}
              <button type="button" className="btn p" disabled={ocupado || !!feito || !data || semFoto > 0 || (!post && lojas.length > 1 && !agenda.loja)} onClick={colocar}>Colocar no calendário da loja</button>
              <button type="button" className="btn s" disabled={ocupado} onClick={() => baixar(d.slides.map((_, i) => i))}>Baixar ({d.slides.length} imagens)</button>
            </div>
            <small className="mudo">Nada é postado no Instagram. No calendário, a loja já vê o post e posta quando chegar a hora.</small>
            {feito && <div className="aviso ok mt linha entre" style={{ gap: 8, flexWrap: "wrap" }}><span>Pronto: o carrossel está no Conteúdo da semana, em {diaCurto(feito.data)}.</span>
              <span className="linha" style={{ gap: 6 }}><Link className="btn p peq" href={`/empresa/conteudo/post?id=${feito.id}`}>Ver o post</Link><button type="button" className="btn s peq" onClick={recomecar}>Montar outro</button></span></div>}
          </TelaDoCarrossel>
        </div>
      )}
    </section>
  );
}
