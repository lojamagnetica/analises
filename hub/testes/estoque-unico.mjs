// Teste de tela: estoque pela fonte única (regra de 26/12/2026), com dados fictícios.
// Leitura completa mostra os totais e a prova; unidades misturadas não têm total de peças; parcial não mostra total;
// sem extração é "sem base"; e a loja (função devolve null) continua com a tela de hoje.
// Rode com o site servido: node testes/estoque-unico.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const vendas = { tem: true, base: "vendas por produto", de: "2026-12-01", ate: "2026-12-14", dias: 14, janela_curta: true, casadas: 95 };
const extracao = (o = {}) => ({ id: "x1", loja: "", cnpj: null, nome: "estoque.pdf", data: "2026-12-14", data_origem: "arquivo", colunas: {}, unidade_leitura: "páginas", unidades_total: 162, unidades_lidas: 162, produtos: 900, pecas: 5844, custo: 95266.49, venda: 234127.83, soma_custo: 95266.49, soma_venda: 234127.83,
  total_arquivo: { produtos: 900, pecas: 5844, custo: 95266.49, venda: 234127.83 }, negativos: 0, negativos_regra: "abatem", unidades: null, analise: null, analise_status: null, analise_motivo: null, analise_em: null, vigente: true,
  resumo: { valor_em: "preço de custo", valor_total: 95266.49, produtos_com_saldo: 890, produtos_sem_saldo: 10, tem: { categoria: true, marca: false, fornecedor: false, entrada: false }, vendas, por_marca: [], por_fornecedor: [], maiores: [], cobertura: { meses: 1.1, venda_media_mes: 212000, meses_de_caixa: 1 },
    por_categoria: [{ nome: "SAIA", produtos: 90, pecas: 300, valor: 40000, custo: 40000, venda: 90000, pct: 42, parado_pecas: 200, parado_valor: 30000, vendidas: 9, dias_de_estoque: 400 }],
    parados: { produtos: 700, pecas: 4000, valor: 70000, custo: 70000, venda: 160000, pct: 73.5 }, parados_lista: [{ produto: "SAIA LUA", codigo: "9", pecas: 8, custo: 900, venda: 2000, valor: 900, categoria: "SAIA", marca: null, dias: null }], repor: [] }, ...o });
const analise = { saude: { veredito: "atencao", porque: "R$ 70.000 sem venda no período." }, parado: { texto: "Texto do parado.", onde: [{ nome: "SAIA", texto: "R$ 30.000" }] }, encalhadas: [], marca: { texto: "O relatório não traz a marca.", itens: [] }, repor: { texto: "Nada a repor.", itens: [] }, acoes: [{ movimento: "exposicao", itens: ["SAIA LUA"], acao: "Levar para a vitrine" }], limites: ["Histórico curto."], avisos: ["número que não está no resumo: 12%"] };

async function abrir(unico, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 1800 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const l = lojaBase({ tipo: "Consultoria" });
  await simular(page, { tabelas: { ...l.tabelas, loja_equipe: [{ id: "e1", portal_id: l.portal, nome: "Ana", funcao: "Vendedora", ativo: true }], loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_posts: [], loja_crediario_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [], loja_marca_kit: [], loja_estoque_foto: [{ id: "f1", portal_id: l.portal, loja: "", data: "2026-12-10", criado_em: "2026-12-10T12:00:00Z", valor_custo: 11111, valor_venda: null, pecas: 77, produtos: 1, arquivo: "velho", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0 }] }, rpc: { estoque_unico: () => unico }, ...extra });
  return page;
}
const texto = async (page, caminho, espera) => { await page.goto(`${BASE}${caminho}`); await page.locator(espera).first().waitFor({ timeout: 20000 }); return (await page.locator("main").innerText()).replace(/\u00a0/g, " "); };
const quebrado = extracao({ resumo: { ...extracao().resumo, parados: undefined, parados_lista: undefined, repor: undefined, vendas: { tem: false, motivo: "o cruzamento das vendas com o estoque não fecha" } } });
const acumulado = extracao({ resumo: { ...extracao().resumo, vendas: { tem: true, base: "coluna do relatório", ate: "2026-12-23", dias: null, janela_curta: true, sem_inicio: true } } });
const inicioDe = async (p) => { await p.goto(`${BASE}/inicio/`); await p.getByText(/95\.266/).first().waitFor({ timeout: 20000 }); return (await p.locator("main").innerText()).replace(/\u00a0/g, " "); };
const [completa, misturada, sembase, loja, inicio, semCruzar, inicioSemCruzar, acum, inicioAcum] = await Promise.all([
  abrir({ vigentes: [extracao({ analise, analise_status: "com_aviso" })], outras: [{ nome: "novo.pdf", loja: "", data: "2026-12-20", status: "parcial", motivo: "faltam 3 de 40 páginas", unidade_leitura: "páginas", unidades_total: 40, unidades_lidas: 37 }] }).then((p) => texto(p, "/estoque/", "[data-estoque-conferido]")),
  abrir({ vigentes: [extracao({ pecas: null, venda: null, unidades: [{ unidade: "MT", quantidade: 251.5, produtos: 12, custo: 90000, venda: null }, { unidade: "KG", quantidade: 44.7, produtos: 3, custo: 5266.49, venda: null }] })], outras: [] }).then((p) => texto(p, "/estoque/", "[data-unidades]")),
  abrir({ vigentes: [], outras: [] }).then((p) => texto(p, "/estoque/", "[data-estoque-conferido]")),
  abrir(null).then((p) => texto(p, "/estoque/", ".frente-pagina")),
  abrir({ vigentes: [extracao()], outras: [] }).then(async (p) => { await p.goto(`${BASE}/inicio/`); await p.getByText(/95\.266/).first().waitFor({ timeout: 20000 }); return (await p.locator("main").innerText()).replace(/\u00a0/g, " "); }),
  abrir({ vigentes: [quebrado], outras: [] }).then((p) => texto(p, "/estoque/", "[data-estoque-conferido]")),
  abrir({ vigentes: [quebrado], outras: [] }).then(inicioDe),
  abrir({ vigentes: [acumulado], outras: [] }).then((p) => texto(p, "/estoque/", "[data-estoque-conferido]")),
  abrir({ vigentes: [acumulado], outras: [] }).then(inicioDe),
]);
ok(/R\$ 95\.266,49/.test(completa) && /R\$ 234\.127,83/.test(completa) && /5\.844 peças/.test(completa), "completa: os dois preços com centavos e as peças");
ok(/162 de 162 páginas/.test(completa), "completa: a prova da leitura");
ok(!/11\.111/.test(completa), "a foto antiga não aparece junto");
ok(/Leitura parcial/.test(completa) && /Faltam 3 de 40 páginas/.test(completa) && /Nenhum total sai daqui/.test(completa), "parcial diz o que falta e não dá total");
ok(/pede atenção/.test(completa) && /O relatório não traz a marca/.test(completa) && /período curto/.test(completa), "diagnóstico, sem marca inventada e com o aviso do período curto");
ok(/Conferir antes de usar/.test(completa), "número fora do resumo aparece como aviso");
ok(/metros/.test(misturada) && /251,5/.test(misturada) && /quilos/.test(misturada) && !/\d peças em/.test(misturada), "unidades separadas, sem total único de peças");
ok(/sem base/i.test(sembase) && !/11\.111/.test(sembase), "sem extração: sem base, sem o número antigo");
ok(/11\.111/.test(loja) && !/Só a equipe vê/.test(loja), "a loja continua com a tela de hoje");
ok(!/Análise parcial: o Hub leu/.test(inicio), "Início: o total provado não cai na suspeita de leitura parcial");
ok(!/siga comprando/.test(inicio) && /Gire os 700 produtos parados/.test(inicio), "Início: com muito valor parado, não manda seguir comprando");
ok(/Não dá para afirmar o que está parado: o cruzamento das vendas com o estoque não fecha/.test(semCruzar) && !/70\.000/.test(semCruzar) && !/produtos parados/.test(inicioSemCruzar), "cruzamento que não fecha: nenhum número de parado, só o motivo");
ok(/Período comparado: vendas de 01\/12\/2026 a 14\/12\/2026/.test(completa) && /vendas de 01\/12\/2026 a 14\/12\/2026/.test(inicio), "o período das vendas aparece no Estoque e no Início");
ok(/acumuladas no sistema da loja até 23\/12\/2026, sem a data de início/.test(acum) && /indício/.test(acum) && /sem a data de início/.test(inicioAcum), "vendas sem data de início: diz isso e trata como indício");
await browser.close();
console.log("estoque-unico: tudo certo");
