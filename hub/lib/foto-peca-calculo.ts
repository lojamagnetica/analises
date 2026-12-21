// Acabamento da foto tratada: fundo na cor exata da marca, peça no centro e margem igual em todas as fotos.
// Contas puras (sem tela), para testar no Node.
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
export type Caixa = { x: number; y: number; w: number; h: number };

export const corHex = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** De 0 a 1, sem degrau, entre dois pontos. */
const suave = (t: number, de: number, ate: number) => { const x = Math.min(1, Math.max(0, (t - de) / (ate - de))); return x * x * (3 - 2 * x); };

/** Leva o fundo para a cor exata. Muda a imagem no lugar e devolve a caixa da peça.
 *  null: os cantos não são um fundo liso, então não mexe em nada.
 *  Não recorta: a luz é acertada aos poucos, tanto menos quanto mais longe da cor do fundo. Assim tule e renda não ganham
 *  buraco nem serrilhado, e a cor da peça (longe do fundo) fica como está. */
export function acertarFundo(img: Pixels, hex: string): Caixa | null {
  const { data: d, width: w, height: h } = img, cor = corHex(hex);
  const canto = (cx: number, cy: number) => {
    const s = [0, 0, 0], n = 12;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = ((cy ? h - 1 - j : j) * w + (cx ? w - 1 - i : i)) * 4; for (let c = 0; c < 3; c++) s[c] += d[k + c]; }
    return s.map((v) => Math.max(1, v / (n * n)));
  };
  const [a, b, c2, e] = [canto(0, 0), canto(1, 0), canto(0, 1), canto(1, 1)];
  if ([b, c2, e].some((q) => Math.max(...q.map((v, i) => Math.abs(v - a[i]))) > 40)) return null;
  const lin = new Uint32Array(h), col = new Uint32Array(w), f = [0, 0, 0];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    // O fundo esperado em cada ponto sai dos 4 cantos (acompanha um degradê leve).
    const u = i / (w - 1), v = j / (h - 1), k = (j * w + i) * 4;
    let t = 0;
    for (let c = 0; c < 3; c++) { f[c] = (a[c] * (1 - u) + b[c] * u) * (1 - v) + (c2[c] * (1 - u) + e[c] * u) * v; t = Math.max(t, Math.abs(d[k + c] - f[c])); }
    if (t > 10) { lin[j]++; col[i]++; }
    const luz = 1 - suave(t, 12, 60), resto = suave(t, 2, 10);
    if (luz <= 0) continue;
    for (let c = 0; c < 3; c++) {
      const certo = d[k + c] * (cor[c] / f[c]), limpo = cor[c] + (certo - cor[c]) * resto; // o grão do fundo some
      d[k + c] = Math.round(d[k + c] * (1 - luz) + limpo * luz);
    }
  }
  // Caixa da peça: linha ou coluna conta quando tem mais que um pontinho solto.
  const min = Math.max(2, Math.round(Math.min(w, h) * 0.004));
  const pontas = (v: Uint32Array) => { let x = 0, y = v.length - 1; while (x < v.length && v[x] < min) x++; while (y > x && v[y] < min) y--; return [x, y]; };
  const [x0, x1] = pontas(col), [y0, y1] = pontas(lin);
  if (x0 >= x1 || y0 >= y1) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** A peça encosta na borda da foto: um pedaço dela ficou de fora. */
export const cortada = (c: Caixa, largura: number, altura: number) => c.x <= 1 || c.y <= 1 || c.x + c.w >= largura - 1 || c.y + c.h >= altura - 1;

/** Onde a peça entra na foto final: inteira, no centro, com a mesma margem (8% de cada lado). */
export function encaixar(c: Caixa, largura: number, altura: number, margem = 0.08): Caixa {
  const k = Math.min((largura * (1 - 2 * margem)) / c.w, (altura * (1 - 2 * margem)) / c.h);
  const w = c.w * k, h = c.h * k;
  return { x: (largura - w) / 2, y: (altura - h) / 2, w, h };
}

/** A cor média da borda e quanto dela (0 a 1) é dessa cor. */
export function borda({ data: d, width: w, height: h }: Pixels): { cor: string; lisa: number } {
  const media = [0, 0, 0]; let n = 0;
  const contorno = (f: (k: number) => void) => {
    for (let i = 0; i < w; i++) { f(i * 4); f(((h - 1) * w + i) * 4); }
    for (let j = 0; j < h; j++) { f(j * w * 4); f((j * w + w - 1) * 4); }
  };
  contorno((k) => { for (let c = 0; c < 3; c++) media[c] += d[k + c]; n++; });
  for (let c = 0; c < 3; c++) media[c] /= n;
  let iguais = 0;
  contorno((k) => { if (Math.max(Math.abs(d[k] - media[0]), Math.abs(d[k + 1] - media[1]), Math.abs(d[k + 2] - media[2])) <= 10) iguais++; });
  return { cor: `#${media.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`, lisa: iguais / n };
}
/** A cor do fundo quando a borda inteira da foto é lisa; null quando há coisas no fundo. */
export const corDoFundo = (f: Pixels) => { const b = borda(f); return b.lisa >= 0.97 ? b.cor : null; };
/** Fundo liso e claro (foto de fornecedor): basta acertar o fundo, sem gastar foto automática. */
export const fundoLiso = (f: Pixels) => { const c = corDoFundo(f); return !!c && Math.min(...corHex(c)) >= 215; };

/** Tira o fundo liso (na cor exata de `hex`) e deixa a peça solta, para ficar por cima de outra peça ou de uma foto.
 *  Muda a imagem no lugar e devolve a caixa da peça; null quando não há fundo liso para tirar.
 *  Fundo: o que se liga à borda da foto e os vãos fechados (alça da bolsa). Uma peça branca não some no creme: só sai
 *  o que é praticamente a cor do fundo. Na beirada, a transparência sai da cor da própria peça logo ao lado (sem halo). */
export function recortar({ data: d, width: w, height: h }: Pixels, hex: string): Caixa | null {
  const cor = corHex(hex), total = w * h, dist = new Uint8Array(total), fundo = new Uint8Array(total), pilha = new Int32Array(total);
  for (let p = 0; p < total; p++) { const k = p * 4; dist[p] = Math.max(Math.abs(d[k] - cor[0]), Math.abs(d[k + 1] - cor[1]), Math.abs(d[k + 2] - cor[2])); }
  // Enche a partir de um ponto; marca com `m` e devolve quantos pontos entraram.
  const encher = (p0: number, limite: number, m: number) => {
    if (fundo[p0] || dist[p0] > limite) return 0;
    let topo = 0, n = 0; pilha[topo++] = p0; fundo[p0] = m;
    while (topo) {
      const p = pilha[--topo], x = p % w; n++;
      for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < total && !fundo[q] && dist[q] <= limite) { fundo[q] = m; pilha[topo++] = q; }
    }
    return n;
  };
  let fora = 0;
  for (let i = 0; i < w; i++) fora += encher(i, 7, 1) + encher((h - 1) * w + i, 7, 1);
  for (let j = 0; j < h; j++) fora += encher(j * w, 7, 1) + encher(j * w + w - 1, 7, 1);
  if (fora < (w + h) * 0.5) return null;
  // Vãos fechados: só os de cor quase exata e com tamanho de vão (os pontinhos voltam a ser peça).
  const vao = Math.max(30, total * 0.0004);
  for (let p = 0; p < total; p++) if (!fundo[p] && dist[p] <= 3) {
    const n = encher(p, 3, 2);
    // `pilha` guarda só a frente; para desfazer, enche de novo por cima da marca.
    if (n < vao) { let topo = 0; pilha[topo++] = p; fundo[p] = 3; while (topo) { const a = pilha[--topo], x = a % w; for (const q of [x ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (q >= 0 && q < total && fundo[q] === 2) { fundo[q] = 3; pilha[topo++] = q; } } }
    else for (let q = p; q < total; q++) if (fundo[q] === 2) fundo[q] = 1;
  }
  const saida = new Uint8ClampedArray(d), R = 3;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, k = p * 4;
    if (fundo[p] === 1) { saida[k + 3] = 0; continue; }
    let perto = false, melhor = p;
    for (let j = Math.max(0, y - R); j <= Math.min(h - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(w - 1, x + R); i++) {
      const q = j * w + i;
      if (fundo[q] === 1) { if (Math.abs(i - x) + Math.abs(j - y) <= 2) perto = true; } else if (dist[q] > dist[melhor]) melhor = q;
    }
    if (perto) {
      const a = Math.min(1, dist[p] / Math.max(1, dist[melhor]));
      if (a < 0.9) for (let c = 0; c < 3; c++) saida[k + c] = d[melhor * 4 + c];
      saida[k + 3] = Math.round(255 * a);
    }
    if (saida[k + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 - x0 < 8 || y1 - y0 < 8) return null;
  d.set(saida);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
