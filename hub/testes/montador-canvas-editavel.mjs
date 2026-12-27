// Teste de tela: editor livre (como no Canva) nos cards desenhados do Montador › Montar e das Datas comemorativas,
// no celular. A loja escolhe um elemento, arrasta com o dedo, aumenta pela alça, manda para trás e para a frente,
// tira do card e traz de volta. Confere: a mudança fica só no slide (o outro slide e o modelo não mudam)
// e a imagem baixada sai igual à tela. Rode com o `next dev` ligado: node testes/montador-canvas-editavel.mjs [porta]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { conteudoLiberado, lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const SHOTS = process.env.SHOTS ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const l = lojaBase();
const identidade = { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" }, frase: "Para cada encontro", rodape: "RODAPÉ", chamada: "Responde quero", precos_exemplo: "Vestido R$ 100" };
const slides = [
  { tipo: "capa", kic: "LINHA DE CIMA", tit: "Título da capa", pre: "RODAPÉ" },
  { tipo: "frase", kic: "VIRADA", tit: "Um slide só de texto", pre: "Explicação" },
];
const datas = [{ id: "d1", data_comemorativa: "Dia das Mães", segmento: "Todos", ordem: 1, nome: "Capa lisa", descricao: null, referencia_url: null, referencia_perfil: null, curtidas: null, comentarios: null, liberado: true,
  slides: [{ tipo: "pk_capa", kic: "", tit: "Feliz | Dia das Mães", pre: "" }] }];
const tabelas = { ...l.tabelas, ...conteudoLiberado(l.portal),
  loja_montadores: [{ id: "m1", portal_id: l.portal, colecao: "TESTE", ativo: true, liberado: true, identidade, created_at: "2026-11-21T00:00:00Z" }],
  modelos_mes: [{ id: "mm1", mes: "2026-11", segmento: "Multimarca feminina", ordem: 1, nome: "Modelo de teste", descricao: "d", referencia_url: null, referencia_perfil: null, referencia_data: null, curtidas: null, comentarios: null, slides, liberado: true }],
  modelos_datas: datas, modelos_design: [] };

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"], acceptDownloads: true });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
await simular(page, { tabelas });
const cdp = await ctx.newCDPSession(page);
const arrastarDedo = async (de, para) => {
  const t = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
  await t("touchStart", de);
  for (let i = 1; i <= 8; i++) await t("touchMove", { x: de.x + ((para.x - de.x) * i) / 8, y: de.y + ((para.y - de.y) * i) / 8 });
  await t("touchEnd");
  await page.waitForTimeout(300);
};
const centro = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

async function editar(cv, nomeChip, onde) {
  const imagem = () => cv.evaluate((c) => c.toDataURL());
  const capa = page.locator(".camadas-capa");
  ok(await capa.evaluate((e) => getComputedStyle(e).touchAction) === "none", `${onde}: arrastar no card não rola a página`);
  const original = await imagem();
  await page.getByText(/^Camadas do card/).click();
  const chips = page.locator(".editor-elemento .chips button");
  ok(await chips.count() >= 2, `${onde}: a lista de camadas mostra cada elemento (${await chips.count()})`);
  await chips.filter({ hasText: nomeChip }).first().click();
  await page.waitForTimeout(250);
  const caixa = capa.locator("> div").first();
  await capa.evaluate((e) => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(200);
  const b0 = await caixa.boundingBox();
  ok(!!b0, `${onde}: escolher na lista marca o elemento no card`);
  await arrastarDedo(centro(b0), { x: centro(b0).x + 40, y: centro(b0).y + 70 });
  const b1 = await caixa.boundingBox();
  ok(Math.abs(b1.x - b0.x - 40) < 6 && Math.abs(b1.y - b0.y - 70) < 6, `${onde}: arrastar com o dedo leva o elemento junto`);
  ok(await imagem() !== original, `${onde}: a imagem muda com o elemento no lugar novo`);
  const alca = capa.locator("[data-alca]");
  await arrastarDedo(centro(await alca.boundingBox()), { x: centro(await alca.boundingBox()).x + 30, y: centro(await alca.boundingBox()).y + 30 });
  const b2 = await caixa.boundingBox();
  ok(b2.width > b1.width * 1.05, `${onde}: a alça do canto aumenta o elemento`);
  await page.getByRole("button", { name: "Diminuir o elemento" }).click(); await page.waitForTimeout(200);
  ok((await caixa.boundingBox()).width < b2.width, `${onde}: o botão − diminui`);
  await page.getByRole("button", { name: "Mandar para trás" }).click(); await page.waitForTimeout(200);
  await page.getByRole("button", { name: "Trazer para a frente" }).click(); await page.waitForTimeout(200);
  ok((await chips.first().textContent()).includes(nomeChip), `${onde}: trazer para a frente põe o elemento no topo da lista`);
  const mexida = await imagem();
  await page.getByRole("button", { name: "Excluir do card" }).click(); await page.waitForTimeout(250);
  ok(await page.getByText("Fora do card:").count() === 1 && await imagem() !== mexida, `${onde}: excluir tira o elemento do card e deixa voltar`);
  await page.locator(".editor-elemento").getByRole("button", { name: "voltar" }).click(); await page.waitForTimeout(250);
  ok(await imagem() === mexida, `${onde}: voltar traz o elemento do jeito que estava`);
  // Baixar: o arquivo é a imagem da tela.
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Baixar (imagem|a arte)$/ }).click()]);
  const png = readFileSync(await dl.path()).toString("base64");
  const dif = await cv.evaluate(async (c, b64) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
    const o = document.createElement("canvas"); o.width = c.width; o.height = c.height; const x = o.getContext("2d"); x.drawImage(img, 0, 0);
    const a = x.getImageData(0, 0, o.width, o.height).data, t = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - t[i]) + Math.abs(a[i + 1] - t[i + 1]) + Math.abs(a[i + 2] - t[i + 2]) > 6) n++; return n;
  }, png);
  ok(dif === 0, `${onde}: a imagem baixada é igual à tela (${dif} pixels diferentes)`);
  return { original, mexida };
}

// 1) Montador › Montar, modelo do mês.
await page.goto(`${BASE}/conteudo/montador/`);
await page.locator("[data-secao=mes]").click({ timeout: 30000 });
await page.getByRole("button", { name: "Abrir o carrossel" }).first().click();
await page.waitForTimeout(800);
const cv = page.locator('canvas[aria-label="Imagem montada"]');
await page.getByRole("button", { name: "Abrir o slide 2 no editor" }).click(); await page.waitForTimeout(250);
const slide2 = await cv.evaluate((c) => c.toDataURL());
await page.getByRole("button", { name: "Abrir o slide 1 no editor" }).click(); await page.waitForTimeout(250);
await cv.scrollIntoViewIfNeeded();
const { mexida } = await editar(cv, "Título da capa", "Montador");
await page.screenshot({ path: `${SHOTS}/montador-canvas-editavel.png`, fullPage: false });
await page.getByRole("button", { name: "Abrir o slide 2 no editor" }).click(); await page.waitForTimeout(250);
ok(await cv.evaluate((c) => c.toDataURL()) === slide2, "Montador: o outro slide não muda");
await page.getByRole("button", { name: "Abrir o slide 1 no editor" }).click(); await page.waitForTimeout(250);
ok(await cv.evaluate((c) => c.toDataURL()) === mexida, "Montador: voltar ao slide mantém o que a loja mexeu");
// Tocar no fundo sem arrastar ainda abre as cores da marca.
await cv.evaluate((c) => c.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
const bc = await cv.boundingBox();
await page.touchscreen.tap(bc.x + 5, bc.y + 5); await page.waitForTimeout(250);
ok(await page.getByText("Cor do fundo").count() === 1, "Montador: tocar no fundo ainda troca a cor");

// 2) Avisos e datas › Datas comemorativas.
await page.goto(`${BASE}/conteudo/avisos/`);
await page.getByRole("tab", { name: /Datas comemorativas/ }).click();
await page.getByRole("button", { name: /Capa lisa/ }).click();
await page.waitForTimeout(800);
const cvd = page.locator(".aviso-previa canvas");
await cvd.scrollIntoViewIfNeeded();
await editar(cvd, "Feliz", "Datas");
await page.screenshot({ path: `${SHOTS}/datas-canvas-editavel.png`, fullPage: false });
await browser.close();
console.log("montador-canvas-editavel: tudo certo");
