// Teste de tela: PORTA ÚNICA de relatório, por área dona do dado (mapa final, G1). "Estoque e relatórios" (etapa 8)
// não recebe arquivo: só mostra o que entrou e o que o Hub fez. Venda sobe em Caixa › Semana e mês; estoque em
// Estoque e Compras › Relatórios de estoque; crediário e clientes em Clientes › Crediário e relatórios. Nenhum em duas.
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
l.tabelas.loja_equipe = [{ id: "e1", portal_id: l.portal, nome: "Bia Teste", funcao: "Vendedora", ativo: true, apelidos: [] }];
await simular(page, { tabelas: { ...l.tabelas, loja_relatorios_lidos: [] } });
await page.goto(`${BASE}/personalizacao/etapa/?n=8`);
await page.getByText("Os relatórios que o Hub já recebeu").first().waitFor({ timeout: 15000 });
let t = await page.locator("main").innerText();
ok(await page.locator('main input[type="file"]').count() === 0, "Estoque e relatórios não tem lugar de subir arquivo");
ok(/Subir ou trocar/.test(t) && !/Envios/.test(t), "e leva para a área dona do dado, sem falar em Envios");

await page.goto(`${BASE}/gestao/semana/`);
await page.getByText("Relatórios da base da loja").first().waitFor({ timeout: 15000 });
await page.waitForTimeout(800);
// Só as subidas (relatórios do sistema e da base): a lista do que falta pode citar os outros, com o link da área deles.
t = (await page.locator("#relatorios").innerText()) + (await page.locator("#base").locator("xpath=..").innerText());
ok(/últimos 12 meses/.test(t) && /Histórico de faturamento/.test(t), "Caixa › Semana e mês: os relatórios de venda da base");
ok(!/Estoque atualizado/.test(t) && !/Crediário atualizado/.test(t) && !/Cadastro de clientes atualizado/.test(t), "Caixa › Semana e mês: nenhuma subida de estoque, crediário ou clientes");

await page.goto(`${BASE}/estoque-compras/relatorios/`);
await page.getByText("Estoque atualizado").first().waitFor({ timeout: 15000 });
t = await page.locator("main").innerText();
ok(!/Crediário atualizado/.test(t) && !/Histórico de faturamento/.test(t), "Relatórios de estoque: só o estoque");

await page.goto(`${BASE}/clientes/crediario/`);
await page.getByText("Crediário atualizado").first().waitFor({ timeout: 15000 });
await page.getByText("Cadastro de clientes atualizado").first().waitFor({ timeout: 15000 });
t = await page.locator("main").innerText();
ok(!/Estoque atualizado/.test(t) && !/Histórico de faturamento/.test(t), "Clientes › Crediário e relatórios: só crediário e clientes");
await browser.close();
console.log("porta-unica: tudo certo");
