// Teste de tela: Modelos de carrossel da equipe (lote do mês por nicho; só a Camilla libera). Rode com o `next dev` ligado: node testes/modelos-carrossel.mjs [porta]
import { createRequire } from "node:module";
import { simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const slide = (tit) => ({ tipo: "capa", kic: "CHEGOU", tit, pre: "", dica: "Capa" });
const modelos = () => [
  { id: "m1", mes: "2026-12", segmento: "Calçados", ordem: 1, nome: "A dupla da vez", descricao: "Look e sapato", slides: [slide("Saia e sapatilha")], liberado: false, referencia_url: null },
  { id: "m2", mes: "2026-12", segmento: "Calçados", ordem: 2, nome: "Sapato da semana", descricao: null, slides: [slide("Um sapato")], liberado: false, referencia_url: null },
];
const browser = await chromium.launch();
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await aceitarNaTela(page);
  const banco = await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
    perfis: [{ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true }], modelos_mes: modelos() } });
  await page.goto(`${BASE}/equipe/modelos/`);
  await page.getByRole("heading", { name: "Modelos de carrossel" }).waitFor();
  ok(await page.locator("aside a", { hasText: "Modelos de carrossel" }).count() === 1, "está no menu, em O que montamos para as lojas");
  await page.getByText("A dupla da vez").waitFor();
  await page.getByRole("button", { name: "Liberar todos" }).click();
  await page.getByText("Liberado para as lojas").waitFor();
  ok(banco.tabelas.modelos_mes.every((m) => m.liberado), "Camilla libera o lote do nicho");
  await page.getByRole("button", { name: "+ Novo modelo" }).click();
  await page.locator('input[name="segmento"]').fill("Calçados");
  await page.locator('input[name="mes"]').fill("2026-12");
  await page.locator('input[name="nome"]').fill("Modelo novo");
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.getByText("Modelo novo").waitFor();
  const novo = banco.tabelas.modelos_mes.find((m) => m.nome === "Modelo novo");
  ok(novo && novo.liberado === false && novo.slides.length === 1, "modelo novo nasce como rascunho, com os slides");
  await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/modelos-carrossel.png", fullPage: true });
  await page.locator(".card", { hasText: "Modelo novo" }).last().getByRole("button", { name: "Excluir" }).click();
  await page.getByText("Modelo excluído.").waitFor();
  ok(!banco.tabelas.modelos_mes.some((m) => m.nome === "Modelo novo"), "excluir com confirmação");
  await page.close();
}
{
  const page = await browser.newPage();
  await simular(page, { usuario: { id: "u-cl", email: "cl@teste.com" }, tabelas: {
    perfis: [{ id: "u-cl", nome: "Claudia", email: "cl@teste.com", papel: "equipe", portal_id: null, monta: true, aprova: false }], modelos_mes: modelos() } });
  await page.goto(`${BASE}/equipe/modelos/`);
  await page.getByText("A dupla da vez").waitFor();
  ok(await page.getByRole("button", { name: "Liberar todos" }).count() === 0, "Claudia monta, mas não libera");
  await page.close();
}
await browser.close();
console.log("modelos-carrossel: tudo certo");
