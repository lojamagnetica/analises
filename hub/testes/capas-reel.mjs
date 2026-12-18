// Teste de tela: Capas de reel na Minha área da Camilla. Rode com o `next dev` ligado: node testes/capas-reel.mjs [porta]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, m) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };
const docs = JSON.parse(readFileSync(new URL("./capas-reel.dados.json", import.meta.url)));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const banco = await simular(page, { usuario: { id: "u-c", email: "c@t.com" }, tabelas: {
  perfis: [{ id: "u-c", nome: "Camilla", email: "c@t.com", papel: "equipe", aprova: true, estudio: true, portal_id: null }],
  estudio_docs: docs, conteudo_fotos: [],
} });
await page.goto(`${BASE}/empresa/estudio/capas/`);
await page.getByRole("button", { name: "+ Nova capa" }).waitFor();
await page.waitForTimeout(2500);
ok(await page.locator("canvas").count() === 13, "mostra as 13 capas");
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/capas-lista.png", fullPage: true });
await page.locator("canvas").first().click();
await page.getByRole("dialog").waitFor();
ok(await page.getByRole("dialog").locator("img").count() === 1, "amplia a capa sem baixar");
await page.getByRole("button", { name: "Aproximar" }).click();
await page.getByRole("button", { name: "Afastar" }).waitFor();
await page.keyboard.press("Escape");
ok(await page.getByRole("dialog").count() === 0, "fecha a imagem grande");
await page.getByRole("button", { name: "Editar" }).nth(1).click();
await page.getByRole("heading", { name: "Editar capa" }).waitFor();
await page.getByLabel("Segunda linha (em negrito)").fill("Faça isso agora.");
await page.locator("label.marcar", { hasText: "Preto e branco" }).click();
await page.getByRole("button", { name: "Salvar capa" }).click();
await page.getByText("Capa salva.").waitFor();
const salvo = JSON.parse(banco.tabelas.estudio_docs.find((d) => d.id === "c1").conteudo);
ok(salvo.l2 === "Faça isso agora." && salvo.pb === true, "edita texto e preto e branco e salva");
await page.getByRole("button", { name: "Veludo bordô" }).click();
await page.waitForTimeout(800);
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/capas-editor.png" });
const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar a imagem" }).click()]);
ok(/\.png$/.test(dl.suggestedFilename()), "baixa a imagem");
await page.getByRole("button", { name: "Fechar", exact: true }).click();
const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar", exact: true }).first().click()]);
ok(/\.png$/.test(dl2.suggestedFilename()), "baixa a capa direto da lista");
await page.getByRole("button", { name: "Excluir" }).first().click();
await page.waitForTimeout(800);
ok(!banco.tabelas.estudio_docs.find((d) => d.id === "c0"), "exclui com confirmação");
await browser.close();
console.log("capas-reel: tudo certo");
