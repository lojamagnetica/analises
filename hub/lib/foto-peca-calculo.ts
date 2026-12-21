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
