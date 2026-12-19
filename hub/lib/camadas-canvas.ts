// Camadas nos cards desenhados em canvas (Montador › Montar, datas comemorativas): o desenho é gravado em elementos
// (foto, texto, logo, traço, enfeite) e depois composto no canvas de verdade com o que a loja mudou em cada um
// (mover, aumentar, tirar do card, frente/trás). A imagem baixada é o próprio canvas: o que a loja vê é o que baixa.
// O modelo não muda: as mudanças ficam só no slide que a loja está montando.

export type Ajuste = { dx: number; dy: number; s: number; fora?: boolean };
export type Edicao = { el?: Record<string, Ajuste>; ordem?: string[] };
export type Caixa = { x: number; y: number; w: number; h: number };
type Op = { t: "set"; k: string; v: unknown } | { t: "call"; k: string; a: unknown[] };
export type ElementoCanvas = { id: string; nome: string; ops: Op[]; temPaint: boolean; caixa?: Caixa | null; ini?: number };

const PINTA = new Set(["fill", "stroke", "fillRect", "strokeRect", "fillText", "strokeText", "drawImage", "clearRect", "putImageData"]);
const CAMINHO = new Set(["beginPath", "rect", "arc", "arcTo", "moveTo", "lineTo", "roundRect", "ellipse", "bezierCurveTo", "quadraticCurveTo"]);
const ESTADO = ["fillStyle", "strokeStyle", "font", "textAlign", "textBaseline", "lineWidth", "lineCap", "lineJoin", "globalAlpha", "globalCompositeOperation",
  "filter", "shadowColor", "shadowBlur", "shadowOffsetX", "shadowOffsetY", "letterSpacing", "direction"] as const;

/** Grava o que é desenhado em `real` (um canvas de rascunho), separado em elementos. */
export function gravar(real: CanvasRenderingContext2D) {
  const els: ElementoCanvas[] = [];
  let atual: ElementoCanvas | null = null;
  let emGrupo = 0, profundidade = 0, anterior: ElementoCanvas | null = null;
  const contagem: Record<string, number> = {};
  const r = real as unknown as Record<string, unknown>;
  const novo = (): ElementoCanvas => {
    // Começa com o estado de agora (cores, letra, posição), para o elemento sair igual sozinho ou fora de ordem.
    const ops: Op[] = ESTADO.filter((k) => k in real).map((k) => ({ t: "set" as const, k, v: r[k] }));
    ops.push({ t: "call", k: "setTransform", a: [real.getTransform()] });
    return { id: "", nome: "", ops, temPaint: false, ini: ops.length };
  };
  const fechar = (nome: string) => {
    if (!atual) return;
    if (atual.temPaint) {
      const base = nome || "Enfeite";
      const n = (contagem[base] = (contagem[base] ?? 0) + 1);
      atual.id = `${base.replace(/\s.*$/, "").toLowerCase()}-${n}`;
      atual.nome = atual.nome || base;
      els.push(atual); anterior = atual;
    }
    atual = null;
  };
  const gravarOp = (op: Op) => { (atual ??= novo()).ops.push(op); };
  const x = new Proxy(real, {
    get(alvo, k: string) {
      const v = (alvo as unknown as Record<string, unknown>)[k];
      if (typeof v !== "function") return v;
      return (...a: unknown[]) => {
        const res = (v as (...b: unknown[]) => unknown).apply(alvo, a);
        if (k === "measureText" || k === "getTransform" || k.startsWith("create") || k === "isPointInPath" || k === "getImageData" || k === "getLineDash") return res;
        const solto = emGrupo === 0;
        // Pincelada que continua o caminho anterior (fill e depois stroke): fica no mesmo elemento.
        if (solto && profundidade === 0 && PINTA.has(k) && (k === "fill" || k === "stroke") && (!atual || !atual.ops.some((o) => o.t === "call" && CAMINHO.has(o.k))) && anterior) {
          // As trocas de cor e de traço feitas antes da pincelada vão junto com ela.
          if (atual) { anterior.ops.push(...atual.ops.slice(atual.ini ?? 0)); atual = null; }
          anterior.ops.push({ t: "call", k, a }); return res;
        }
        gravarOp({ t: "call", k, a });
        if (PINTA.has(k)) atual!.temPaint = true;
        if (solto) {
          if (k === "save") profundidade++;
          if (k === "restore") { profundidade = Math.max(0, profundidade - 1); if (profundidade === 0) fechar("Enfeite"); }
          else if (profundidade === 0 && PINTA.has(k)) fechar(k === "fillText" || k === "strokeText" ? "Texto" : k === "drawImage" ? "Imagem" : "Enfeite");
        }
        return res;
      };
    },
    set(alvo, k: string, v) {
      (alvo as unknown as Record<string, unknown>)[k] = v;
      // Grava o valor que ficou de verdade (a troca de letras do Montador muda a fonte e o espaçamento ao gravar).
      gravarOp({ t: "set", k, v: (alvo as unknown as Record<string, unknown>)[k] });
      if (k === "font" && "letterSpacing" in alvo) gravarOp({ t: "set", k: "letterSpacing", v: alvo.letterSpacing });
      return true;
    },
  }) as CanvasRenderingContext2D;
  /** Uma função de desenho que vira um elemento só (foto, texto, logo). O nome pode vir dos argumentos. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const grupo = <F extends (...a: any[]) => any>(nome: string | ((...a: any[]) => string), fn: F): F => ((...a: Parameters<F>): ReturnType<F> => {
    const solto = emGrupo === 0 && profundidade === 0;
    if (solto) { if (atual?.temPaint) fechar("Enfeite"); }
    emGrupo++;
    try { return fn(...a); }
    finally {
      emGrupo--;
      if (solto && atual) { const n = typeof nome === "function" ? nome(...a) : nome; atual.nome = n; fechar(n.split(" ")[0]); }
    }
  }) as F;
  const terminar = () => { fechar("Enfeite"); return els; };
  return { x, grupo, terminar };
}

/** Nome curto de um texto para a lista de camadas. */
export const nomeTexto = (t: unknown) => { const s = String(t ?? "").replace(/[*|]/g, " ").replace(/\s+/g, " ").trim(); return s ? `Texto “${s.length > 18 ? s.slice(0, 17) + "…" : s}”` : "Texto"; };

function repetir(ctx: CanvasRenderingContext2D, e: ElementoCanvas, extra: DOMMatrix | null) {
  const c = ctx as unknown as Record<string, unknown>;
  ctx.save();
  for (const op of e.ops) {
    if (op.t === "set") { try { c[op.k] = op.v; } catch { /* propriedade só de leitura */ } continue; }
    if (op.k === "setTransform" && extra) { ctx.setTransform(extra.multiply(op.a[0] as DOMMatrix)); continue; }
    (c[op.k] as (...a: unknown[]) => unknown).apply(ctx, op.a);
  }
  ctx.restore();
}

/** Onde o elemento pinta (procurado numa cópia pequena do desenho). */
export function caixaDe(e: ElementoCanvas, w: number, h: number): Caixa | null {
  if (e.caixa !== undefined) return e.caixa;
  const k = 0.25, cw = Math.ceil(w * k), ch = Math.ceil(h * k);
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext("2d", { willReadFrequently: true }); if (!ctx) return null;
  repetir(ctx, e, new DOMMatrix().scale(k, k));
  const px = ctx.getImageData(0, 0, cw, ch).data;
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (px[(y * cw + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  e.caixa = x1 < 0 ? null : { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k };
  return e.caixa;
}

/** Matriz do ajuste: mover e aumentar a partir do centro do elemento. */
export function matrizDe(e: ElementoCanvas, a: Ajuste | undefined, w: number, h: number): DOMMatrix | null {
  if (!a || (!a.dx && !a.dy && a.s === 1)) return null;
  let m = new DOMMatrix().translate(a.dx, a.dy);
  if (a.s !== 1) { const c = caixaDe(e, w, h); if (c) m = m.translate(c.x + c.w / 2, c.y + c.h / 2).scale(a.s, a.s).translate(-(c.x + c.w / 2), -(c.y + c.h / 2)); }
  return m;
}

/** A ordem de trás para frente, com o que a loja mudou. */
export function emOrdem(els: ElementoCanvas[], ed?: Edicao) {
  const ordem = ed?.ordem ?? [];
  if (!ordem.length) return els;
  // Quem está na lista segue a lista; quem não está fica logo depois do vizinho de origem.
  let ultimo = -1;
  const chave = els.map((e, i) => { const j = ordem.indexOf(e.id); if (j >= 0) { ultimo = j; return j; } return ultimo + 0.5 + i / 1e4; });
  return els.map((e, i) => ({ e, k: chave[i] })).sort((a, b) => a.k - b.k).map((x) => x.e);
}

/** Compõe os elementos no canvas de verdade com as mudanças da loja. */
export function compor(ctx: CanvasRenderingContext2D, els: ElementoCanvas[], ed: Edicao | undefined, w: number, h: number) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); ctx.restore();
  for (const e of emOrdem(els, ed)) {
    const a = ed?.el?.[e.id];
    if (a?.fora) continue;
    repetir(ctx, e, matrizDe(e, a, w, h));
  }
}

/** Caixa do elemento já com o ajuste (para escolher com o dedo e desenhar a marcação). */
export function caixaNaTela(e: ElementoCanvas, a: Ajuste | undefined, w: number, h: number): Caixa | null {
  const c = caixaDe(e, w, h); if (!c) return null;
  const m = matrizDe(e, a, w, h); if (!m) return c;
  const p1 = m.transformPoint({ x: c.x, y: c.y }), p2 = m.transformPoint({ x: c.x + c.w, y: c.y + c.h });
  return { x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), w: Math.abs(p2.x - p1.x), h: Math.abs(p2.y - p1.y) };
}
