import assert from "node:assert/strict";
import { reais, travaDasFormas, valeDe } from "./caixa-trava.ts";

const limpo = (s: string | null) => s?.replace(/\u00a0/g, " ");
assert.equal(travaDasFormas(14448.67, 14448.67), null, "bate");
assert.equal(travaDasFormas(0.3, 0.1 + 0.2), null, "conta em centavos, sem erro de vírgula flutuante");
// O caso da loja que lançou o total certo e esqueceu a linha do vale.
assert.equal(limpo(travaDasFormas(14448.67, 13550.67)), "As formas somam R$ 13.550,67 e o faturamento é R$ 14.448,67 — faltam R$ 898,00. Confira o vale-troca.");
assert.equal(travaDasFormas(14448.67, 13550.67 + 898, 898), null, "o vale digitado cobre a diferença: libera");
// O caso da loja que lançou o total líquido e depois digitou o vale.
assert.match(travaDasFormas(5659.45, 6498.25, 838.8)!, /sobram R\$ 838,80\. O faturamento está sem o vale-troca/);
assert.match(travaDasFormas(100, 0)!, /faltam R\$ 100,00/, "sem forma nenhuma também trava");
assert.match(travaDasFormas(2474.08, 2474)!, /faltam R\$ 0,08/, "centavo aparece");
assert.equal(valeDe({ pix: 1, vale_troca: 898 }), 898);
assert.equal(valeDe(null), 0);
assert.equal(reais(1234.5), "R$ 1.234,50");
console.log("trava do caixa: tudo certo");
