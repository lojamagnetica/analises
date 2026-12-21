import assert from "node:assert/strict";
import { acertarFundo, corDoFundo, cortada, corHex, encaixar, fundoLiso, recortar, type Pixels } from "./foto-peca-calculo.ts";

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

// ── Peça solta (modelos com várias peças)
const liso = (peca: [number, number, number], fundo: [number, number, number] = [254, 250, 241]): Pixels => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const dentro = i >= 30 && i < 90 && j >= 40 && j < 180, vao = i >= 50 && i < 70 && j >= 50 && j < 80;
    const beira = dentro && !vao && i === 30; // beirada misturada, meio peça e meio fundo
    data.set([...(beira ? peca.map((v, c) => (v + fundo[c]) / 2) : dentro && !vao ? peca : fundo), 255], (j * W + i) * 4);
  }
  return { data, width: W, height: H };
};
const alfa = (f: Pixels, i: number, j: number) => f.data[(j * W + i) * 4 + 3];
for (const [nome, cor] of [["escura", [40, 20, 25]], ["branca", [255, 255, 255]]] as [string, [number, number, number]][]) {
  const p = liso(cor);
  const cx = recortar(p, "#FEFAF1")!;
  assert.ok(cx.x >= 30 && cx.x <= 31 && cx.y === 40 && cx.h === 140, `${nome}: caixa da peça`);
  assert.equal(alfa(p, 5, 5), 0, `${nome}: o fundo sai`);
  assert.equal(alfa(p, 60, 65), 0, `${nome}: o vão da alça sai`);
  assert.equal(alfa(p, 60, 120), 255, `${nome}: a peça fica inteira`);
  assert.deepEqual(px(p, 60, 120), cor, `${nome}: a cor não muda`);
}
const beirada = liso([40, 20, 25]); recortar(beirada, "#FEFAF1");
assert.ok(Math.abs(alfa(beirada, 30, 120) - 128) < 12, "beirada meio transparente");
assert.deepEqual(px(beirada, 30, 120), [40, 20, 25], "sem halo da cor do fundo");
assert.equal(corDoFundo(liso([1, 2, 3])), "#fefaf1");
assert.equal(fundoLiso(liso([1, 2, 3])), true);
assert.equal(fundoLiso(liso([200, 200, 200], [60, 60, 60])), false, "fundo escuro não é foto de fornecedor");
assert.equal(corDoFundo(r), null, "coisa no canto: não é fundo liso");

console.log("foto-peca-calculo ok");
