import assert from "node:assert/strict";
import { escreverBR, formatoBR, leituraProvavel, numeroBR } from "./numero-br.ts";

assert.equal(numeroBR("392.566,94"), 392566.94);
assert.equal(numeroBR("1.576"), 1576);
assert.equal(numeroBR("249,09"), 249.09);
assert.equal(numeroBR("35000"), 35000);
assert.equal(numeroBR("R$ 1.250,50"), 1250.5);
// O caso da loja: ponto fora do lugar não é lido sozinho.
assert.equal(formatoBR("416.59494"), false);
assert.equal(numeroBR("416.59494"), null);
assert.equal(numeroBR("1.2"), null);
assert.equal(leituraProvavel("416.59494"), 416.59494);
assert.equal(formatoBR(""), true);
assert.equal(escreverBR(392566.94), "392.566,94");
assert.equal(escreverBR(1.2), "1,2");
console.log("numero-br: ok");
