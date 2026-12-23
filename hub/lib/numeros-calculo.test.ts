// Rode com: node --experimental-strip-types lib/numeros-calculo.test.ts
import assert from "node:assert/strict";
import { campeoes, estoqueVigente, fraseEmLeitura, mediaMensal, parados, recebidoDoVendido, resumoCrediario, resumoEstoque, vendaMeta, parcialFrente } from "./numeros-calculo.ts";

// Venda × meta: até ontem, com o ritmo pelos dias de loja (segunda a sábado).
const v = vendaMeta([{ dia: "2026-12-01", faturamento: 1000 }, { dia: "2026-12-17", faturamento: 500 }, { dia: "2026-12-18", faturamento: 999 }], 30000, "2026-12-18");
assert.equal(v.vendido, 2499);
assert.equal(v.ontem, 500);
assert.equal(v.falta, 27501);
assert.equal(v.noRitmo, false);
assert.ok(v.diasRestantes > 0 && v.porDia! > 0);
assert.equal(vendaMeta([], null, "2026-12-18").pct, null);

// Média dos meses fechados.
assert.equal(mediaMensal([{ dia: "2026-10-05", faturamento: 100 }, { dia: "2026-11-05", faturamento: 300 }, { dia: "2026-12-01", faturamento: 999 }], "2026-12-18"), 200);

// Estoque: valor a custo, meses pela venda média, variação entre as duas últimas fotos.
const e = resumoEstoque([{ data: "2026-12-14", valor_custo: 60000, valor_venda: 120000, pecas: 900 }, { data: "2026-12-07", valor_custo: 65000, valor_venda: null, pecas: 950 }], 40000);
assert.equal(e.valor, 60000); assert.equal(e.base, "custo"); assert.equal(e.meses, 3); assert.equal(e.variacao, -5000);
assert.equal(resumoEstoque([], 1000).valor, null);
// Foto mais nova sem valor (só peças) não apaga o número da anterior.
assert.equal(resumoEstoque([{ data: "2026-12-19", valor_custo: null, valor_venda: null, pecas: 900 }, { data: "2026-12-14", valor_custo: 60000, valor_venda: null, pecas: 950 }], 40000).valor, 60000);

// Parados e campeões.
const pos = [{ produto: "Vestido A", codigo: "1", quantidade: 3, custo: 50, venda: 120, ultima_entrada: null }, { produto: "Calça B", codigo: "2", quantidade: 2, custo: 80, venda: 200, ultima_entrada: null }];
const vend = [{ produto: "Vestido A", codigo: "1", quantidade: 1, valor: 120, dia: "2026-12-10" }, { produto: "Blusa C", codigo: "3", quantidade: 4, valor: 400, dia: "2026-12-12" }];
const p = parados(pos, vend, "2026-12-18", 60);
assert.deepEqual(p.lista.map((x) => x.produto), ["Calça B"]); assert.equal(p.soma, 160);
// Posição parcial (5 de 100 peças): parados só "entre os lidos".
const pp = parados(pos, vend, "2026-12-18", 60, 100);
assert.equal(pp.parcial, true); assert.equal(pp.cobertura, 0.05);
assert.equal(parados(pos, vend, "2026-12-18", 60, 5).parcial, false);
assert.deepEqual(campeoes(vend, "2026-12-18").map((x) => x.produto), ["Blusa C", "Vestido A"]);

// Crediário: vencido somado, % da regra.
const c = resumoCrediario([{ data: "2026-12-14", a_receber: 2000, vencido_1_30: 300, vencido_31_60: null, vencido_60: 100, recebido_semana: null, atrasados: [{ nome: "Ana", whatsapp: "", valor: 400, dias: 70 }] }], 900, 20000);
assert.equal(c.vencido, 400); assert.equal(c.emAtraso, 1); assert.equal(c.pctRegra, 0.045); assert.equal(c.dentroDaRegra, true);
// Medida do Foco: % do vendido a prazo recebido no mês (só as semanas do mês, sem contar a mesma foto duas vezes).
const f0 = { a_receber: 1, vencido_1_30: null, vencido_31_60: null, vencido_60: null, atrasados: [] };
const rv = recebidoDoVendido([{ ...f0, data: "2026-12-05", recebido_semana: 300 }, { ...f0, data: "2026-12-12", recebido_semana: 330 }, { ...f0, data: "2026-11-28", recebido_semana: 999 }], 1000, "2026-12");
assert.equal(rv.recebido, 630); assert.equal(rv.pct, 0.63); assert.equal(rv.semanas, 2); assert.equal(rv.falta, null);
assert.equal(recebidoDoVendido([], 1000, "2026-12").pct, null);
assert.ok(recebidoDoVendido([], 1000, "2026-12").falta?.includes("recebido"));
console.log("numeros-calculo: ok");

// Estoque vigente: foto parcial (partes ainda em leitura) nunca vira o número; duas lojas somam a última completa de cada.
{
  const f = (id: string, loja: string, data: string, custo: number, completa = true, lidas = 0, total = 0) =>
    ({ id, loja, data, valor_custo: custo, valor_venda: null, pecas: 10, completa, partes_lidas: lidas, partes_total: total, partes_falhas: 0 });
  const todas = [f("a1", "A", "2026-12-01", 100), f("a2", "A", "2026-12-08", 120), f("a3", "A", "2026-12-15", 50, false, 8, 19),
    f("b1", "B", "2026-12-02", 200), f("b2", "B", "2026-12-09", 210)];
  const v = estoqueVigente(todas);
  assert.equal(v.fotos[0].valor_custo, 330);
  assert.equal(v.fotos[0].data, "2026-12-08");
  assert.equal(v.fotos[1].valor_custo, 300);
  assert.deepEqual(v.emLeitura, [{ loja: "A", data: "2026-12-15", lidas: 8, total: 19, falhas: 0 }]);
  const soA = estoqueVigente(todas, "A");
  assert.equal(soA.fotos[0].valor_custo, 120);
  assert.equal(resumoEstoque(soA.fotos, null).variacao, 20);
  // Só existe a parcial: nenhum número, só o aviso.
  const so = estoqueVigente([f("x", "", "2026-12-15", 50, false, 3, 9)]);
  assert.equal(so.fotos.length, 0);
  assert.equal(so.emLeitura[0].total, 9);
  assert.match(fraseEmLeitura(so.emLeitura), /em leitura, 3 de 9 partes/);
  // Foto completa mais nova só com peças (sem valor) não apaga o número da anterior.
  const semValor = { ...f("a4", "A", "2026-12-19", 0), valor_custo: null };
  assert.equal(estoqueVigente([...todas, semValor], "A").fotos[0].valor_custo, 120);
}
console.log("estoque vigente: ok");

// Adendo do Envio 2: relatório parcial mais novo não substitui o total (caso de controle no formato da Francis).
{
  const total = { id: "t", loja: null, data: "2026-10-05", valor_custo: 1381962.28, valor_venda: 2785137.7, pecas: 32548, completa: true };
  const parte = { id: "p", loja: null, data: "2026-10-06", valor_custo: null, valor_venda: 1021157.25, pecas: 274, completa: true };
  const v = estoqueVigente([parte, total]);
  assert.equal(v.fotos[0].valor_custo, 1381962.28, "vale o relatório completo");
  assert.equal(v.fotos[0].parciais?.[0].data, "2026-10-06", "o parcial fica de lado, com aviso");
  assert.equal(resumoEstoque(v.fotos, null).custo, 1381962.28);
  // Relatório novo do mesmo tamanho continua valendo (nada de esconder o novo).
  const novo = { ...total, id: "n", data: "2026-10-20", valor_custo: 1300000, valor_venda: 2600000, pecas: 31000 };
  assert.equal(estoqueVigente([novo, total]).fotos[0].valor_custo, 1300000);
  assert.ok(parcialFrente(parte, total) && !parcialFrente(novo, total));
  console.log("parcial não substitui o total: ok");
}
