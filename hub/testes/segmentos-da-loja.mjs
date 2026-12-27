// Teste de tela (aprovado pela Camilla em 23/12/2026): o segmento da loja aceita várias opções (multimarca), com Acessórios
// na lista e UM principal, que define a foto do topo do Início. Os outros valem para o Montador (biblioteca e Modelos do mês).
// 1) A equipe marca Feminino + Masculino + Acessórios no Editar portal, salva e recarrega: os 3 continuam marcados.
// 2) O topo do Início continua com a foto oficial de Moda feminina (o principal).
// 3) O Montador tem um atalho para cada segmento da loja (feminino, masculino, acessórios; não calçados), cada um com os seus modelos.
// 4) Loja com um segmento só: o Montador mostra só o dela, como antes.
// Rode com o site servido: node testes/segmentos-da-loja.mjs [porta]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();

const html = (cor) => `<div style="width:1080px;height:1350px;background:${cor}"><h1 data-campo="t1">Título</h1></div>`;
const design = (id, nome, segmento) => ({
  id, segmento, colecao: "Teste", nome, grupo: "Teste", ordem: 1, largura: 1080, altura: 1350,
  campos: [{ chave: "t1", rotulo: "Título", tipo: "texto", valor: "Título" }], liberado: true, categoria: null, objetivo: "desejo",
  capa: null, origem: "canva", situacao: "aprovado", motivo: null, original: null, html: html("#fca"),
});
const modeloMes = (id, segmento, nome) => ({ id, mes: "2026-12", segmento, ordem: 1, nome, descricao: null, referencia_url: null, referencia_perfil: null, referencia_data: null, curtidas: null, comentarios: null, slides: [{ tit: "Capa" }], liberado: true });
function tabelas(segmentos) {
  const l = lojaBase();
  const P = l.portal;
  Object.assign(l.tabelas.portais[0], { segmentos, segmento_capa: "feminino", segmento: null });
  Object.assign(l.tabelas.portal_entrada[0], { concluida_em: "2026-12-23T12:00:00Z", historico: [] });
  return { P, t: { ...l.tabelas, ...conteudoLiberado(P),
    loja_marca_kit: [{ portal_id: P, identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } } }],
    loja_montadores: [], modelos_datas: [], loja_posts: [], plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [],
    modelos_design: [design("d1", "Look feminino", "Multimarca feminina"), design("d2", "Look masculino", "Multimarca masculina"), design("d3", "Bolsa da semana", "Acessórios"), design("d4", "Sandália nova", "Calçados")],
    modelos_mes: [modeloMes("m1", "Multimarca feminina", "Mês feminino"), modeloMes("m2", "Multimarca masculina", "Mês masculino"), modeloMes("m3", "Calçados", "Mês calçados")],
    loja_area_estado: [{ portal_id: P, area: "gestao", estado: "liberada" }],
    loja_equipe: [], loja_caixa: [], loja_plano_mes: [], loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [],
  } };
}
const rpc = { meu_contrato: () => [], contrato_foco: () => [] };
const nomes = async (page) => page.locator(".capa-modelo .capa-nome").allInnerTexts();

// 1) A equipe marca os 3 segmentos e salva; ao recarregar, os 3 continuam marcados e o principal é o feminino.
{
  const { P, t } = tabelas(["feminino"]);
  t.perfis.push({ id: "u-eq", nome: "Equipe Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null });
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc, usuario: { id: "u-eq", email: "e@e.com" } });
  await page.goto(`${BASE}/equipe/portal/?id=${P}`);
  const caixa = page.locator("[data-segmentos-da-loja]");
  await caixa.waitFor({ timeout: 20000 });
  await caixa.locator("[data-segmento=masculino]").check();
  await caixa.locator("[data-segmento=acessorios]").check();
  await caixa.getByRole("button", { name: "Salvar os segmentos" }).click();
  await page.getByText(/Segmentos salvos/).waitFor({ timeout: 10000 }).catch(() => null);
  const linha = banco.tabelas.portais[0];
  ok(JSON.stringify(linha.segmentos) === JSON.stringify(["feminino", "masculino", "acessorios"]) && linha.segmento_capa === "feminino", "salvou os 3 segmentos com o feminino como principal");
  await page.reload();
  await caixa.waitFor({ timeout: 20000 });
  const marcados = await caixa.locator("input[type=checkbox]:checked").evaluateAll((es) => es.map((e) => e.getAttribute("data-segmento")));
  ok(marcados.length === 3 && ["feminino", "masculino", "acessorios"].every((x) => marcados.includes(x)), "ao recarregar, os 3 continuam marcados");
  ok((await caixa.innerText()).includes("principal") && (await caixa.locator("[data-principal=feminino]").count()) === 0, "o principal continua o feminino");
  await page.close();
}

// 2) e 3) Loja com os 3 segmentos: foto do topo feminina; Montador com feminino, masculino e acessórios.
{
  const { t } = tabelas(["feminino", "masculino", "acessorios"]);
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/inicio/`);
  await page.locator(".heroi").first().waitFor({ timeout: 20000 });
  const estilo = await page.locator(".heroi").first().getAttribute("style");
  ok(/segmentos\/feminino\.jpg/.test(estilo ?? ""), "o topo do Início continua com a foto oficial de Moda feminina (principal)");
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-indice-montador]").waitFor({ timeout: 20000 });
  const abas = await page.locator("[data-indice-montador]").getByRole("tab").allInnerTexts();
  ok(abas.some((a) => /Feminino/.test(a)) && abas.some((a) => /Masculino/.test(a)) && abas.some((a) => /Acessórios/.test(a)) && !abas.some((a) => /Calçados/.test(a)), `um atalho por segmento da loja (${abas.join(" · ")})`);
  const vistos = [];
  for (const [aba, nome] of [["Feminino", "Look feminino"], ["Masculino", "Look masculino"], ["Acessórios", "Bolsa da semana"]]) {
    await page.locator("[data-indice-montador]").getByRole("tab", { name: new RegExp(aba) }).click();
    if (!(await page.locator("[data-secao=unica][aria-selected=true]").count())) await page.locator("[data-secao=unica]").click();
    await page.locator(".capa-modelo").first().waitFor({ timeout: 20000 });
    const n = await nomes(page);
    if (n.includes(nome) && !n.includes("Sandália nova")) vistos.push(aba);
  }
  ok(vistos.length === 3, `cada atalho mostra os modelos do seu segmento, sem os de calçados (${vistos.join(", ")})`);
  await page.locator("[data-indice-montador]").getByRole("tab", { name: /Masculino/ }).click();
  await page.locator("[data-secao=campanhas]").click();
  await page.locator("[data-meses] button", { hasText: "1 pasta" }).first().click();
  await page.getByRole("button", { name: "Abrir a pasta Carrosséis do mês" }).click();
  const txt = await page.locator("main").innerText();
  ok(/Mês masculino/.test(txt) && !/Mês calçados/.test(txt), "os carrosséis do mês do masculino na pasta do mês, sem os de calçados");
  await page.close();
}

// 4) Loja com um segmento só: só o feminino, como antes.
{
  const { t } = tabelas(["feminino"]);
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-secao=unica]").click({ timeout: 20000 });
  await page.locator(".capa-modelo").first().waitFor({ timeout: 20000 });
  const n = await nomes(page);
  ok(n.includes("Look feminino") && !n.includes("Look masculino") && !n.includes("Bolsa da semana"), `loja de um segmento: só os modelos dele (${n.join(", ")})`);
  ok((await page.locator("[data-indice-montador]").getByRole("tab", { name: /Masculino|Acessórios/ }).count()) === 0, "loja de um segmento: só o atalho dele");
  await page.locator("[data-secao=campanhas]").click();
  await page.locator("[data-meses] button", { hasText: "1 pasta" }).first().click();
  await page.getByRole("button", { name: "Abrir a pasta Carrosséis do mês" }).click();
  const txt = await page.locator("main").innerText();
  ok(/Mês feminino/.test(txt) && !/Mês masculino/.test(txt), "loja de um segmento: carrosséis do mês só do segmento dela");
  await page.close();
}

await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("segmentos-da-loja: tudo certo");
