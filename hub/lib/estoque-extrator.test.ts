// Regra única de leitura de estoque: dados fictícios, no desenho dos relatórios que as lojas mandam.
import assert from "node:assert/strict";
import { dataDoRelatorio, estadoInicial, estoqueDe, lerFaixaPdf, lerPlanilha, provar, somar, type LinhaPos } from "../supabase/functions/_shared/estoque-extrator.ts";
import { emPortugues, itensDesconhecidos, naoConferidos, paradoSemBase } from "../supabase/functions/_shared/estoque-conferencia.ts";
import { fotoUnica, mesesUnicos, notaDosPrecos, baseDoParado, motivoSemParado, paradosUnicos, resumoUnico, type EstoqueUnico } from "./estoque-unico-calculo.ts";

// ── Planilha: todas as linhas, com o total conferido ──
const cab = ["Código", "Produto", "Categoria", "Quantidade", "Preço Custo", "Preço Venda"];
const linhas = [cab, ["10", "Vestido Lua", "Vestidos", 2, 50, 120], ["11", "Saia Total Look", "Saias", 1, 30, 80], ["12", "Blusa Sol", "Blusas", 0, 20, 60]];
const p = lerPlanilha("Plan1", linhas)!;
assert.equal(p.registros.length, 3, "produto com a palavra total no nome continua produto; saldo zero também é lido");
const pr = provar(somar(p.registros), p.total, { nome: "linhas", total: p.linhas_total, lidas: p.linhas_lidas }, p.nao_explicadas.length);
assert.deepEqual([pr.completa, pr.pecas, pr.custo, pr.venda], [true, 3, 130, 320]);

// Linha que o código não entende: vira parcial, com o motivo; nunca um total calado.
const ruim = lerPlanilha("Plan1", [...linhas, ["13", "Calça Mar", "Calças", "muitas", 10, 20]])!;
const pruim = provar(somar(ruim.registros), ruim.total, { nome: "linhas", total: ruim.linhas_total, lidas: ruim.linhas_lidas }, ruim.nao_explicadas.length);
assert.equal(pruim.completa, false); assert.match(pruim.motivos.join(), /não foi entendida/);

// Página que faltou, e soma que não fecha com o total do arquivo.
const s = somar(p.registros);
assert.match(provar(s, { produtos: null, pecas: 3, custo: 130, venda: 320 }, { nome: "páginas", total: 10, lidas: 9 }, 0).motivos.join(), /faltam 1 de 10 páginas/);
assert.match(provar(s, { produtos: null, pecas: 4, custo: 130, venda: 320 }, { nome: "páginas", total: 1, lidas: 1 }, 0).motivos.join(), /não fecha/);
assert.equal(provar(s, null, { nome: "páginas", total: 1, lidas: 1 }, 0).completa, false, "PDF sem total próprio não é prova");

// ── PDF: colunas pela posição, em duas faixas de páginas, com o nome invadindo a unidade ──
const L = (pagina: number, y: number, ...it: [number, string][]): LinhaPos => ({ pagina, y, it: it.map(([x, t]) => ({ x, r: x + t.length * 4, s: t })) });
const cabPdf = (pg: number) => L(pg, 700, [20, "Código"], [80, "Produto"], [300, "Un"], [360, "Quantidade"], [440, "Custo"], [520, "Total Custo"]);
const e = estadoInicial();
const f1 = lerFaixaPdf([cabPdf(1), L(1, 680, [20, "1"], [80, "Malha Azul"], [300, "MT"], [360, "10,50"], [440, "2,00"], [520, "21,00"])], e);
const volta = JSON.parse(JSON.stringify(e)); // o estado passa pelo banco entre uma faixa e outra
const f2 = lerFaixaPdf([cabPdf(2), L(2, 680, [20, "2"], [80, "Pano Copa"], [300, "PC"], [360, "4"], [440, "5,00"], [520, "20,00"]), L(2, 660, [80, "Total"], [520, "41,00"])], volta);
const ppdf = provar(somar(f2, somar(f1)), volta.total, { nome: "páginas", total: 2, lidas: 2 }, volta.nao.length);
assert.deepEqual([ppdf.completa, ppdf.custo, f1[0].unidade, f2[0].unidade], [true, 41, "MT", "PC"], JSON.stringify(ppdf));

assert.equal(dataDoRelatorio([], "estoque_2026-12-08.csv", "2026-12-26")?.data, "2026-12-08");

assert.equal(dataDoRelatorio(["Emissão: 10/07/2026 09:42", "Período: 01/01/2026 à 30/06/2026"], "x.pdf", "2026-12-26")?.data, "2026-06-30");
assert.deepEqual([estoqueDe(["Tipo: Acabado Armazenador: LOJA"]), estoqueDe(["CNPJ: 11.222.333/0001-44"]), estoqueDe(["Relatório"])], ["LOJA", "11222333000144", null]);

// ── PDF: título de coluna em duas linhas, embaixo ou em volta do cabeçalho ──
const e2 = estadoInicial();
const volta2 = lerFaixaPdf([L(1, 710, [440, "Total R$"], [540, "Total R$"]), L(1, 702, [20, "Código"], [80, "Descrição"], [300, "UN"], [340, "Estoque"]), L(1, 694, [420, "(Preço de custo)"], [520, "(Preço de venda)"]),
  L(1, 680, [20, "516"], [80, "Bermuda Lua"], [300, "UN"], [350, "-1"], [440, "- 169,90"], [540, "- 369,90"]), L(1, 660, [20, "517"], [80, "Blusa Sol"], [300, "UN"], [350, "2"], [440, "100,00"], [540, "240,00"])], e2);
assert.deepEqual(volta2.map((g) => [g.quantidade, g.custo_total, g.venda_total]), [[-1, -169.9, -369.9], [2, 100, 240]]);
const e3 = estadoInicial();
const per = lerFaixaPdf([L(1, 700, [20, "Código:"], [70, "Mercadoria:"], [290, "Estoque Compras:"], [400, "Vendas:"], [450, "Estoque"], [500, "Pr Compra"], [560, "Pr Venda"], [620, "Pr Compra"], [680, "Pr Venda"]), L(1, 692, [290, "Anterior:"], [452, "Final:"], [500, "Unitário:"], [560, "Unitário:"], [622, "Total:"], [682, "Total:"]),
  L(1, 680, [20, "16049"], [70, "Bag"], [300, "1"], [420, "0"], [465, "3"], [510, "34,95"], [570, "69,90"], [625, "104,85"], [685, "209,70"])], e3);
assert.deepEqual([per[0].quantidade, per[0].custo, per[0].venda, per[0].custo_total, per[0].venda_total], [3, 34.95, 69.9, 104.85, 209.7]);

// Planilha com "Qtd Disponível" ao lado de "Qtd Original": vale a disponível.
const disp = lerPlanilha("Estoque Atual", [["Estoque Atual por Produto"], ["Ref.", "Produto", "Fornecedor", "Qtd Disponível", "Qtd Original", "Custo Unitário (R$)", "Preço de Venda (R$)", "Valor Total Custo (R$)", "Valor Total Venda (R$)", "Data de Entrada"], ["R1", "Bata Sol", "Marca Um", 2, 5, 100, 250, 200, 500, "06/10/2026"]])!;
assert.deepEqual(disp.registros.map((g) => [g.quantidade, g.custo, g.venda, g.custo_total, g.venda_total, g.ultima_entrada]), [[2, 100, 250, 200, 500, "2026-10-06"]]);

// ── Conferência do texto da IA ──
const resumo = { valor: 13050.4, pct: 37.7, pecas: 1240, nome: "Vestido Lua" };
assert.deepEqual(naoConferidos("São R$ 13.050 (37,7%) em 1.240 peças, R$ 13 mil.", resumo), []);
assert.deepEqual(naoConferidos("São R$ 14.000, 40% e 900 peças.", resumo), ["R$ 14.000", "40%", "900 peças"]);
assert.deepEqual(itensDesconhecidos(["vestido lua", "Vestido Sol"], resumo), ["Vestido Sol"]);

const tecido = { nome: "ALFAIATARIA 95%POLIESTER 5%ELASTANO", conj: "CONJ 589.01 / BEGE", pct: 96.3, metros: 25113.353, pecas: 5844, valor: 445436 };
assert.deepEqual(naoConferidos("ALFAIATARIA 95%POLIESTER 5%ELASTANO, 96,3% do valor, 25.113,353 MT e 40%.", tecido), ["40%"], "número dentro do nome não conta");
assert.equal(emPortugues("De 2026-11-10: 96.3%, 25113.353 MT, 447.61 KG, 5844 peças, R$ 445.436 e CONJ 589.01 / BEGE em 2026.", tecido), "De 10/11/2026: 96,3%, 25.113,353 MT, 447,61 KG, 5.844 peças, R$ 445.436 e CONJ 589.01 / BEGE em 2026.");

// ── O que as telas recebem ──
const base = { id: "a", loja: "", cnpj: null, nome: "a.pdf", data: "2026-10-05", data_origem: "arquivo", colunas: {}, unidade_leitura: "páginas", unidades_total: 2, unidades_lidas: 2, produtos: 2, pecas: 10, custo: 100, venda: 300, soma_custo: 100, soma_venda: 300, total_arquivo: null, negativos: 0, negativos_regra: "abatem", unidades: null, analise: null, analise_status: null, analise_motivo: null, analise_em: null,
  resumo: { valor_em: "preço de custo", valor_total: 100, produtos_com_saldo: 2, produtos_sem_saldo: 0, tem: { categoria: true, marca: false, fornecedor: false, entrada: false }, vendas: { tem: true, base: "vendas por produto", dias: 20, janela_curta: true }, por_marca: [], por_fornecedor: [], maiores: [], cobertura: { meses: 3, venda_media_mes: 100 },
    por_categoria: [{ nome: "Saias", produtos: 1, pecas: 4, valor: 40, custo: 40, venda: 120, pct: 40, parado_pecas: 4, parado_valor: 40, vendidas: 0, dias_de_estoque: null }], parados: { produtos: 1, pecas: 4, valor: 40, custo: 40, venda: 120, pct: 40 }, parados_lista: [] } };
const u = (...v: object[]) => ({ vigentes: v, outras: [] }) as unknown as EstoqueUnico;
assert.equal(fotoUnica(u()), null, "sem extração completa: sem base");
assert.equal(resumoUnico(u()).valor, null);
assert.deepEqual([fotoUnica(u(base))!.valor_custo, mesesUnicos(u(base)), paradosUnicos(u(base))!.parcialDias], [100, 3, true]);
const semCusto = { ...base, id: "b", nome: "b.pdf", custo: null, venda: 50 };
assert.equal(fotoUnica(u(base, semCusto))!.valor_custo, 100);
assert.match(notaDosPrecos(u(base, semCusto).vigentes)!, /1 dos 2 estoques: b\.pdf/);
assert.equal(fotoUnica(u({ ...base, pecas: null, unidades: [] }))!.pecas, null, "unidades misturadas: sem total de peças");
assert.equal(paradosUnicos(u({ ...base, resumo: { ...base.resumo, vendas: { tem: false } } })), null, "sem histórico de vendas não há parado");
assert.match(paradosUnicos(u({ ...base, resumo: { ...base.resumo, vendas: { tem: true, base: "vendas por produto", de: "2026-11-10", ate: "2026-12-26", dias: 47, janela_curta: true } } }))!.periodo, /10\/11\/2026 a 26\/12\/2026 \(47 dias\)/);
assert.match(paradosUnicos(u({ ...base, resumo: { ...base.resumo, vendas: { tem: true, base: "vendas por produto", de: "2026-09-01", ate: "2026-12-14", dias: 105, dias_cobertos: 46, janela_curta: true } } }))!.periodo, /só tem vendas por produto de 46 desses 105 dias/);
const acumulado = { ...base.resumo, vendas: { tem: true, base: "coluna do relatório", ate: "2026-12-23", dias: null, janela_curta: true, sem_inicio: true } } as unknown as Parameters<typeof baseDoParado>[0];
assert.match(baseDoParado(acumulado), /^Período comparado: vendas acumuladas no sistema da loja até 23\/12\/2026, sem a data de início/);
assert.match(baseDoParado(acumulado), /indício, não como certeza/);
assert.equal(motivoSemParado(u({ ...base, resumo: { ...base.resumo, parados: undefined, vendas: { tem: false, motivo: "o cruzamento não fecha" } } })), "Não dá para afirmar o que está parado: o cruzamento não fecha.");
assert.equal(paradoSemBase("O estoque soma R$ 10. O produto com mais dinheiro parado em estoque é TÊNIS, com 142 peças.").length, 1, "número de parado sem base é apontado");
assert.deepEqual(paradoSemBase("Não dá para afirmar o que está parado: 2.201 itens com saldo negativo. O sistema tem 2.201 itens com saldo negativo, a acertar antes de medir o que está parado. O produto com mais dinheiro em estoque é TÊNIS, com 142 peças."), []);
assert.deepEqual(itensDesconhecidos(["Peças com 181 a 365 dias desde a entrada", "peças de 181 a 365 dias", "peças de 10 a 20 dias"], { idade: [{ faixa: "181 a 365 dias" }] }), ["peças de 10 a 20 dias"]);
assert.deepEqual(paradoSemBase("Motivo: o Hub só tem 1 dia de vendas por produto desta loja, pouco demais para dizer o que está parado."), []);
console.log("estoque-extrator: tudo certo");
