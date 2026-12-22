import assert from "node:assert/strict";
import { MODELOS, cicloDe, modelosDoMes, FOCO_DO_MES } from "./campanhas-modelo.ts";
const m = (id: string) => MODELOS.find((x) => x.id === id)!;
// 2027: Mães = 09/05 (2º domingo); Pais = 08/08; Black = 26/11; Verão abre na 1ª segunda depois do Réveillon (04/01).
assert.equal(m("maes").data!(2027), "2027-05-09");
assert.equal(m("pais").data!(2027), "2027-08-08");
assert.equal(m("black").diaD(2027), "2027-11-26");
assert.equal(m("verao").diaD(2027), "2027-01-04");
// Ciclo de 15 dias: 14 de antecipação (5 + 5 + 4) e o Dia D; pós-venda depois do fim da oferta.
const c = cicloDe(m("natal"), 2026);
assert.deepEqual([c.despertar.de, c.aquecer.de, c.contagem.de, c.diaD], ["2026-11-26", "2026-12-01", "2026-12-06", "2026-12-10"]);
assert.equal(c.fim, "2026-12-24");
assert.equal(c.posVenda.de, "2026-12-25");
assert.equal(m("maes").diaD(2027), "2027-05-03");
assert.equal(modelosDoMes(2027, 5).length, 2);
assert.equal(modelosDoMes(2027, 2).length, 0);
assert.ok(FOCO_DO_MES[2]);
console.log("campanhas-modelo: tudo certo");
