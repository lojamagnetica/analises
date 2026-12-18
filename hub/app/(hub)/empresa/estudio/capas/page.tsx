"use client";

// Capas de reel da Camilla: editar foto, enquadramento, fundo da identidade e texto, e baixar em 1080×1920.
import { useEffect, useRef, useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { Ampliar } from "@/components/Ampliar";
import { MinhaArea } from "@/components/MinhaArea";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { baixarCanvas } from "@/lib/montador";
import { apagarDoc } from "@/lib/estudio";
import { guardarFoto, lerFotos, listarFotos, type FotoMini } from "@/lib/conteudo-casa";
import { CAPA_NOVA, ENSAIO, FUNDOS, fotoNoSite, caixaFoto, desenhar, imagem, listarCapas, prepararFoto, salvarCapa, type Capa, type CapaDoc } from "@/lib/capas-reel";

function Previa({ capa, foto, largura = 150, aoArrastar, aoAbrir }: { capa: Capa; foto: string | null; largura?: number; aoArrastar?: (dx: number, dy: number) => void; aoAbrir?: (src: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { if (ref.current) desenhar(ref.current, capa, foto).catch(() => null); }, [capa, foto]);
  return (
    <canvas ref={ref} width={1080} height={1920} aria-label="Prévia da capa"
      style={{ width: largura, maxWidth: "100%", aspectRatio: "9 / 16", borderRadius: 10, display: "block", touchAction: aoArrastar ? "none" : undefined, cursor: aoArrastar ? "grab" : aoAbrir ? "zoom-in" : undefined, background: "#121720" }}
      onClick={() => { if (aoAbrir && ref.current) aoAbrir(ref.current.toDataURL("image/jpeg", 0.9)); }}
      onPointerDown={(e) => { if (!aoArrastar) return; arrasto.current = { x: e.clientX, y: e.clientY }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (!aoArrastar || !arrasto.current) return; const esc = 1080 / largura; aoArrastar((e.clientX - arrasto.current.x) * esc, (e.clientY - arrasto.current.y) * esc); arrasto.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={() => { arrasto.current = null; }} />
  );
}

function Editor({ doc, fotos, galeria, aoSalvar, aoFechar, aoNovaFoto }: {
  doc: CapaDoc | null; fotos: Record<string, string>; galeria: FotoMini[];
  aoSalvar: () => void; aoFechar: () => void; aoNovaFoto: (id: string, dados: string) => void;
}) {
  const [c, setC] = useState<Capa>(doc?.capa ?? { ...CAPA_NOVA, foto: galeria[0]?.id ?? null });
  const [ref, setRef] = useState(doc?.ref ?? "");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [grande, setGrande] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const muda = (p: Partial<Capa>) => setC((a) => ({ ...a, ...p }));
  const foto = c.foto ? fotos[c.foto] ?? null : null;

  // Arrastar na prévia move a foto: converte os pixels em -1..1 conforme a sobra da foto.
  const arrastar = async (dx: number, dy: number) => {
    if (c.fundo !== "foto" || !foto) return;
    const im = await imagem(foto); const b = caixaFoto(im.naturalWidth, im.naturalHeight, c);
    setC((a) => ({ ...a, x: Math.max(-1, Math.min(1, a.x + (b.dw > 1080 ? (2 * dx) / (b.dw - 1080) : 0))), y: Math.max(-1, Math.min(1, a.y + (b.dh > 1440 ? (2 * dy) / (b.dh - 1440) : 0))) }));
  };

  const subir = async (f: File | undefined) => {
    if (!f) return; setOcupado(true); setMsg("");
    try { const { dados, mini } = await prepararFoto(f); const id = await guardarFoto("camilla", f.name, dados, mini); aoNovaFoto(id, dados); muda({ foto: id, fundo: "foto", x: 0, y: 0, zoom: 1 }); }
    catch (e) { setMsg((e as Error).message); } finally { setOcupado(false); }
  };

  const salvar = async () => {
    setOcupado(true); setMsg("");
    try { await salvarCapa(doc?.id ?? null, c, ref.trim() || null, doc?.ordem ?? 0); setMsg("Capa salva."); aoSalvar(); }
    catch (e) { setMsg((e as Error).message); } finally { setOcupado(false); }
  };

  const baixar = async () => {
    const cv = document.createElement("canvas"); await desenhar(cv, c, foto);
    await baixarCanvas(cv, `capa-${(ref || c.l2 || "reel").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`);
  };

  return (
    <div className="card mb">
      <div className="linha entre mb"><h2 style={{ margin: 0 }}>{doc ? "Editar capa" : "Nova capa"}</h2><button type="button" className="btn s peq" onClick={aoFechar}>Fechar</button></div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 300px) 1fr", gap: 20, alignItems: "start" }} className="capas-editor">
        <div>
          <Previa capa={c} foto={foto} largura={280} aoArrastar={arrastar} />
          <canvas ref={canvas} hidden />
          <button type="button" className="btn s peq" style={{ marginTop: 8 }} onClick={async () => { const cv = document.createElement("canvas"); await desenhar(cv, c, foto); setGrande(cv.toDataURL("image/jpeg", 0.9)); }}>Ver grande</button>
          <Ampliar itens={grande ? [{ src: grande, nome: "Prévia da capa" }] : []} indice={grande ? 0 : null} aoMudar={(i) => { if (i === null) setGrande(null); }} aoBaixar={() => baixar()} />
          {c.fundo === "foto" && <p className="ajuda" style={{ marginTop: 6 }}>Arraste a foto na prévia para enquadrar. A parte entre as faixas escuras é a que aparece no grid.</p>}
        </div>
        <div>
          <label className="rotulo">Fundo</label>
          <div className="chips" style={{ marginBottom: 10 }}>
            {FUNDOS.map((f) => <button key={f.id} type="button" className={`chip${c.fundo === f.id ? " escolhido" : ""}`} aria-pressed={c.fundo === f.id} onClick={() => muda({ fundo: f.id })}>{f.nome}</button>)}
          </div>
          {c.fundo === "foto" && (
            <>
              <label className="rotulo">Foto</label>
              <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6 }}>
                {galeria.map((g) => (
                  <button key={g.id} type="button" onClick={() => muda({ foto: g.id, x: 0, y: 0, zoom: 1 })} aria-label={`Usar a foto ${g.nome ?? ""}`}
                    style={{ flex: "none", padding: 0, border: c.foto === g.id ? "3px solid var(--accent)" : "1px solid var(--line)", borderRadius: 8, overflow: "hidden", width: 64, height: 64, background: "none" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {g.mini ? <img src={g.mini} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                  </button>
                ))}
              </div>
              <label className="btn s peq" style={{ display: "inline-block", marginBottom: 10 }}>
                {ocupado ? "Subindo…" : "Subir outra foto"}
                <input type="file" accept="image/*" hidden onChange={(e) => subir(e.target.files?.[0])} />
              </label>
              <label className="marcar"><input type="checkbox" checked={c.pb} onChange={(e) => muda({ pb: e.target.checked })} /><span>Preto e branco</span></label>
              <label className="rotulo">Zoom</label>
              <input type="range" style={{ width: "100%" }} aria-label="Zoom" min={1} max={3} step={0.01} value={c.zoom} onChange={(e) => muda({ zoom: Number(e.target.value) })} />
              <div className="grade g2" style={{ gap: "0 10px" }}>
                <div><label className="rotulo">Para os lados</label><input type="range" style={{ width: "100%" }} aria-label="Para os lados" min={-1} max={1} step={0.01} value={c.x} onChange={(e) => muda({ x: Number(e.target.value) })} /></div>
                <div><label className="rotulo">Para cima e para baixo</label><input type="range" style={{ width: "100%" }} aria-label="Para cima e para baixo" min={-1} max={1} step={0.01} value={c.y} onChange={(e) => muda({ y: Number(e.target.value) })} /></div>
              </div>
            </>
          )}
          <label className="rotulo">Etiqueta</label><input type="text" aria-label="Etiqueta" value={c.etiqueta} onChange={(e) => muda({ etiqueta: e.target.value })} />
          <label className="rotulo">Primeira linha (fina)</label><input type="text" aria-label="Primeira linha (fina)" value={c.l1} onChange={(e) => muda({ l1: e.target.value })} />
          <label className="rotulo">Segunda linha (em negrito)</label><input type="text" aria-label="Segunda linha (em negrito)" value={c.l2} onChange={(e) => muda({ l2: e.target.value })} />
          <label className="rotulo">Altura do texto</label>
          <input type="range" style={{ width: "100%" }} aria-label="Altura do texto" min={300} max={1500} step={10} value={c.altura} onChange={(e) => muda({ altura: Number(e.target.value) })} />
          <label className="rotulo">De qual reel é (para você achar depois)</label><input type="text" aria-label="De qual reel é" value={ref} placeholder="Ex.: reel do 13º, 16/12" onChange={(e) => setRef(e.target.value)} />
          {msg && <div className={`aviso mt${msg === "Capa salva." ? " ok" : ""}`}>{msg}</div>}
          <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn p" disabled={ocupado} onClick={salvar}>Salvar capa</button>
            <button type="button" className="btn s" onClick={baixar}>Baixar a imagem</button>
            {doc && <button type="button" className="btn s" disabled={ocupado} onClick={async () => { setOcupado(true); try { await salvarCapa(null, c, ref ? `${ref} (cópia)` : null, doc.ordem); aoSalvar(); setMsg("Cópia criada."); } finally { setOcupado(false); } }}>Duplicar</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CapasReel() {
  const { estudio, aprova } = useEquipe();
  const pode = estudio && aprova;
  const { dados, recarregar } = useDados(async () => {
    if (!pode) return null;
    const [capas, galeria] = await Promise.all([listarCapas(), listarFotos("camilla")]);
    const ids = [...new Set(capas.map((c) => c.capa.foto).filter((f): f is string => !!f && !fotoNoSite(f)))];
    return { capas, galeria: [...galeria, ...ENSAIO], fotos: { ...Object.fromEntries(ENSAIO.map((e) => [e.id, e.id])), ...(await lerFotos(ids)) } };
  }, [pode]);
  const [aberta, setAberta] = useState<CapaDoc | "nova" | null>(null);
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [galeriaExtra, setGaleriaExtra] = useState<FotoMini[]>([]);
  const [carregandoFoto, setCarregandoFoto] = useState<Record<string, string>>({});
  const [grande, setGrande] = useState<{ src: string; nome: string } | null>(null);

  // A galeria traz só as miniaturas; a foto inteira vem quando ela é escolhida no editor.
  const fotos = { ...(dados?.fotos ?? {}), ...carregandoFoto, ...extras };
  const galeria = [...galeriaExtra, ...(dados?.galeria ?? [])];
  const aberto = aberta === "nova" ? null : aberta;
  useEffect(() => {
    if (!aberta) return;
    const faltam = galeria.map((g) => g.id).filter((id) => !fotos[id] && !fotoNoSite(id));
    if (faltam.length) lerFotos(faltam).then((f) => setCarregandoFoto((a) => ({ ...a, ...f }))).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta, galeria.length]);

  // Baixa a capa direto da lista, sem abrir o editor.
  const baixarCapa = async (d: CapaDoc) => {
    const f = d.capa.foto ? fotos[d.capa.foto] ?? (await lerFotos([d.capa.foto]))[d.capa.foto] ?? null : null;
    const cv = document.createElement("canvas"); await desenhar(cv, d.capa, f);
    const nome = (d.ref || d.capa.l2 || "reel").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    await baixarCanvas(cv, `capa-${nome}.png`);
  };

  if (!pode) return <><Titulo titulo="Capas de reel" /><div className="card"><p className="mudo" style={{ margin: 0 }}>Área particular da Camilla.</p></div></>;
  if (!dados) return <Carregando />;

  return (
    <>
      <MinhaArea aba="capas" />
      <p className="ajuda mb">As capas dos seus reels, já na identidade nova. Troque a foto, enquadre, mude o fundo para uma arte do pack ou ajuste o texto, salve e baixe para trocar a capa no Instagram (no reel: ··· › Editar › Editar capa).</p>
      {aberta ? (
        <Editor key={aberto?.id ?? "nova"} doc={aberto} fotos={fotos} galeria={galeria}
          aoSalvar={() => { recarregar(); }} aoFechar={() => setAberta(null)}
          aoNovaFoto={(id, d) => { setExtras((a) => ({ ...a, [id]: d })); setGaleriaExtra((a) => [{ id, nome: null, mini: d }, ...a]); }} />
      ) : (
        <button type="button" className="btn p mb" onClick={() => setAberta("nova")}>+ Nova capa</button>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 14 }}>
        {dados.capas.map((d) => (
          <div key={d.id} className="card" style={{ padding: 10, display: "grid", gap: 8 }}>
            <Previa capa={d.capa} foto={d.capa.foto ? fotos[d.capa.foto] ?? null : null} aoAbrir={(src) => setGrande({ src, nome: d.ref ?? d.titulo })} />
            <small style={{ fontWeight: 600 }}>{d.ref ?? d.titulo}</small>
            <div className="linha" style={{ gap: 6 }}>
              <button type="button" className="btn p peq" onClick={() => { setAberta(d); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
              <button type="button" className="btn s peq" onClick={() => baixarCapa(d)}>Baixar</button>
              <button type="button" className="btn s peq" onClick={async () => { if (!(await confirmar("Excluir esta capa?"))) return; await apagarDoc(d.id); recarregar(); }}>Excluir</button>
            </div>
          </div>
        ))}
        {!dados.capas.length && <p className="mudo">Nenhuma capa ainda.</p>}
      </div>
      <Ampliar itens={grande ? [grande] : []} indice={grande ? 0 : null} aoMudar={(i) => { if (i === null) setGrande(null); }} />
    </>
  );
}
