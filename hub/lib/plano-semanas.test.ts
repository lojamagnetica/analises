import assert from "node:assert/strict";
import { lerTextoDaSemana, proporSemanas, textoDaSemana } from "./plano-semanas-calculo.ts";

// Mês com campanha na semana 3: as outras semanas saem de novidade, parado e carteira.
const s = proporSemanas("2027-02", {
  campanhas: [{ nome: "Carnaval", inicio: "2027-02-15", fim: "2027-02-20" }],
  parados: [{ categoria: "Saias", diasParado: 200 }, { categoria: "Blusas", diasParado: null }],
  novidades: [{ categoria: "Biquínis" }],
  campeoes: [{ categoria: "Vestidos" }, { categoria: "Linho" }],
});
assert.equal(s.length, 4);
assert.deepEqual(s.map((x) => x.acao), ["NOVIDADE", "PARADO", "CAMPANHA", "VENDA/CARTEIRA"]);
assert.equal(s[1].foco, "Girar Saias: oferta");
assert.equal(s[2].foco, "Campanha Carnaval");
assert.equal(s[3].ate, "2027-02-28");
assert.match(textoDaSemana(s[1]), /^Semana 2 · PARADO: Girar Saias: oferta \(categorias: Saias\)$/);
// Sem base nenhuma: o mês ainda sai em semanas de carteira (nunca vazio).
const v = proporSemanas("2027-01", { campanhas: [], parados: [], novidades: [], campeoes: [] });
assert.deepEqual(v.map((x) => x.acao), ["VENDA/CARTEIRA", "VENDA/CARTEIRA", "VENDA/CARTEIRA", "VENDA/CARTEIRA"]);
console.log("plano-semanas: tudo certo");

// O texto do item da semana volta para tipo, foco e categorias (o "Montar a minha semana" usa).
for (const x of s) {
  const l = lerTextoDaSemana(textoDaSemana(x));
  assert.ok(l, textoDaSemana(x));
  assert.equal(l!.acao, x.acao); assert.equal(l!.foco, x.foco); assert.deepEqual(l!.categorias, x.categorias);
}
assert.equal(lerTextoDaSemana("Tarefa solta do plano"), null);

