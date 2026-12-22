// Rode com: node --experimental-strip-types lib/direcao-calculo.test.ts
import assert from "node:assert/strict";
import { acaoNumeroUm, curvaDoMes, filaDoDia, fraseDoMes, frentesDoDia, ordenarSemana, projecaoDoMes, type EstadoDia, type EntradaFrentes } from "./direcao-calculo.ts";

const base: EstadoDia = {
  hoje: "2026-12-18", caixaFaltam: [], numerosFaltam: false, vendaDiaria: false, focoSemAcordo: false, relatorios: [],
  meta: null, chamar: { pendentes: 0, vencendo: 0, prazo: null }, conteudoAtrasado: 0,
};

// Tudo em dia: nenhuma ação.
assert.equal(acaoNumeroUm(base), null);

// Ordem de prioridade: caixa > foco > relatório > meta > chamar > conteúdo.
const cheio: EstadoDia = { ...base, caixaFaltam: ["2026-12-17"], focoSemAcordo: true, relatorios: [{ titulo: "Estoque atualizado", prazo: "2026-12-19" }],
  meta: { metaHoje: 3000, ontem: 1000, metaOntem: 2800, abaixo: 0.2 }, chamar: { pendentes: 8, vencendo: 5, prazo: "2026-12-18" }, conteudoAtrasado: 2 };
assert.deepEqual(filaDoDia(cheio).map((a) => a.chave), ["caixa", "foco", "relatorio", "meta", "chamar", "conteudo"]);
assert.equal(acaoNumeroUm(cheio)?.titulo, "Lançar o caixa de 17/12");
// Resolvida a nº 1, a próxima assume (nunca duas).
assert.equal(acaoNumeroUm({ ...cheio, caixaFaltam: [] })?.chave, "foco");
assert.equal(acaoNumeroUm({ ...cheio, caixaFaltam: [], focoSemAcordo: false })?.chave, "relatorio");
// Loja na mão: registrar venda.
assert.equal(acaoNumeroUm({ ...base, vendaDiaria: true, caixaFaltam: ["2026-12-16", "2026-12-17"] })?.href, "/gestao/vendas");
// Meta: no ritmo e ontem bateu = sem ação.
assert.equal(acaoNumeroUm({ ...base, meta: { metaHoje: 3000, ontem: 3100, metaOntem: 2800, abaixo: 0.05 } }), null);
assert.equal(acaoNumeroUm({ ...base, meta: { metaHoje: 3000, ontem: 3100, metaOntem: 2800, abaixo: 0.15 } })?.chave, "meta");

// Lista da semana: por prazo, sem prazo no fim.
const lista = ordenarSemana([
  { chave: "a", tipo: "combinado", texto: "B", prazo: null, href: "/", botao: "x" },
  { chave: "b", tipo: "caixa", texto: "A", prazo: "2026-12-17", href: "/", botao: "x" },
  { chave: "c", tipo: "relatorio", texto: "C", prazo: "2026-12-19", href: "/", botao: "x" },
]);
assert.deepEqual(lista.map((p) => p.chave), ["b", "c", "a"]);

// Frentes: frase sempre; sem fonte mostra o caminho de ativação (semáforo apagado).
const ent: EntradaFrentes = {
  estoque: { semFonte: false, naoSeAplica: false, valor: 180000, meses: 4, parados: { n: 32, soma: 21000, parcial: true, categorias: [{ categoria: "Vestidos", valor: 9000, dias: 120 }, { categoria: "Blusas", valor: 6000, dias: null }, { categoria: "Saias", valor: 3000, dias: 80 }, { categoria: "Bolsas", valor: 1000, dias: 10 }] }, ativar: "Mandar o estoque no sábado." },
  pessoas: { solo: false, vendedoras: [{ nome: "Bia", problema: "ok", faltaRitmo: 0, vendas: 30 }, { nome: "Lu", problema: "volume", faltaRitmo: 1200, vendas: 20 }, { nome: "Cris", problema: "ok", faltaRitmo: 0, vendas: 25 }] },
  clientes: { crediario: { semFonte: false, naoSeAplica: false, vencido: 3000, aReceber: 20000, emAtraso: 4 }, chamar: 6, ativar: "" },
  conteudo: { planejados: 5, publicados: 3, campanha: "Natal" },
};
const f = frentesDoDia(ent);
assert.deepEqual(f.map((x) => x.cor), ["amarelo", "amarelo", "vermelho", "amarelo"]);
assert.ok(f[0].frase.includes("4 meses de venda") && f[0].frase.includes("32 produtos parados"));
// As 3 categorias que mais seguram dinheiro, com o tempo parado; parcial nunca esconde, diz "Análise parcial".
assert.ok(/Vestidos \(R\$\s9\.000, 120 dias\)/.test(f[0].frase) && /Blusas \(R\$\s6\.000\)/.test(f[0].frase) && f[0].frase.includes("Saias") && !f[0].frase.includes("Bolsas"), f[0].frase);
assert.ok(f[0].frase.includes("Análise parcial."));
assert.ok(f[1].frase.startsWith("2 de 3 no ritmo") && f[1].frase.includes("Lu"));
assert.ok(f[2].frase.includes("Venceu") && f[2].frase.includes("6 clientes para o time chamar"));
assert.ok(f[3].frase.includes("3 de 5") && f[3].frase.includes("Natal"));
const sem = frentesDoDia({ ...ent, estoque: { ...ent.estoque, valor: null, semFonte: true }, clientes: { crediario: { semFonte: true, naoSeAplica: false, vencido: null, aReceber: null, emAtraso: null }, chamar: 0, ativar: "Mandar o crediário no sábado." }, conteudo: { planejados: 0, publicados: 0, campanha: null } });
assert.equal(sem[0].cor, "apagada"); assert.ok(sem[0].frase.startsWith("Esta frente acende"));
assert.equal(sem[2].cor, "apagada"); assert.ok(sem[2].frase.includes("crediário"));
assert.equal(sem[3].cor, "apagada");
assert.equal(frentesDoDia({ ...ent, pessoas: { solo: true, vendedoras: [] } })[1].cor, "apagada");

// Mês: projeção pelo ritmo até ontem.
assert.equal(projecaoDoMes({ ate: 30000, ritmo: 2000, restantes: 10 }), 50000);
assert.equal(projecaoDoMes({ ate: 0, ritmo: null, restantes: 10 }), null);
assert.ok(fraseDoMes({ meta: 60000, vendido: 30000, projecao: 50000, porDia: 3000 }).includes("fecha em"));
assert.ok(fraseDoMes({ meta: 60000, vendido: 61000, projecao: 70000, porDia: 0 }).startsWith("Meta do mês batida"));


// Curva do mês: dezembro de 2026 tem 27 dias de loja aberta (4 domingos).
const curva = curvaDoMes({ hoje: "2026-12-03", meta: 27000, caixa: [
  { dia: "2026-12-01", faturamento: 1500 }, { dia: "2026-12-01", faturamento: 200 }, { dia: "2026-12-02", faturamento: 400 }, { dia: "2026-12-03", faturamento: 300 }, { dia: "2026-11-30", faturamento: 9999 },
] });
assert.equal(curva.dias.length, 31);
assert.equal(curva.alvo, 1000);
assert.equal(curva.dias[0].valor, 1700); // soma as linhas do mesmo dia
assert.equal(curva.dias[0].abaixo, false);
assert.equal(curva.dias[1].abaixo, true); // 400 < 1000
assert.equal(curva.dias[2].abaixo, false); // hoje ainda está aberto
assert.equal(curva.dias[2].hoje, true);
assert.equal(curva.dias[5].domingo, true); // 06/12/2026 é domingo
assert.equal(curva.dias[10].futuro, true);
assert.equal(curva.diasAbaixo, 1);
assert.equal(curva.teto, 1700);
// Dia sem caixa lançado não conta como abaixo do ritmo (ex.: o mês lançado de uma vez no dia 17).
const soUm = curvaDoMes({ hoje: "2026-12-19", meta: 85000, caixa: [{ dia: "2026-12-17", faturamento: 32795.8 }] });
assert.equal(soUm.diasAbaixo, 0);
assert.equal(soUm.diasFechados, 1);
assert.equal(soUm.dias[1].semCaixa, true);
assert.equal(soUm.dias[1].abaixo, false);
assert.equal(curvaDoMes({ hoje: "2026-12-03", meta: null, caixa: [] }).alvo, null);
console.log("direcao-calculo: tudo certo");

// Plano Mensal: a tarefa vencida entra depois do relatório e antes da meta.
const comPlano: EstadoDia = { ...cheio, planoMes: [{ texto: "Feedback com a Ana", prazo: "2026-12-20", responsavel: "Isa" }, { texto: "Queima das peças paradas", prazo: "2026-12-15" }] };
assert.deepEqual(filaDoDia(comPlano).map((a) => a.chave), ["caixa", "foco", "relatorio", "plano_mes", "meta", "chamar", "conteudo"]);
assert.equal(filaDoDia(comPlano).find((a) => a.chave === "plano_mes")?.titulo, "Queima das peças paradas (e mais 1 do plano)");
