import assert from "node:assert/strict";
import { erroDaLegenda, formatoDaPeca, legendaInicial, legendaSugerida, LIMITE_LEGENDA } from "./legenda-modelo.ts";

assert.equal(legendaSugerida({ legenda: " A do modelo ", objetivo: "vender" }), "A do modelo");
assert.notEqual(legendaSugerida({ legenda: "", objetivo: "vender" }), legendaSugerida({ objetivo: "prova" }));
for (const objetivo of ["vender", "prova", "novidade", "desejo", null]) {
  const t = legendaSugerida({ objetivo });
  assert.ok(t.length > 60);
  assert.doesNotMatch(t, /R\$|%|\[|tamanho/i);
}
assert.equal(legendaInicial("a que a loja escreveu", "sugerida"), "a que a loja escreveu");
assert.equal(legendaInicial("  ", "sugerida"), "sugerida");
assert.equal(legendaInicial(null, "sugerida"), "sugerida");

const peca = (nome: string, altura: number, colecao = "Janeiro · Summer Sale") => ({ nome, colecao, largura: 1080, altura });
assert.equal(formatoDaPeca(peca("Feed · Capa", 1440)), "Post");
assert.equal(formatoDaPeca(peca("Story · É amanhã", 1920)), "Stories");
assert.equal(formatoDaPeca(peca("Reels · Capa", 1920)), "Reels");
assert.equal(formatoDaPeca(peca("Título no centro", 1920, "Reels Calçados")), "Reels");

assert.equal(erroDaLegenda(undefined), "");
assert.equal(erroDaLegenda("a".repeat(LIMITE_LEGENDA)), "");
assert.match(erroDaLegenda("a".repeat(LIMITE_LEGENDA + 1)), /limite do Instagram/);
console.log("legenda-modelo: ok");
