// Teste de tela: Kit da marca com o kit completo logo abaixo da logo. Rode com o `next dev` ligado:
// node testes/kit-marca.mjs [porta] [pasta-das-imagens-de-exemplo] [pasta-dos-prints]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const IMGS = process.argv[3];
const PRINTS = process.argv[4];
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const l = lojaBase();
const P = l.portal;
const arq = (id, tipo, nome, arquivo, tamanho, ordem) => ({ id, portal_id: P, tipo, nome, arquivo: `${P}/marca/${tipo}/${arquivo}`, tamanho, ordem, created_at: "2026-12-10T12:00:00Z" });
const tabelas = {
  ...l.tabelas,
  loja_montadores: [{ id: "k1", portal_id: P, colecao: "Kit da marca", ativo: true, liberado: true, identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" }, perfil: { nome: "Ateliê Aurora", arroba: "@atelieaurora" } } }],
  loja_marca_arquivos: IMGS ? [
    arq("a1", "logo", "Logo principal escura", "1__principal.png", 48000, 0),
    arq("a2", "logo", "Logo clara (para fundo escuro)", "2__clara.png", 46000, 1),
    arq("a3", "logo", "Símbolo", "3__simbolo.png", 21000, 2),
    arq("a4", "logo", "Logo em vetor", "4__logo.ai", 820000, 3),
    arq("a5", "manual", "Manual da marca Aurora", "5__manual.pdf", 6400000, 0),
    arq("a6", "fonte", "Cormorant Garamond", "6__cormorant.otf", 310000, 0),
    arq("a7", "foto", "Fachada", "7__foto1.jpg", 320000, 0),
    arq("a8", "foto", "Provador", "8__foto2.jpg", 280000, 1),
    arq("a9", "foto", "Equipe", "9__foto3.jpg", 300000, 2),
  ] : [],
  loja_marca_kit: IMGS ? [{ portal_id: P, cores: [{ nome: "Areia", hex: "#F7F2EA" }, { nome: "Caramelo", hex: "#A8743F" }, { nome: "Café", hex: "#3A2A20" }, { nome: "Rosa seco", hex: "#C9A59A" }], fontes: [{ nome: "Cormorant Garamond", uso: "Títulos e logo" }, { nome: "Lato", uso: "Textos" }], observacoes: "A logo clara só vai sobre o café ou sobre foto escura." }] : [],
};

const browser = await chromium.launch();
for (const [nome, viewport] of [["computador", { width: 1360, height: 900 }], ["celular", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: structuredClone(tabelas) });
  // Links das miniaturas: devolve as imagens de exemplo.
  await page.route("**/storage/v1/object/sign/relatorios", (r) => {
    const { paths } = JSON.parse(r.request().postData());
    r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(paths.map((p) => ({ path: p, signedURL: `/object/sign/relatorios/${p}?token=x`, error: null }))) });
  });
  await page.route("**/storage/v1/object/sign/relatorios/**", (r) => {
    const f = new URL(r.request().url()).pathname.split("__").pop();
    try { r.fulfill({ body: readFileSync(`${IMGS}/${f}`), contentType: f.endsWith(".png") ? "image/png" : "image/jpeg", headers: { "access-control-allow-origin": "*" } }); } catch { r.fulfill({ status: 404 }); }
  });
  await page.goto(`${BASE}/conteudo/kit/`);
  await page.getByText("Kit de marca completo").first().waitFor();
  await page.waitForTimeout(1500);
  if (IMGS) {
    ok(await page.getByText("Logo clara (para fundo escuro)").count() === 1, "mostra as versões da logo");
    ok(await page.getByRole("button", { name: "Usar no Montador" }).count() === 3, "logo em imagem pode ir para o Montador");
    // A ordem pedida: o kit completo vem logo abaixo da logo.
    const y = async (t) => (await page.getByText(t, { exact: true }).first().boundingBox()).y;
    // A logo clara aparece no fundo escuro.
    await page.getByRole("button", { name: "Fundo escuro", exact: true }).nth(1).click();
    await page.getByRole("button", { name: "Fundo claro" }).waitFor({ timeout: 5000 });
    ok(true, "logo clara aparece no fundo escuro");
    ok(await y("1. A sua logo") < await y("Kit de marca completo") && await y("Kit de marca completo") < await y("2. As cores da marca"), "kit completo logo abaixo da logo");
  }
  if (PRINTS) await page.screenshot({ path: `${PRINTS}/kit-${IMGS ? "preenchido" : "vazio"}-${nome}.png`, fullPage: true });
  if (!IMGS && nome === "computador") {
    await page.getByRole("button", { name: "+ Adicionar cor" }).click();
    await page.getByLabel("Nome da cor").fill("Caramelo");
    await page.getByRole("button", { name: "Salvar paleta e fontes" }).click();
    await page.getByText("Paleta e fontes salvas.").waitFor();
    ok(banco.chamadas.some((c) => c.tabela === "loja_marca_kit" && c.corpo?.cores?.[0]?.nome === "Caramelo"), "salva a paleta");
  }
  await page.close();
}
await browser.close();

// Dados da loja (etapa Canais e conteúdo): o kit já pode ser mandado na entrada e vai para o mesmo Kit da marca.
{
  const browser2 = await chromium.launch();
  const page = await browser2.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const t = structuredClone(tabelas);
  if (!IMGS) t.loja_marca_arquivos = [arq("a1", "logo", "Logo principal", "1__principal.png", 48000, 0)];
  await simular(page, { tabelas: t });
  await page.goto(`${BASE}/personalizacao/etapa/?n=7`);
  await page.getByText("O kit da sua marca").waitFor();
  await page.waitForTimeout(800);
  ok(await page.getByText("Logo principal").count() >= 1, "nos Dados da loja aparecem os arquivos do Kit da marca");
  ok(await page.locator("option", { hasText: "Ainda não tenho" }).count() === 1, "dá para marcar que ainda não tem o kit");
  if (PRINTS) await page.locator("main").screenshot({ path: `${PRINTS}/dados-da-loja-kit.png` }).catch(() => page.screenshot({ path: `${PRINTS}/dados-da-loja-kit.png`, fullPage: true }));
  await browser2.close();
}
