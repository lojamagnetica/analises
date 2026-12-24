import assert from "node:assert/strict";
import { conversaoDaLoja, missaoDaPessoa, primeiraSemana, sugerirMissao, type ResultadoVendedora } from "./missoes-calculo.ts";

const v = (x: Partial<ResultadoVendedora>): ResultadoVendedora => ({ id: "a", nome: "Ana", atendimentos: 10, vendas: 4, conversao: 40, posvendaPara: 0, posvendaFeitas: 0, vendido: 1000, metaAteAqui: 1000, ...x });

// Conversão bem abaixo da loja: retomar quem ela atendeu e não comprou (correção da Camilla: não é "Segunda compra").
let s = sugerirMissao(v({ atendimentos: 10, vendas: 1, conversao: 10 }), 40, false);
assert.equal(s.foco, "retomar");
assert.match(s.motivo, /^Você converteu 10%/);
assert.match(s.motivo, /9 clientes que não compraram/);
// Pouco abaixo (acima de 75% da loja) não dispara.
assert.notEqual(sugerirMissao(v({ conversao: 32, vendas: 3 }), 40, false).foco, "retomar");
// Menos de 5 atendimentos: cedo para ler a conversão.
assert.notEqual(sugerirMissao(v({ atendimentos: 4, vendas: 0, conversao: 0 }), 40, false).foco, "retomar");
// Pós-venda baixo.
s = sugerirMissao(v({ posvendaPara: 8, posvendaFeitas: 2 }), 40, false);
assert.equal(s.foco, "posvenda");
assert.match(s.motivo, /Você mandou o pós-venda para 2 de 8/);
// Abaixo do ritmo da meta dela.
s = sugerirMissao(v({ vendido: 700, metaAteAqui: 1000 }), 40, false);
assert.equal(s.foco, "vip");
assert.match(s.motivo, /70%/);
// Sem nada fora do normal: a missão do time.
assert.equal(sugerirMissao(v({}), 40, false).foco, null);
// Primeira semana do mês: aniversariantes para todas, antes de tudo.
assert.equal(sugerirMissao(v({ atendimentos: 10, vendas: 1, conversao: 10 }), 40, true).foco, "aniversario");
assert.equal(primeiraSemana("2027-01-04"), true);
assert.equal(primeiraSemana("2027-01-11"), false);
assert.equal(conversaoDaLoja([{ atendimentos: 10, vendas: 4 }, { atendimentos: 10, vendas: 2 }]), 30);
assert.equal(conversaoDaLoja([]), null);

// Uma missão por pessoa na semana: a individual vale; sem ela, a do time.
const ms = [
  { id: "t", semana: "2027-01-11", loja: "", pessoa_id: null },
  { id: "i", semana: "2027-01-11", loja: "", pessoa_id: "a" },
  { id: "x", semana: "2027-01-04", loja: "", pessoa_id: "b" },
];
assert.equal(missaoDaPessoa("a", ms, "2027-01-11")?.id, "i");
assert.equal(missaoDaPessoa("b", ms, "2027-01-11")?.id, "t");
assert.equal(missaoDaPessoa("b", ms, "2027-01-11", "Outra"), null);

console.log("missoes: ok");
