// node --experimental-strip-types --no-warnings lib/diagnostico-conferencia.test.ts
import assert from "node:assert/strict";
import { avaliar, conferir, lerNumero, numerosDoTexto, termosDaLoja } from "./diagnostico-conferencia.ts";

// Leitura de números nos dois jeitos de escrever.
assert.equal(lerNumero("24.364")[0], 24364);
assert.deepEqual(lerNumero("9.602,67"), [9602.67]);
assert.deepEqual(lerNumero("24364.00"), [24364]);
assert.ok(lerNumero("1,49").includes(1.49));
assert.ok(lerNumero("1,234").includes(1234));

const n = numerosDoTexto("A média é R$ 24,4 mil, com 39% atrasado e 1,49 peça por venda em 12/03. Nota 6,5. 2026.");
const vis = n.filter((x) => !x.isento).map((x) => x.bruto);
assert.deepEqual(vis, ["R$ 24,4 mil", "39%", "1,49"]);
assert.equal(n[0].valor, 24400);
assert.ok(n[0].tolerancia >= 50);

assert.equal(avaliar("268007 / 11")?.toFixed(0), "24364");
assert.equal(avaliar("(9.602,67 / 24.408,67) * 100")?.toFixed(1), "39.3");
assert.equal(avaliar("1+ x"), null);

const corpus = "VENDAS jan 17745,32 fev 5741 ... total 268007 ... a receber 24408,67 atrasado 9602,67 pecas 1465 vendas 981 Arezzo";
const outras = [{ loja: "Loja Modelo Sul", termos: termosDaLoja("Loja Modelo Sul", ["Fulana Beltrana"]), numeros: [31877.5, 152000, 4821.33] }];

// 1) Tudo com fonte e contas certas: passa.
const bom = {
  resumo: { frase: "A loja vende bem com data e desconto.", alivio: "Ela declarou R$ 22 mil; a média real é R$ 24.364 por mês." },
  numeros: { crediario: "R$ 9.602,67 atrasados (39%) de R$ 24.408,67." },
};
const contas = [{ valor: "R$ 24.364", conta: "268007 / 11" }, { valor: "39%", conta: "9602,67 / 24408,67 * 100" }, { valor: "R$ 22 mil", conta: "22000" }];
let r = conferir(bom, { corpus, outras, contas });
assert.equal(r.bloqueia, false, JSON.stringify(r.bloqueios));
assert.deepEqual(r.semLastro.filter((m) => m.valor !== "R$ 22 mil" && !m.valor?.startsWith("R$ 22 mil")), []);

// 2) Número de outra loja (aceite: rascunho com número de outra loja é bloqueado).
r = conferir({ estoque: { alerta: "O estoque de R$ 31.877,50 está parado há 4 meses." } }, { corpus, outras });
assert.equal(r.bloqueia, true);
assert.ok(r.bloqueios.some((b) => b.tipo === "outra_loja" && b.valor === "R$ 31.877,50"));

// 2b) Nome de outra loja.
r = conferir({ perguntas: ["Como a Modelo Sul resolveu o crediário?"] }, { corpus, outras });
assert.ok(r.bloqueios.some((b) => b.tipo === "outra_loja"));
// ...mas uma marca que também está no material desta loja não conta.
r = conferir({ x: "A Arezzo é 32% do mix." }, { corpus, outras: [{ loja: "Outra", termos: ["Arezzo"], numeros: [] }] });
assert.ok(!r.bloqueios.some((b) => b.tipo === "outra_loja"));

// 3) Repetição em laço (aceite).
const laco = "A loja precisa trabalhar a carteira de clientes todos os dias com constância. ";
r = conferir({ resumo: { trava: laco.repeat(4) } }, { corpus, outras });
assert.equal(r.bloqueia, true);
assert.equal(r.regenerar, true);
assert.ok(r.bloqueios.some((b) => b.tipo === "repeticao"));
// Seções com o mesmo texto.
const igual = "O crediário tem 39% atrasado e não tem regra de liberação nem de cobrança definida.";
r = conferir({ a: igual, b: igual }, { corpus, outras });
assert.ok(r.bloqueios.some((b) => b.tipo === "repeticao"));

// 4) Conta que não bate (calculado × fonte) bloqueia.
r = conferir({ x: "Total de R$ 290.000" }, { corpus, outras, contas: [{ valor: "R$ 290.000", conta: "268007 + 17745,32" }] });
assert.ok(r.bloqueios.some((b) => b.tipo === "conta"));

// 5) Número sem lastro segura (não bloqueia, vai para a Camilla decidir).
r = conferir({ x: "O ticket médio é R$ 318." }, { corpus, outras });
assert.equal(r.bloqueia, false);
assert.deepEqual(r.semLastro.map((m) => m.valor), ["R$ 318"]);

console.log("diagnostico-conferencia: ok");

// Conta na escala do texto (mil) e faixas de tempo do roteiro não são falso alarme.
{
  const r2 = conferir({ roteiro: [{ tempo: "50–70", bloco: "Mapa" }], total: "R$ 83,4 mil" }, {
    corpus: "jan 30500 fev 27500 mar 25400", outras: [],
    contas: [{ valor: "R$ 83,4 mil", conta: "30,5 + 27,5 + 25,4" }],
  });
  if (r2.bloqueia || r2.semLastro.length) throw new Error(`escala: ${JSON.stringify(r2)}`);
  console.log("diagnostico-conferencia (escala): ok");
}

// O texto diz que os números batem, mas não batem: bloqueia. "Não batem" é honesto e passa.
{
  const corpus2 = "outubro 76000 vendedoras 28389,72 25368,83 19402,95 3421,67";
  const falso = conferir({ leitura: "Outubro fechou em R$ 76 mil. Somando a venda de cada vendedora, dá R$ 76.583,17. Os dois números batem." }, {
    corpus: corpus2, outras: [], contas: [{ valor: "R$ 76.583,17", conta: "28389,72 + 25368,83 + 19402,95 + 3421,67" }],
  });
  if (!falso.bloqueios.some((b) => b.tipo === "conta" && /batem/.test(b.texto))) throw new Error(`bate: ${JSON.stringify(falso)}`);
  const honesto = conferir({ leitura: "Outubro fechou em R$ 76 mil, e a soma por vendedora dá R$ 76.583,17: os dois números não batem por R$ 583." }, {
    corpus: corpus2, outras: [], contas: [{ valor: "R$ 76.583,17", conta: "28389,72 + 25368,83 + 19402,95 + 3421,67" }],
  });
  if (honesto.bloqueios.some((b) => /batem/.test(b.texto))) throw new Error(`não bate: ${JSON.stringify(honesto)}`);
  console.log("diagnostico-conferencia (diz que bate): ok");
}
