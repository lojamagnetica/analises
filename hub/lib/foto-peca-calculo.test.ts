import assert from "node:assert/strict";
import { acertarFundo, cortada, corHex, encaixar, type Pixels } from "./foto-peca-calculo.ts";

const W = 200, H = 250;
/** Foto de mentira: fundo num tom puxado (com degradê leve) e uma "peça" fora do centro. */
function foto(peca: [number, number, number]): Pixels {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 4, dentro = i >= 30 && i < 90 && j >= 40 && j < 180, g = Math.round((j / H) * 8);
    const c = dentro ? peca : [244 - g, 238 - g, 224 - g];
    data.set([...c, 255], k);
  }
  return { data, width: W, height: H };
}
const px = (f: Pixels, i: number, j: number) => [...f.data.slice((j * W + i) * 4, (j * W + i) * 4 + 3)];

const f = foto([120, 40, 60]);
assert.deepEqual(acertarFundo(f, "#FEFAF1"), { x: 30, y: 40, w: 60, h: 140 });
assert.deepEqual(px(f, 2, 2), corHex("#FEFAF1"));
assert.deepEqual(px(f, 190, 240), corHex("#FEFAF1"));
assert.deepEqual(px(f, 60, 100), [120, 40, 60], "a peça não muda de cor");

// Tule quase da cor do fundo: clareia junto com o fundo, sem buraco (vizinhos parecidos continuam parecidos).
const g = foto([120, 40, 60]);
for (let i = 0; i < 30; i++) g.data.set([240 - i, 234 - i, 220 - i, 255], (100 * W + 100 + i) * 4);
acertarFundo(g, "#FEFAF1");
for (let i = 1; i < 30; i++) assert.ok(Math.abs(px(g, 100 + i, 100)[0] - px(g, 99 + i, 100)[0]) <= 5, "sem degrau no tule");

// Peça branca no fundo claro continua branca.
const b = foto([255, 255, 255]);
acertarFundo(b, "#FEFAF1");
assert.deepEqual(px(b, 60, 100), [255, 255, 255]);

// Borda que não é fundo liso: não mexe.
const r = foto([1, 2, 3]);
for (let j = 0; j < 30; j++) for (let i = 0; i < 30; i++) r.data.set([10, 10, 10, 255], (j * W + i) * 4);
assert.equal(acertarFundo(r, "#FEFAF1"), null);

assert.equal(cortada({ x: 30, y: 40, w: 60, h: 140 }, W, H), false);
assert.equal(cortada({ x: 30, y: 40, w: 60, h: 210 }, W, H), true, "encosta embaixo");

const e = encaixar({ x: 30, y: 40, w: 60, h: 140 }, 1080, 1350);
assert.ok(Math.abs(e.x + e.w / 2 - 540) < 1e-6 && Math.abs(e.y + e.h / 2 - 675) < 1e-6, "no centro");
assert.ok(Math.abs(e.y - 108) < 1e-6 && e.x >= 86.4, "margem padrão");
console.log("foto-peca-calculo ok");
