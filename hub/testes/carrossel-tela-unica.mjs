// Teste de tela (pedido da Mila, 27/12/2026): o carrossel inteiro numa tela só. Todos os slides lado a lado, com Editar e
// Baixar em cada um; várias fotos de uma vez, na ordem (o fundo e as peças recortadas ficam de fora); todos os textos num
// lugar; rascunho guardado no aparelho. Vale para os carrosséis da biblioteca e para os Carrosséis do mês.
// Rode com o site servido: node testes/carrossel-tela-unica.mjs [porta] [pasta dos prints]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { aceitarNaTela, conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`, SHOTS = process.argv[3];
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const FOTOS = ["p02", "p04", "p05", "p06"].map((n) => fileURLToPath(new URL(`../public/modelos/datas/dia-das-maes/canva-${n}.jpg`, import.meta.url)));

const foto = (k, rotulo) => ({ chave: k, rotulo, tipo: "foto", valor: "" });
const texto = (k, rotulo, valor) => ({ chave: k, rotulo, tipo: "texto", valor });
const EX = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#999"/></svg>');
const design = (id, ordem, campos) => ({
  id, segmento: "Multimarca feminina", colecao: "Coleção Teste", nome: `Tela ${id}`, grupo: "Coleção Teste", ordem, largura: 1080, altura: 1350, campos,
  liberado: true, categoria: null, objetivo: "desejo", capa: null, origem: "canva", situacao: "aprovado", motivo: null, original: null,
  fotos_modelo: Object.fromEntries(campos.filter((c) => c.tipo === "foto").map((c) => [c.chave, EX])),
  html: `<html><head></head><body style="margin:0"><div style="width:1080px;height:1350px;position:relative;background:#eee">${campos.map((c, i) => c.tipo === "foto"
    ? `<img data-campo="${c.chave}" ${c.rotulo === "Bolsa" ? "data-peca" : ""} style="position:absolute;left:${i * 200}px;top:300px;width:190px;height:400px;object-fit:cover">`
    : `<p data-campo="${c.chave}" style="position:absolute;left:40px;top:${i * 90}px;font-size:60px">${c.valor}</p>`).join("")}</div></body></html>`,
});
const l = lojaBase(), P = l.portal;
Object.assign(l.tabelas.portais[0], { segmentos: ["feminino"], segmento_capa: "feminino" });
Object.assign(l.tabelas.portal_entrada[0], { concluida_em: "2026-12-23T12:00:00Z", historico: [] });
const tabelas = { ...l.tabelas, ...conteudoLiberado(P), loja_montadores: [], loja_posts: [], plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [], modelos_datas: [], cal_modulos: [],
  loja_marca_kit: [{ portal_id: P, identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } } }],
  modelos_design: [
    design("s1", 1, [foto("foto", "Foto de fundo"), texto("tit", "Título", "A capa"), texto("arroba", "O @ da sua loja", "@nomedaloja")]),
    design("s2", 2, [foto("fundo", "Foto de fundo (se quiser trocar)"), foto("f1", "Foto 1"), foto("f2", "Foto 2"), foto("item1", "Bolsa"), texto("tit", "Título", "O meio"), texto("arroba", "O @ da sua loja", "@nomedaloja")]),
    design("s3", 3, [foto("foto", "Foto do cenário (a mesma da capa)"), texto("tit", "Título", "O fim")]),
  ],
  modelos_carrossel: [{ id: "k1", nome: "Carrossel teste", colecao: "Coleção Teste", fonte: "design", pecas: ["s1", "s2", "s3"], situacao: "aprovado", motivo: null, ordem: 1, revisado_por: null, revisado_em: null, textos: {}, fotos: {} }],
  modelos_mes: [{ id: "mm1", mes: "2026-12", segmento: "Multimarca feminina", ordem: 1, nome: "Do mês", descricao: null, referencia_url: null, slides: [
    { tipo: "capa", kic: "NOVIDADE", tit: "Chegou", pre: "" }, { tipo: "frase", kic: "", tit: "Só texto", pre: "Explicação" }, { tipo: "comparar", kic: "", tit: "Dia e noite", pre: "um | dois" }], liberado: true }],
};
const rpc = { meu_contrato: () => [], contrato_foco: () => [] };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 1000 }, acceptDownloads: true });
async function pagina() {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => { falhas.push(e.message); console.log("erro na página:", e.message); });
  await simular(page, { tabelas, rpc }); await aceitarNaTela(page);
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-secao=colecoes]").waitFor({ timeout: 40000 });
  return page;
}
const abrir = async (page) => {
  await page.locator("[data-secao=colecoes]").click();
  await page.getByRole("button", { name: "Abrir a coleção Coleção Teste" }).click();
  await page.getByRole("button", { name: "Abrir o carrossel Carrossel teste" }).click();
  await page.locator("[data-deck] [data-slide]").nth(2).waitFor();
  await page.waitForTimeout(1500);
};
const contagem = (page) => page.locator("[data-contagem]").innerText();
const src = (page, n, k) => page.frameLocator(`[data-slide="${n}"] iframe`).locator(`[data-campo="${k}"]`).getAttribute("src").then((s) => s ?? "");
const lido = (page, n, k) => page.frameLocator(`[data-slide="${n}"] iframe`).locator(`[data-campo="${k}"]`).innerText();

let page = await pagina();
await abrir(page);
{
  const y = await page.locator("[data-slide]").evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().top)));
  ok(y.length === 3 && new Set(y).size === 1, `os 3 slides lado a lado (${y.join(", ")})`);
  ok(await page.getByRole("tab", { name: /Coleções/ }).count() === 1, "o índice da biblioteca continua em cima");
  ok(await page.locator("[data-editor-do-slide]").count() === 0, "o editor completo só abre no Editar");
  ok(await contagem(page) === "0 de 3 fotos são suas", `conta só os lugares de foto da loja (${await contagem(page)})`);
}
// Fotos de uma vez
await page.getByLabel("Escolher várias fotos").setInputFiles(FOTOS.slice(0, 2));
await page.getByText(/2 fotos colocadas/).waitFor({ timeout: 15000 });
ok(/Ainda falta 1 foto/.test(await page.locator("[data-passo=fotos]").innerText()), "com menos fotos, diz quantas faltam");
await page.waitForTimeout(500);
{
  const capa = await src(page, 1, "foto"), f1 = await src(page, 2, "f1");
  ok(/^data:image\/jpeg/.test(capa) && /^data:image\/jpeg/.test(f1) && capa !== f1, "as fotos entram na ordem: capa, depois o slide 2");
  ok(!/jpeg/.test(await src(page, 2, "fundo")) && !/jpeg/.test(await src(page, 2, "item1")), "o fundo e a peça recortada não recebem foto do lote");
  ok(await src(page, 3, "foto") === capa, "o cenário 'a mesma da capa' acompanha a capa");
}
await page.getByLabel("Escolher várias fotos").setInputFiles(FOTOS.slice(2, 4));
await page.getByText(/1 foto colocada/).waitFor({ timeout: 15000 });
ok(/1 ficou de fora/.test(await page.locator("[data-passo=fotos]").innerText()) && await contagem(page) === "3 de 3 fotos são suas", "o segundo lote completa o que faltava e avisa a que sobrou");
{
  const antes = await src(page, 2, "f1");
  await page.getByLabel("Slide 2: Foto 1").setInputFiles(FOTOS[3]); await page.waitForTimeout(900);
  ok(await src(page, 2, "f1") !== antes, "dá para trocar só uma foto");
}
// Textos num lugar só
const textos = page.locator("[data-passo=textos]");
await textos.getByLabel("O @ da sua loja, em todos os slides").fill("@minhaloja");
await textos.locator("textarea").nth(1).fill("Meio novo");
await page.waitForTimeout(500);
ok(await lido(page, 1, "arroba") === "@minhaloja" && await lido(page, 2, "arroba") === "@minhaloja", "o @ muda em todos os slides de uma vez");
ok(await lido(page, 2, "tit") === "Meio novo", "o texto do painel muda no slide na hora");
// Editor do slide e painel conversam
await page.getByRole("button", { name: "Editar o slide 2" }).click();
const ed = page.locator('[data-editor-do-slide="2"]'); await ed.waitFor();
await page.waitForTimeout(800);
ok(await ed.locator("textarea").first().inputValue() === "Meio novo", "o editor abre com o que já foi escrito");
await textos.locator("textarea").nth(1).fill("Pelo painel"); await page.waitForTimeout(400);
ok(await ed.locator("textarea").first().inputValue() === "Pelo painel", "mudar no painel muda no editor aberto");
await ed.locator("textarea").first().fill("Pelo editor"); await page.waitForTimeout(400);
ok(await textos.locator("textarea").nth(1).inputValue() === "Pelo editor" && await lido(page, 2, "tit") === "Pelo editor", "mudar no editor muda no painel e no slide");
if (SHOTS) await page.screenshot({ path: `${SHOTS}/teste-editor.png`, fullPage: true });
await ed.getByRole("button", { name: "Pronto" }).click();
// Baixar
{
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar o slide 2" }).click()]);
  ok(/carrossel-teste-02\.png$/.test(d.suggestedFilename()), `baixa um slide só (${d.suggestedFilename()})`);
  await page.getByText("Slide 2 pronto.").waitFor();
  const nomes = []; page.on("download", (x) => nomes.push(x.suggestedFilename()));
  await page.getByRole("button", { name: "Baixar o carrossel (3 imagens)" }).click();
  await page.getByText(/3 imagens prontas/).waitFor({ timeout: 30000 }); await page.waitForTimeout(300);
  ok(nomes.length === 3, `baixa todas (${nomes.join(", ")})`);
}
// Rascunho: fecha na hora, reabre, e também em outra aba.
await textos.locator("textarea").nth(0).fill("Capa minha");
await page.locator("#carrossel-editor").getByRole("button", { name: "Fechar", exact: true }).click();
await page.getByRole("button", { name: "Abrir o carrossel Carrossel teste" }).click();
await page.locator("[data-retomado]").waitFor({ timeout: 8000 });
await page.waitForTimeout(1200);
ok(await lido(page, 1, "tit") === "Capa minha" && await contagem(page) === "3 de 3 fotos são suas", "fechou no meio: reabre com os textos e as fotos");
await page.close();
page = await pagina(); await abrir(page);
ok(await page.locator("[data-retomado]").count() === 1 && await lido(page, 2, "tit") === "Pelo editor", "sair do Hub e voltar: o rascunho continua");
await page.getByRole("button", { name: "Começar de novo" }).click();
await page.waitForTimeout(1000);
ok(await lido(page, 1, "tit") === "A capa" && await contagem(page) === "0 de 3 fotos são suas", "Começar de novo volta ao modelo");
await page.locator("#carrossel-editor").getByRole("button", { name: "Fechar", exact: true }).click();
await page.getByRole("button", { name: "Abrir o carrossel Carrossel teste" }).click(); await page.waitForTimeout(1200);
ok(await page.locator("[data-retomado]").count() === 0, "depois de começar de novo, não sobra rascunho");
// Carrosséis do mês: a mesma tela.
await page.locator("[data-secao=campanhas]").click();
await page.getByRole("button", { name: "Abrir Dezembro" }).click();
await page.getByRole("button", { name: "Abrir a pasta Carrosséis do mês" }).click();
await page.getByRole("button", { name: "Abrir o carrossel", exact: true }).click();
const m = page.locator("#montar"); await m.locator("[data-slide]").nth(2).waitFor(); await page.waitForTimeout(600);
ok(await m.locator("[data-contagem]").innerText() === "0 de 3 fotos são suas", "Carrosséis do mês: o slide só de texto não pede foto, o de comparar pede duas");
await m.getByLabel("Escolher várias fotos").setInputFiles(FOTOS.slice(0, 3));
await m.getByText(/3 fotos colocadas/).waitFor({ timeout: 15000 });
await m.locator("[data-passo=textos] textarea").nth(1).fill("Chegou o verão");
await m.getByRole("button", { name: "Fechar o carrossel" }).click();
await page.getByRole("button", { name: "Abrir o carrossel", exact: true }).click();
await m.locator("[data-retomado]").waitFor({ timeout: 8000 }); await page.waitForTimeout(500);
ok(await m.locator("[data-contagem]").innerText() === "3 de 3 fotos são suas" && await m.locator("[data-passo=textos] textarea").nth(1).inputValue() === "Chegou o verão", "Carrosséis do mês: o rascunho volta com fotos e textos");
if (SHOTS) await m.screenshot({ path: `${SHOTS}/teste-mes.png` });
await page.close();
// Celular: um embaixo do outro, sem sobra lateral, textos recolhidos.
{
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await c.newPage(); await simular(p, { tabelas, rpc });
  await p.goto(`${BASE}/conteudo/montador/`); await p.locator("[data-secao=colecoes]").waitFor({ timeout: 40000 }); await abrir(p);
  const x = await p.locator("[data-slide]").evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().left)));
  ok(new Set(x).size === 1, "no celular, um embaixo do outro");
  await p.getByRole("button", { name: "Editar o slide 2" }).click(); await p.waitForTimeout(900);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no celular, sem sobra lateral");
  ok(await p.locator("[data-passo=textos]").getAttribute("open") === null, "no celular, os textos abrem com um toque");
  await c.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("carrossel-tela-unica: tudo certo");
