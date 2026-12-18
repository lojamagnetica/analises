// Rode com: node --experimental-strip-types lib/vencidos-calculo.test.ts
import assert from "node:assert/strict";
import { atrasadosDaEquipe, atrasadosDaLoja, calcularVencidos, resumoVencidos, termometroPelaRegra } from "./vencidos-calculo.ts";

const v = calcularVencidos({
  hoje: "2026-12-17",
  agora: "2026-12-17T20:00:00Z",
  plano: [
    { id: "p1", mes: 1, texto: "Regra do crediário", feito: false, fim: "2026-12-06" },
    { id: "p2", mes: 1, texto: "Diagnóstico", feito: true, fim: "2026-12-06" },
    { id: "p3", mes: 2, texto: "Natal", feito: false, fim: "2027-01-05" },
    { id: "p4", mes: 1, texto: "Sem início", feito: false, fim: null },
  ],
  combinados: [
    { id: "c1", texto: "Lançar o caixa", prazo: "2026-12-01", status: "aberto", quem: "loja" },
    { id: "c2", texto: "Sem prazo", prazo: null, status: "aberto", quem: "loja" },
    { id: "c3", texto: "Feito", prazo: "2026-11-01", status: "feito", quem: "loja" },
    { id: "c4", texto: "Rascunho", prazo: "2026-11-01", status: "rascunho", quem: "loja" },
    { id: "c5", texto: "Hoje ainda vale", prazo: "2026-12-17", status: "aberto", quem: "camilla" },
    { id: "c6", texto: "Marcar reuniões", prazo: "2026-11-21", status: "aberto", quem: "camilla" },
  ],
  reunioes: [
    { id: "r1", titulo: "Plano de Ação", data: "2026-11-12T19:00:00Z", selecionar: "Realizado", ata: "Resumo", rascunho: false },
    { id: "r2", titulo: "Individual", data: "2026-11-24T17:00:00Z", selecionar: "Pendente", ata: null, rascunho: false },
    { id: "r3", titulo: "Adiada", data: "2026-11-25T17:00:00Z", selecionar: "Adiado", ata: null, rascunho: false },
    { id: "r4", titulo: "Futura", data: "2026-12-20T17:00:00Z", selecionar: "Pendente", ata: null, rascunho: false },
    { id: "r5", titulo: "Diagnóstico", data: "2026-11-06T17:30:00Z", selecionar: "Realizado", ata: "  ", rascunho: true },
  ],
});

assert.deepEqual(v.map((x) => x.id), ["r5", "c6", "r2", "c1", "p1"]);
assert.equal(v.find((x) => x.id === "r5")?.detalhe, "resumo em rascunho, falta liberar");
assert.equal(resumoVencidos(v), "1 tarefa do plano, 2 combinados e 2 reuniões sem resumo");
assert.equal(resumoVencidos([]), "");
// Termômetro justo: só o atraso da loja conta. c6 é da Camilla: pendência da equipe, não sinal contra a loja.
assert.equal(termometroPelaRegra(v), "Amarelo");
assert.deepEqual(atrasadosDaLoja(v).map((x) => x.id), ["c1"]);
assert.deepEqual(atrasadosDaEquipe(v).map((x) => x.id), ["c6"]);
assert.equal(termometroPelaRegra(v.filter((x) => x.id !== "c1")), null);
assert.equal(termometroPelaRegra([...v, { tipo: "combinado", id: "c9", texto: "Outro", desde: "2026-12-02", quem: "loja" }]), "Vermelho");
assert.equal(termometroPelaRegra([]), null);
console.log("vencidos-calculo: ok");
