// Teste de tela: PORTA ÚNICA de relatório. "Estoque e relatórios" (etapa 8) não recebe arquivo: só mostra o que entrou
// e o que o Hub fez; os Envios têm o lugar de cada relatório (da semana, do mês e da base).
// Rode com o site servido: node testes/porta-unica.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1600 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const l = lojaBase({ tipo: "Consultoria" });
await simular(page, { tabelas: { ...l.tabelas, loja_relatorios_lidos: [] } });
await page.goto(`${BASE}/personalizacao/etapa/?n=8`);
await page.getByText("Os relatórios que o Hub já recebeu").first().waitFor({ timeout: 15000 });
let t = await page.locator("main").innerText();
ok(await page.locator('main input[type="file"]').count() === 0, "Estoque e relatórios não tem lugar de subir arquivo");
ok(/Subir ou trocar nos Envios/.test(t), "e leva para os Envios");
await page.goto(`${BASE}/envios/`);
await page.getByText("Relatórios da base da loja").first().waitFor({ timeout: 15000 });
await page.getByText("Crediário atualizado").first().waitFor({ timeout: 15000 });
t = await page.locator("main").innerText();
ok(/Estoque atualizado/.test(t) && /Crediário atualizado/.test(t), "nos Envios: estoque e crediário (os da semana)");
ok(/Cadastro de clientes atualizado/.test(t) && /últimos 12 meses/.test(t) && /Histórico de faturamento/.test(t), "nos Envios: os relatórios da base");
ok(!/Estoque atual por produto ou por fornecedor/.test(t), "o estoque não aparece duas vezes nos Envios");
await browser.close();
console.log("porta-unica: tudo certo");
