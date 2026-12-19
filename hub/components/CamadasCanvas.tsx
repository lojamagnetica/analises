"use client";

// Editor livre (como no Canva) para os cards desenhados em canvas: Montador › Montar e datas comemorativas.
// Toque escolhe o elemento (texto, foto, logo, traço, enfeite); arrastar muda de lugar; a bolinha do canto muda o tamanho;
// a barra traz para frente/trás e tira do card. As mudanças vão para a `edicao` do slide (o modelo não muda)
// e o canvas é a própria imagem baixada: o que a loja vê é o que baixa.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { caixaNaTela, emOrdem, type Ajuste, type Caixa, type Edicao, type ElementoCanvas } from "@/lib/camadas-canvas";

const A0: Ajuste = { dx: 0, dy: 0, s: 1 };
type Camada = { id: string; nome: string; grande: boolean; fora: boolean };

export function CamadasCanvas({ canvas, els, edicao, mudar, aoTocar, children, largura = 420 }: {
  canvas: RefObject<HTMLCanvasElement | null>;
  /** Os elementos do último desenho (desenhar() devolve). */
  els: RefObject<ElementoCanvas[]>;
  edicao: Edicao | undefined;
  mudar: (e: Edicao) => void;
  /** Toque sem arrastar, em pixels do canvas (ex.: escolher a cor de uma área). */
  aoTocar?: (x: number, y: number) => void;
  children: ReactNode;
  largura?: number;
}) {
  const ed = edicao ?? {};
  const edRef = useRef(ed); edRef.current = ed;
  const [sel, setSel] = useState<string | null>(null);
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const [camadas, setCamadas] = useState<Camada[]>([]);
  const capa = useRef<HTMLDivElement>(null);
  const toque = useRef<{ modo: "mover" | "tamanho" | "nada"; id: string; x: number; y: number; a: Ajuste; dist: number; moveu: boolean } | null>(null);

  const medidas = () => { const cv = canvas.current; return cv ? { w: cv.width, h: cv.height } : { w: 1080, h: 1350 }; };
  const ajuste = (id: string) => ({ ...A0, ...(edRef.current.el?.[id] ?? {}) });
  const gravar = (id: string, a: Partial<Ajuste> | null) => {
    const el = { ...(edRef.current.el ?? {}) };
    if (a === null) delete el[id]; else { const n = { ...ajuste(id), ...a }; if (!n.dx && !n.dy && n.s === 1 && !n.fora) delete el[id]; else el[id] = n; }
    mudar({ ...edRef.current, el });
  };

  // Depois de cada desenho: a caixa do escolhido e a lista de camadas (de cima para baixo).
  useEffect(() => {
    const r = requestAnimationFrame(() => {
      const { w, h } = medidas();
      const lista = emOrdem(els.current ?? [], edRef.current).map((e) => {
        const c = caixaNaTela(e, ajuste(e.id), w, h);
        return { id: e.id, nome: e.nome, grande: !!c && c.w * c.h >= w * h * 0.8, fora: !!edRef.current.el?.[e.id]?.fora };
      });
      setCamadas((v) => (JSON.stringify(v) === JSON.stringify(lista) ? v : lista));
      const e = sel ? els.current?.find((x) => x.id === sel) : null;
      const c = e && !edRef.current.el?.[e.id]?.fora ? caixaNaTela(e, ajuste(e.id), w, h) : null;
      setCaixa((v) => (JSON.stringify(v) === JSON.stringify(c) ? v : c));
    });
    return () => cancelAnimationFrame(r);
  });

  const noCanvas = (ev: React.PointerEvent) => {
    const b = capa.current!.getBoundingClientRect(), { w, h } = medidas();
    return { x: ((ev.clientX - b.left) * w) / b.width, y: ((ev.clientY - b.top) * h) / b.height, k: w / b.width };
  };
  const acertar = (x: number, y: number) => {
    const { w, h } = medidas();
    const pegos = emOrdem(els.current ?? [], edRef.current).filter((e) => !edRef.current.el?.[e.id]?.fora)
      .map((e) => ({ e, c: caixaNaTela(e, ajuste(e.id), w, h) }))
      .filter(({ c }) => c && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h).reverse();
    // O de cima primeiro; o fundo grande só se não houver outro no ponto.
    return pegos.find(({ c }) => c!.w * c!.h < w * h * 0.8) ?? pegos[0];
  };
  const baixo = (ev: React.PointerEvent<HTMLDivElement>) => {
    const p = noCanvas(ev);
    if ((ev.target as HTMLElement).dataset.alca && sel && caixa) {
      toque.current = { modo: "tamanho", id: sel, x: p.x, y: p.y, a: ajuste(sel), dist: Math.max(20, Math.hypot(caixa.w, caixa.h) / 2 / ajuste(sel).s), moveu: false };
    } else {
      const achou = acertar(p.x, p.y);
      if (!achou) { setSel(null); toque.current = { modo: "nada", id: "", x: p.x, y: p.y, a: A0, dist: 1, moveu: false }; }
      else {
        const { w, h } = medidas();
        const grande = achou.c!.w * achou.c!.h >= w * h * 0.8;
        const ja = sel === achou.e.id;
        setSel(achou.e.id);
        toque.current = { modo: grande && !ja ? "nada" : "mover", id: achou.e.id, x: p.x, y: p.y, a: ajuste(achou.e.id), dist: 1, moveu: false };
      }
    }
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
  };
  const mover = (ev: React.PointerEvent<HTMLDivElement>) => {
    const t = toque.current; if (!t) return;
    const p = noCanvas(ev);
    if (Math.hypot(p.x - t.x, p.y - t.y) > 4 * p.k) t.moveu = true;
    if (!t.moveu || t.modo === "nada") return;
    if (t.modo === "mover") gravar(t.id, { dx: t.a.dx + p.x - t.x, dy: t.a.dy + p.y - t.y });
    else { const delta = (p.x - t.x + p.y - t.y) / 2; gravar(t.id, { s: Math.min(4, Math.max(0.2, (t.a.s * (t.dist * t.a.s + delta)) / (t.dist * t.a.s))) }); }
  };
  const solto = (ev: React.PointerEvent<HTMLDivElement>) => {
    const t = toque.current; toque.current = null;
    if (t && !t.moveu && t.modo !== "tamanho" && aoTocar) { const p = noCanvas(ev); aoTocar(p.x, p.y); }
  };

  const visiveis = camadas.filter((c) => !c.fora);
  const ordem = (id: string, passo: "topo" | "tras") => {
    const ids = visiveis.map((c) => c.id);
    const i = ids.indexOf(id); if (i < 0) return;
    ids.splice(i, 1); ids.splice(passo === "topo" ? ids.length : Math.max(0, i - 1), 0, id);
    // A lista guarda todos (também os que estão fora), para a ordem não se perder ao voltar com um.
    const fora = camadas.filter((c) => c.fora).map((c) => c.id);
    mudar({ ...edRef.current, ordem: [...fora, ...ids] });
  };
  const escolhida = visiveis.find((c) => c.id === sel);
  const a = escolhida ? ajuste(escolhida.id) : A0;
  const mexeu = a.dx !== 0 || a.dy !== 0 || a.s !== 1;
  const { w, h } = medidas();
  const pct = (v: number, t: number) => `${(v / t) * 100}%`;

  return (
    <>
      <div style={{ position: "relative", width: "100%", maxWidth: largura }}>
        {children}
        <div ref={capa} className="camadas-capa" onPointerDown={baixo} onPointerMove={mover} onPointerUp={solto} onPointerCancel={() => { toque.current = null; }}
          aria-label="Toque num elemento do card para escolher" style={{ position: "absolute", inset: 0, touchAction: "none", cursor: escolhida ? "move" : "pointer" }}>
          {caixa && escolhida && (
            <>
              <div style={{ position: "absolute", left: pct(caixa.x, w), top: pct(caixa.y, h), width: pct(caixa.w, w), height: pct(caixa.h, h), outline: "2px solid #D9481A", outlineOffset: 2, pointerEvents: "none" }} />
              <div data-alca="1" aria-label="Arraste para aumentar ou diminuir" style={{ position: "absolute", width: 26, height: 26, borderRadius: "50%", background: "#fff", border: "3px solid #D9481A", boxSizing: "border-box",
                left: `calc(${pct(Math.min(w, caixa.x + caixa.w), w)} - 13px)`, top: `calc(${pct(Math.min(h, caixa.y + caixa.h), h)} - 13px)`, cursor: "nwse-resize", touchAction: "none" }} />
            </>
          )}
        </div>
      </div>
      <div className="editor-elemento" style={{ width: "100%", maxWidth: largura }}>
        {escolhida ? (
          <div className="card" style={{ padding: 12, display: "grid", gap: 8 }}>
            <div className="linha entre" style={{ gap: 8 }}><b style={{ fontSize: "var(--fs-texto-p)" }}>{escolhida.nome}</b>
              <button type="button" className="livre-volta" onClick={() => setSel(null)}>fechar</button></div>
            <div className="livres">
              <span className="livre-par"><small>Tamanho</small>
                <button type="button" aria-label="Diminuir o elemento" onClick={() => gravar(escolhida.id, { s: Math.max(0.2, +(a.s - 0.08).toFixed(2)) })}>−</button>
                <button type="button" aria-label="Aumentar o elemento" onClick={() => gravar(escolhida.id, { s: Math.min(4, +(a.s + 0.08).toFixed(2)) })}>+</button></span>
              <span className="livre-par"><small>Camada</small>
                <button type="button" aria-label="Trazer para a frente" onClick={() => ordem(escolhida.id, "topo")}>Frente</button>
                <button type="button" aria-label="Mandar para trás" onClick={() => ordem(escolhida.id, "tras")}>Trás</button></span>
            </div>
            <div className="linha" style={{ gap: 12, flexWrap: "wrap" }}>
              <button type="button" className="btn s peq" onClick={() => { gravar(escolhida.id, { fora: true }); setSel(null); }}>Excluir do card</button>
              {mexeu && <button type="button" className="livre-volta" onClick={() => gravar(escolhida.id, { dx: 0, dy: 0, s: 1 })}>Voltar ao lugar</button>}
            </div>
          </div>
        ) : <small className="mudo">Toque num elemento do card para mover, mudar o tamanho ou excluir. Os textos você muda nos campos.</small>}
        {visiveis.length > 0 && (
          <details className="mt">
            <summary style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Camadas do card ({visiveis.length})</summary>
            <small className="mudo">De cima para baixo. Toque para escolher, mesmo o que ficou escondido embaixo de outro.</small>
            <div className="chips mt">
              {[...visiveis].reverse().map((c) => <button key={c.id} type="button" className={`chip${sel === c.id ? " escolhido" : ""}`} onClick={() => setSel(c.id)}>{c.nome}</button>)}
            </div>
          </details>
        )}
        {camadas.some((c) => c.fora) && (
          <div className="mt" style={{ fontSize: "var(--fs-apoio)" }}>
            <span className="mudo">Fora do card: </span>
            {camadas.filter((c) => c.fora).map((c, i) => <span key={c.id}>{i > 0 && " · "}{c.nome} <button type="button" className="livre-volta" onClick={() => { gravar(c.id, { fora: false }); setSel(c.id); }}>voltar</button></span>)}
          </div>
        )}
      </div>
    </>
  );
}
