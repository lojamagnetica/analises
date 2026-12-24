// Rode com: node --experimental-strip-types lib/lembretes-grupo.test.ts
import assert from "node:assert/strict";
import { agruparLembretes, assuntoDe, tituloDoGrupo } from "./lembretes-grupo.ts";

const l = (id: string, texto: string, quando: string | null, responsavel: string | null = "c", tipo: string | null = null) => ({ id, texto, quando, responsavel, tipo });

assert.equal(assuntoDe("🔥 Turma nova da Mentoria: chamar Ana (R$ 500)"), "Turma nova da Mentoria");
assert.equal(assuntoDe("Turma nova da Mentoria: chamar Bia"), "Turma nova da Mentoria");
assert.equal(assuntoDe("Ligar para a loja"), "Ligar para a loja");

// 4 do mesmo assunto, dia e responsável viram um; outro dia e outra pessoa ficam soltos.
const lista = [
  l("1", "🔥 Turma nova da Mentoria: chamar Ana", "2027-01-05", "c", "lead_novo"),
  l("2", "Turma nova da Mentoria: chamar Bia", "2027-01-05", "c", "lead_novo"),
  l("x", "Acompanhar a meta da loja", "2026-12-10"),
  l("3", "🔥 Turma nova da Mentoria: chamar Cris", "2027-01-05", "c", "lead_novo"),
  l("4", "🔥 Turma nova da Mentoria: chamar Duda", "2027-01-05", "c", "lead_novo"),
  l("5", "🔥 Turma nova da Mentoria: chamar Eva", "2027-01-06", "c", "lead_novo"),
  l("6", "🔥 Turma nova da Mentoria: chamar Fê", "2027-01-05", "m", "lead_novo"),
];
const g = agruparLembretes(lista);
assert.equal(g.length, 4, "1 grupo + 3 soltos");
const grupo = g.find((x) => "grupo" in x);
assert.ok(grupo && "grupo" in grupo);
assert.deepEqual(grupo.grupo.itens.map((i) => i.id), ["1", "2", "3", "4"]);
assert.equal(tituloDoGrupo(grupo.grupo), "Turma nova da Mentoria: 4 leads para chamar");
// A ordem fica a da lista: o grupo no lugar do primeiro.
assert.ok("grupo" in g[0]);
assert.ok("um" in g[1] && g[1].um.id === "x");
// Menos de 3 iguais: nada se junta.
assert.equal(agruparLembretes(lista.slice(0, 2)).length, 2);
console.log("lembretes-grupo: tudo certo");
