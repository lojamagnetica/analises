// Teste de tela (pedido da Camilla, 27/12/2026): a equipe vê a campanha em rascunho no Montador igual à loja, ajusta a arte
// (texto, foto, marca d'água, cor do fundo), salva no modelo e só então aprova; exclui e traz de volta. A loja abre a arte
// do jeito que foi salva e não vê barra, rascunho nem excluído. Em "ver como a loja", a equipe também não vê.
// Rode com o site servido: node testes/montador-equipe-ajusta.mjs [porta]
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { aceitarNaTela, conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC";
writeFileSync("/tmp/foto-teste.png", Buffer.from(PNG, "base64"));
const LOGO = `data:image/png;base64,${PNG}`;

const html = `<!DOCTYPE html><html><head><style>.card{position:relative;width:1080px;height:1350px;background:var(--fundo-arte,var(--tinta))}.foto{position:absolute;left:100px;top:300px;width:600px;height:600px;background-size:cover}</style></head><body><div class="card" data-fundo-marca="#EFE9E0"><div class="foto" data-campo="foto"></div><h1 data-campo="t1" style="color:var(--destaque)">Título</h1></div></body></html>`;
const design = (id, nome, colecao, extra = {}) => ({
  id, segmento: "Todos os nichos", colecao, nome, grupo: colecao, ordem: 1, largura: 1080, altura: 1350, categoria: null, objetivo: "desejo", capa: null, origem: "canva",
  campos: [{ chave: "foto", rotulo: "Foto do look", tipo: "foto", valor: "" }, { chave: "t1", rotulo: "Título", tipo: "texto", valor: "Título" }],
  situacao: "revisar", liberado: false, motivo: null, original: null, ajustes: {}, fotos_modelo: {}, html, ...extra,
});
const SALE = "Janeiro · Summer Sale";
function base() {
  const l = lojaBase(), P = l.portal;
  Object.assign(l.tabelas.portais[0], { segmentos: ["feminino"], segmento_capa: "feminino" });
  Object.assign(l.tabelas.portal_entrada[0], { concluida_em: "2026-12-23T12:00:00Z", historico: [] });
  return { P, t: { ...l.tabelas, ...conteudoLiberado(P),
    loja_marca_kit: [{ portal_id: P, cores: [], identidade: { logo_img: LOGO, cores: { fundo: "#F7F2EA", apoio: "#FFB9DF", destaque: "#A8743F", texto: "#3A2A20" } } }],
    loja_montadores: [], loja_posts: [], plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [], modelos_datas: [], modelos_mes: [],
    modelos_design: [design("a1", "Feed · Capa", SALE), design("a2", "Feed · Meio", SALE), design("a3", "Feed · Fim", SALE), design("a4", "Story · Solta", SALE)],
    modelos_carrossel: [{ id: "k1", nome: "Abertura", colecao: SALE, fonte: "design", pecas: ["a1", "a2", "a3"], situacao: "revisar", motivo: null, ordem: 1, revisado_por: null, revisado_em: null, textos: {}, fotos: {} }],
  } };
}
const rpc = { meu_contrato: () => [], contrato_foco: () => [] };
const { P, t } = base();
const abrirPasta = async (page) => {
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-segmento-aba=feminino]").waitFor({ timeout: 30000 });
  if (!(await page.locator("[data-segmento-aba=feminino][aria-selected=true]").count())) await page.locator("[data-segmento-aba=feminino]").click();
  await page.locator("[data-secao=campanhas]").click({ timeout: 30000 });
  await page.locator('[data-secao="campanha:janeiro"]').click();
  await page.getByRole("button", { name: "Abrir a pasta Summer Sale" }).click();
};
const card = (page, raiz) => page.frameLocator(`${raiz} iframe[title^="Prévia"]`);
const D = (id) => t.modelos_design.find((d) => d.id === id);

{
  const page = await browser.newPage({ viewport: { width: 1300, height: 1800 } });
  await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-indice-montador]").waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  await page.locator("[data-secao=campanhas]").click();
  await page.getByRole("button", { name: "Abrir Janeiro" }).click();
  ok(await page.locator("[data-campanhas=janeiro] [data-mes-vazio]").count() === 1 && await page.locator("[data-campanhas=janeiro] .capa-modelo").count() === 0, "tudo em rascunho: a loja abre o mês e não vê a campanha");
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1300, height: 1800 } });
  page.on("pageerror", (e) => ok(false, `erro na página: ${e.message}`));
  t.perfis.push({ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null });
  await simular(page, { tabelas: t, rpc, usuario: { id: "u-eq", email: "e@e.com" } });
  await aceitarNaTela(page); // clica no "Sim" de toda confirmação
  // Menu da equipe: a mesma tela da loja, com a marca de exemplo ou a de uma loja.
  await page.goto(`${BASE}/equipe/montador/`);
  await page.locator("[data-indice-montador]").waitFor({ timeout: 40000 });
  ok(/Montador de conteúdo/.test(await page.locator("h1").first().innerText()) && await page.getByRole("tab", { name: /Feminino/ }).count() === 1 && await page.getByRole("tab", { name: /Infantil|Brechó|Acessórios/ }).count() === 3, "o Montador da equipe é a mesma tela da loja, com todos os segmentos");
  await page.locator(".cabecalho-marca select").selectOption(P);
  await page.waitForTimeout(800);
  await page.locator("[data-segmento-aba=feminino]").click();
  await page.locator("[data-secao=campanhas]").click({ timeout: 30000 });
  await page.locator('[data-secao="campanha:janeiro"]').click();
  await page.getByRole("button", { name: "Abrir a pasta Summer Sale" }).click();
  const camp = page.locator("[data-campanhas=janeiro]");
  ok(/4 artes e 1 carrossel em rascunho/.test(await camp.innerText()), "a equipe vê a campanha em rascunho, no mesmo lugar da loja");

  await camp.getByRole("button", { name: "Abrir o modelo Story · Solta" }).click();
  const ed = page.locator("#biblioteca-editor");
  const barra = page.locator("[data-barra-equipe=arte]");
  await barra.waitFor();
  await page.waitForTimeout(1200);
  ok(await ed.locator("input[type=date]").count() === 0, "na visão da equipe não há data de loja");
  const cor = () => card(page, "#biblioteca-editor").locator(".card").evaluate((e) => getComputedStyle(e).backgroundColor);
  ok(await cor() === "rgb(255, 185, 223)", `fundo neutro abre na cor da paleta da loja (${await cor()})`);
  await ed.locator("textarea:not([data-legenda-do-post] textarea)").first().fill("Texto da Camilla");
  await ed.locator('input[type=file]').first().setInputFiles("/tmp/foto-teste.png");
  await ed.locator("[data-marca-dagua]").getByRole("button", { name: "No centro" }).click();
  await ed.locator("[data-cor-do-fundo]").getByRole("button", { name: "Destaque" }).click();
  await page.waitForTimeout(500);
  ok(await cor() === "rgb(168, 116, 63)", "a cor do fundo troca por outra da paleta");
  ok(await card(page, "#biblioteca-editor").locator('[data-el="el-marca"]').count() === 1, "a logo entra como marca d'água");
  await barra.getByRole("button", { name: "Salvar no modelo" }).click();
  await barra.getByText(/Salvo no modelo/).waitFor({ timeout: 15000 });
  const a4 = D("a4");
  ok(a4.ajustes.t1 === "Texto da Camilla" && a4.ajustes.__marca === "centro" && a4.ajustes.__fundo === "destaque" && /^data:image/.test(a4.fotos_modelo.foto ?? "") && !a4.ajustes.foto, "texto, marca d'água, cor e foto ficam no modelo");
  ok(a4.situacao === "revisar", "salvar não libera para as lojas");
  await page.waitForTimeout(1000);
  ok(/data:image/.test(await card(page, "#biblioteca-editor").locator(".foto").evaluate((e) => e.style.backgroundImage)), "reaberta, a arte já vem com a foto salva");
  await barra.getByRole("button", { name: "Aprovar para as lojas" }).click();
  await barra.getByText(/as lojas já veem/).waitFor({ timeout: 10000 });
  ok(D("a4").situacao === "aprovado" && D("a4").liberado === true, "aprovar libera a arte");

  // Carrossel: ajuste só da tela, dentro dele; excluir arte tira do carrossel.
  await camp.getByRole("button", { name: "Abrir o carrossel Abertura" }).click();
  const bc = page.locator("[data-barra-equipe=carrossel]"); await bc.waitFor();
  await page.waitForTimeout(800);
  await page.locator("#carrossel-editor textarea:not([data-legenda-do-post] textarea)").first().fill("Só no carrossel");
  await bc.getByRole("button", { name: "Salvar a tela 1" }).click();
  await bc.getByText(/Tela 1 salva/).waitFor({ timeout: 10000 });
  ok(t.modelos_carrossel[0].textos.a1?.t1 === "Só no carrossel" && !D("a1").ajustes.t1, "a tela muda só dentro do carrossel");
  // Salvar uma tela não pode derrubar as outras (27/12/2026: as telas 2 a 5 não abriam mais).
  for (const n of ["2", "3"]) {
    await page.getByRole("button", { name: `Editar o slide ${n}` }).click();
    ok(await page.frameLocator(`[data-editor-do-slide="${n}"] iframe`).first().locator("[data-campo]").first().waitFor({ timeout: 8000 }).then(() => true, () => false) && !/Não consegui abrir/.test(await page.locator("#carrossel-editor").innerText()), `depois de salvar, a tela ${n} abre`);
  }
  await page.getByRole("button", { name: "Editar o slide 1" }).click();
  await bc.getByRole("button", { name: "Tela para depois →" }).click(); await page.waitForTimeout(700);
  ok(t.modelos_carrossel[0].pecas.join() === "a2,a1,a3", "a ordem das telas muda");
  await camp.getByRole("button", { name: "Abrir o modelo Feed · Fim" }).click(); await barra.waitFor();
  await barra.getByRole("button", { name: "Excluir modelo" }).click(); await page.waitForTimeout(900);
  ok(D("a3")?.situacao === "devolvido" && t.modelos_carrossel[0].pecas.join() === "a2,a1", "excluir guarda o modelo e tira do carrossel");
  await camp.locator("[data-excluidos] summary").click();
  await camp.getByRole("button", { name: "Trazer de volta" }).click(); await page.waitForTimeout(600);
  ok(D("a3").situacao === "revisar", "dá para trazer de volta");
  await camp.getByRole("button", { name: "Aprovar a campanha inteira" }).click();
  await camp.getByText(/no ar para as lojas/).first().waitFor({ timeout: 10000 });
  ok(t.modelos_design.every((d) => d.situacao === "aprovado" && d.liberado) && t.modelos_carrossel[0].situacao === "aprovado", "aprovar a campanha libera tudo de uma vez");
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], fullPage: true });
  await page.close();
}
// Dentro do portal da loja: como equipe, a barra aparece; em "ver como a loja", nunca.
for (const [como, n] of [["", 1], ["1", 0]]) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1400 } });
  await simular(page, { tabelas: t, rpc, usuario: { id: "u-eq", email: "e@e.com" }, local: { lm_portal: P, ...(como ? { lm_como_loja: "1" } : {}) } });
  await abrirPasta(page);
  await page.getByRole("button", { name: "Abrir o modelo Story · Solta" }).click();
  await page.locator("#biblioteca-editor textarea").first().waitFor();
  ok(await page.locator("[data-barra-equipe=arte]").count() === n, como ? "em ver como a loja, sem barra" : "no portal da loja, a equipe tem a barra");
  await page.close();
}
{
  // Outra paleta: a cor salva acompanha a loja; a loja abre como a equipe deixou, sem a barra.
  t.loja_marca_kit[0].identidade.cores = { fundo: "#FFFFFF", apoio: "#DDEEFF", destaque: "#112233", texto: "#000000" };
  const page = await browser.newPage({ viewport: { width: 390, height: 1600 } });
  await simular(page, { tabelas: t, rpc });
  await abrirPasta(page);
  const camp = page.locator("[data-campanhas=janeiro]");
  await camp.getByRole("button", { name: "Abrir o modelo Story · Solta" }).click();
  await page.waitForTimeout(1500);
  const c = card(page, "#biblioteca-editor");
  ok(await c.locator("h1").innerText() === "Texto da Camilla" && await c.locator('[data-el="el-marca"]').count() === 1, "a loja abre a arte como a Camilla salvou");
  ok(await c.locator(".card").evaluate((e) => getComputedStyle(e).backgroundColor) === "rgb(17, 34, 51)", "a cor do fundo é a da paleta desta loja");
  ok(await page.locator("[data-barra-equipe]").count() === 0, "a loja não vê a barra da equipe");
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no celular, sem sobra lateral");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("montador-equipe-ajusta: tudo certo");
