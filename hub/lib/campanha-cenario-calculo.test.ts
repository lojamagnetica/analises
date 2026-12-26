import assert from "node:assert/strict";
import { montarCampanha, temSobra, conflitos, textosComSobra, datasNoTexto, type DiaModelo } from "./campanha-cenario-calculo.ts";

// Modelo fictício: abertura em 08/01/2027, preparo desde 25/12, fim em 23/01.
const a = { id: "m", titulo: "Liquida Verão da {loja}", resumo: "Chamada", data_acao: "2027-01-08", inicio: "2026-12-25", fim: "2027-01-23", cenario: "A" };
const etapas = [
  { id: "e1", ordem: 1, quando: "25 a 31/12", dias: -14, titulo: "Preparo", tarefas: ["Separar os grupos de estoque"] },
  { id: "e2", ordem: 2, quando: "01 a 07/01", dias: -7, titulo: "Antecipação", tarefas: ["Lista de espera"] },
  { id: "e3", ordem: 3, quando: "Abertura", dias: 0, titulo: "Rodada 1", tarefas: [] },
];
const d = (x: Partial<DiaModelo>): DiaModelo => ({ id: "d", acao_id: "m", ordem: 0, dia: 0, tipo: "post", semana: null, hora: null, formato: null, objetivo: null, tema: null, fazer: null, roteiro: null, legenda: null, modelo: null, meta_pct: null, ...x });
const dias = [
  d({ id: "p1", dia: 0, tipo: "post", tema: "Abriu a {loja}" }),
  d({ id: "s1", dia: 0, tipo: "semana", semana: 1, tema: "Rodada 1", fazer: "CRM: avisar a lista" }),
  d({ id: "m1", dia: 3, tipo: "marco", tema: "Conferir a meta", meta_pct: 19 }),
  d({ id: "x1", dia: 5, tipo: "destaque", tema: "Últimas unidades" }),
];
const c = montarCampanha(a, etapas, dias, [{ id: "1", ordem: 1, tipo: "Mensagem", titulo: "Convite", texto: "Aqui é a [seu nome], da {loja}" }], "2027-01-08", { "{loja}": "Loja Teste" });
assert.equal(c.nome, "Liquida Verão da Loja Teste");
assert.deepEqual([c.preparo_desde, c.inicio, c.fim], ["2026-12-25", "2027-01-08", "2027-01-23"]);
// O Antes só tem o que vem antes da abertura, com a data da loja.
assert.deepEqual(c.antes.map((x) => [x.titulo, x.ate]), [["Preparo", "25/12"], ["Antecipação", "01/01"]]);
assert.ok(c.dias["semana-1"].destaque!.includes("Rodada 1"));
assert.ok(c.dias["2027-01-11"].destaque!.startsWith("Conferência (19% da meta da campanha)"));
assert.equal(c.materiais[0].texto, "Aqui é a [seu nome], da Loja Teste");
assert.deepEqual(c.conferencias, [{ data: "2027-01-11", pct: 19 }]);

// Plano B de datas: abrir em 15/01 anda 7 dias em tudo.
const b = montarCampanha(a, etapas, dias, [], "2027-01-15", { "{loja}": "Loja Teste" });
assert.deepEqual([b.preparo_desde, b.inicio, b.fim], ["2027-01-01", "2027-01-15", "2027-01-30"]);
assert.ok(b.dias["2027-01-18"].destaque!.startsWith("Conferência"));

// Regra de linguagem: nunca "sobrou/sobras".
assert.equal(temSobra("o verão que sobrou"), true);
assert.equal(temSobra("Sobras de verão"), true);
assert.equal(temSobra("últimas peças do verão"), false);
assert.deepEqual(textosComSobra([], [d({ tema: "o que sobrou" })], [], undefined), ["Dia 0: o que sobrou"]);

// Conflito: outra campanha da loja no mesmo período (a Camilla decide).
const outras = [
  { id: "1", nome: "Bazar", preparo_desde: "2026-12-28", inicio: "2027-01-04", fim: "2027-01-18", acao_id: null, status: "liberada" },
  { id: "2", nome: "Carnaval", preparo_desde: "2027-01-29", inicio: "2027-02-01", fim: "2027-02-15", acao_id: null, status: "liberada" },
];
assert.deepEqual(conflitos(outras, "2027-01-08", "2027-01-23", "m").map((x) => x.nome), ["Bazar"]);
// Preparar janeiro enquanto a campanha de dezembro termina não é conflito (só o período de venda conta).
assert.deepEqual(conflitos([{ id: "3", nome: "Dezembro", preparo_desde: "2026-11-20", inicio: "2026-11-23", fim: "2026-12-30", acao_id: null, status: "liberada" }], "2027-01-08", "2027-01-23", "m"), []);
// Datas no texto andam com a abertura (Plano B: abrir em 15/01 em vez de 08/01).
assert.equal(datasNoTexto("{s+0}, ÀS 9H · fecha {d+15}", "2027-01-08"), "SEXTA, 08/01, ÀS 9H · fecha 23/01");
assert.equal(datasNoTexto("{s+0} · {s-3}", "2027-01-15"), "SEXTA, 15/01 · TERÇA, 12/01");
assert.equal(datasNoTexto("abre {w+0}, às 9h", "2027-02-13"), "abre sábado, 13/02, às 9h");
console.log("campanha-cenario-calculo ok");
