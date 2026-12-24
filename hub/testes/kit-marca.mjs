// Teste de tela: KIT DE MARCA = UMA COISA SÓ (aprovado pela Camilla em 22/12/2026).
// a) Kit vazio, pelo editor do Montador: subir a logo principal e 2 símbolos com nome; os 3 aparecem e, no Montador,
//    dá para escolher qual vai em cada peça.
// b) Trocar uma cor na paleta do kit muda a prévia das peças e a cor que o Hub inteiro lê (identidade.cores).
// c) Kit completo: tudo continua lá, nas mesmas quantidades.
// d) Nenhum campo de cor editável fora da paleta do kit (no editor e no editor de peças).
// Rode com o site servido: node testes/kit-marca.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
// O armazenamento devolve uma imagem para qualquer arquivo baixado (as logos do kit).
const comArmazenamento = (page) => page.route(/\/storage\/v1\/object\//, (r) => (r.request().method() === "GET" || /authenticated|sign/.test(r.request().url())
  ? r.fulfill({ status: 200, contentType: "image/png", body: PNG }) : r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ Key: "x" }) })));

const design = { id: "d1", segmento: "Multimarca feminina", colecao: "Teste", nome: "Peça com logo", grupo: "Teste", ordem: 1, largura: 1080, altura: 1350,
  campos: [{ chave: "t1", rotulo: "Título", tipo: "texto", valor: "Título" }], liberado: true, categoria: null, objetivo: "vender", capa: null, origem: "canva", situacao: "aprovado", motivo: null, original: null,
  html: `<div style="width:1080px;height:1350px;background:#fca;position:relative"><h1 data-campo="t1">Título</h1><img data-logo src="data:image/png;base64,${PNG.toString("base64")}" style="width:200px;height:80px;position:absolute;bottom:40px;left:40px"></div>` };

// a) Kit vazio, pelo editor do Montador.
{
  const l = lojaBase();
  const t = { ...l.tabelas, loja_marca_kit: [], loja_marca_arquivos: [], loja_montadores: [], modelos_design: [design], modelos_mes: [], modelos_datas: [] };
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc: { meu_contrato: () => [], contrato_foco: () => [] } });
  await comArmazenamento(page);
  await page.goto(`${BASE}/conteudo/montador/`);
  // Sem marca ainda: o editor único abre no primeiro passo; com marca, pelo "Editar minha marca".
  await page.locator(".editor-da-marca").first().waitFor({ timeout: 20000 });
  const entrada = page.locator(".editor-da-marca").first();
  await entrada.getByLabel("Subir logos e símbolos da marca").setInputFiles([
    { name: "logo-principal.png", mimeType: "image/png", buffer: PNG },
    { name: "simbolo-1.png", mimeType: "image/png", buffer: PNG },
    { name: "simbolo-2.png", mimeType: "image/png", buffer: PNG },
  ]);
  await page.waitForTimeout(2500);
  const logos = banco.tabelas.loja_marca_arquivos.filter((a) => a.tipo === "logo");
  ok(logos.length === 3, "as 3 logos entram no kit (subir nunca troca, só acrescenta)");
  const ident = banco.tabelas.loja_marca_kit[0]?.identidade ?? {};
  ok(!!ident.logo_img && ident.logo_arquivo === logos[0]?.id, "a primeira vira a logo principal");
  // Nomes dos símbolos.
  logos[1].nome = "Símbolo dourado"; logos[2].nome = "Símbolo claro";
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-secao=unica]").click({ timeout: 20000 });
  await page.getByRole("button", { name: "Abrir o modelo Peça com logo" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Abrir o modelo Peça com logo" }).click();
  await page.getByRole("group", { name: "Qual logo vai nesta peça" }).waitFor({ timeout: 20000 });
  const opcoes = await page.getByRole("group", { name: "Qual logo vai nesta peça" }).locator("button").allInnerTexts();
  ok(opcoes.length === 3 && opcoes.some((x) => /Símbolo dourado/.test(x)) && opcoes.some((x) => /Símbolo claro/.test(x)), `no Montador dá para escolher qual logo vai na peça (veio: ${opcoes.join(" · ")})`);
  await page.getByRole("button", { name: /Símbolo dourado/ }).click();
  ok((await page.getByRole("button", { name: /Símbolo dourado/ }).getAttribute("aria-pressed")) === "true", "a logo escolhida fica marcada na peça");
  // d) No editor de peças da loja, nenhuma cor livre: só as cores da paleta.
  ok(await page.locator('input[type="color"]').count() === 0, "o editor de peças não tem cor livre (só a paleta)");
  await page.close();
}

// b) e c) Kit completo.
const kitCompleto = (P) => ({
  loja_marca_kit: [{ portal_id: P, identidade: { logo_img: `data:image/png;base64,${PNG.toString("base64")}`, perfil: { nome: "Loja Teste", arroba: "@teste" }, cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } },
    cores: [{ nome: "", hex: "#F5F0EB", papel: "fundo" }, { nome: "", hex: "#D7BFA7", papel: "apoio" }, { nome: "", hex: "#B08968", papel: "destaque" }, { nome: "", hex: "#7A553A", papel: null }, { nome: "", hex: "#3B2A22", papel: "texto" }],
    fontes: [{ nome: "Fonte A", uso: "títulos" }, { nome: "Fonte B", uso: "textos" }], observacoes: null }],
  loja_marca_arquivos: [
    { id: "a1", portal_id: P, tipo: "logo", nome: "Símbolo 1", arquivo: `${P}/marca/logo/1__s1.png`, tamanho: 100, ordem: 0, created_at: "2026-12-20T00:00:00Z" },
    { id: "a2", portal_id: P, tipo: "logo", nome: "Símbolo 2", arquivo: `${P}/marca/logo/2__s2.png`, tamanho: 100, ordem: 1, created_at: "2026-12-20T00:00:00Z" },
    { id: "a3", portal_id: P, tipo: "logo", nome: "Símbolo 3", arquivo: `${P}/marca/logo/3__s3.png`, tamanho: 100, ordem: 2, created_at: "2026-12-20T00:00:00Z" },
    { id: "a4", portal_id: P, tipo: "manual", nome: "Manual da Marca", arquivo: `${P}/marca/manual/4__manual.pdf`, tamanho: 100, ordem: 0, created_at: "2026-12-20T00:00:00Z" },
    { id: "a5", portal_id: P, tipo: "outro", nome: "Estampa", arquivo: `${P}/marca/outro/5__estampa.eps`, tamanho: 100, ordem: 0, created_at: "2026-12-20T00:00:00Z" },
  ],
});
{
  const l = lojaBase();
  const t = { ...l.tabelas, ...kitCompleto(l.portal) };
  const page = await browser.newPage({ viewport: { width: 1300, height: 3200 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc: { meu_contrato: () => [], contrato_foco: () => [] } });
  await comArmazenamento(page);
  await page.goto(`${BASE}/marca/`);
  await page.locator(".editor-da-marca").waitFor({ timeout: 20000 });
  await page.waitForTimeout(1200);
  // c) Tudo continua lá, nas mesmas quantidades.
  const n = async (caixa) => page.locator(`[data-caixa="${caixa}"] .grade > .card`).count();
  ok(await n("logo") === 3 && await n("manual") === 1 && await n("outro") === 1, "o kit completo continua: 3 logos, 1 manual, 1 em outros");
  ok(await page.locator(".cor-da-paleta").count() === 5, "a paleta continua com as 5 cores");
  ok(await page.getByLabel("Nome da fonte").count() === 2, "as 2 fontes continuam");
  ok(await page.getByAltText("Logo principal").count() === 1, "a logo principal continua");
  // d) No editor, a única cor editável é a da paleta.
  const coresFora = await page.locator('.editor-da-marca input[type="color"]').evaluateAll((xs) => xs.filter((x) => !x.closest(".cor-da-paleta")).length);
  ok(coresFora === 0, "nenhum campo de cor fora da paleta do kit");
  ok(!/As cores da marca/.test(await page.locator("main").innerText()), "não existe mais o conjunto das 4 cores do formulário");
  // b) Trocar uma cor da paleta muda a prévia e o que o Hub inteiro lê.
  const previa = () => page.locator(".previa-da-marca canvas").first().evaluate((c) => c.toDataURL());
  await page.waitForTimeout(800);
  const antes = await previa();
  await page.locator(".cor-da-paleta").first().getByLabel("Código da cor").fill("#FFFFFF");
  await page.locator(".cor-da-paleta").first().getByLabel("Código da cor").blur();
  await page.waitForTimeout(800);
  ok(antes !== await previa(), "trocar a cor do fundo na paleta muda a prévia das peças");
  await page.getByRole("button", { name: "Salvar a marca" }).click();
  await page.waitForTimeout(1000);
  const k = banco.tabelas.loja_marca_kit[0];
  ok(k.identidade.cores.fundo === "#FFFFFF" && k.cores.find((c) => c.papel === "fundo")?.hex === "#FFFFFF", "a cor salva na paleta é a que o Hub inteiro lê (entrada, Montador, peças)");
  ok(banco.tabelas.loja_marca_arquivos.length === 5 && k.fontes.length === 2 && k.cores.length === 5, "salvar não perde nada do kit");
  // A entrada em 4 passos (Comece aqui) abre o mesmo editor, com a mesma paleta.
  await page.goto(`${BASE}/comece/`);
  await page.waitForTimeout(3000);
  const naEntrada = await page.locator(".editor-da-marca").count();
  if (naEntrada) ok(await page.locator(".editor-da-marca .cor-da-paleta").count() === 5, "a entrada em 4 passos mostra a mesma paleta do kit");
  else console.log("· (a entrada já concluída não mostra o passo da marca nesta loja de teste)");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("kit-marca: tudo certo");
