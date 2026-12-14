// Teste de tela: na "Sua rotina de hoje", o item marcado sai da lista (fica em "Feito hoje", fechado) e "Seus atalhos" vêm logo abaixo do dia.
// Rode com o site servido: node testes/rotina-hoje.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1400 }, deviceScaleFactor: 2 });
const erros = [];
page.on("pageerror", (e) => { erros.push(e.message); console.log("erro na página:", e.message); });
const l = lojaBase({ tipo: "Consultoria" });
const banco = await simular(page, { tabelas: { ...l.tabelas,
  loja_equipe: [{ id: "e1", portal_id: l.portal, nome: "Bia Teste", funcao: "Vendedora", ativo: true, loja: "" }],
  loja_rotina: [], loja_caixa: [], loja_planner: [], loja_plano_mes: [], loja_clientes: [],
} });
await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, l.portal);
await page.goto(`${BASE}/inicio/`);
const card = page.locator(".card", { has: page.getByRole("heading", { name: /Sua rotina de hoje/ }) });
await card.waitFor({ timeout: 15000 });
await page.waitForTimeout(800);
await card.scrollIntoViewIfNeeded();
if (process.env.PRINT_ANTES) await page.screenshot({ path: process.env.PRINT_ANTES });
const marcaveis = card.locator("input[type=checkbox]:not([disabled])");
const antes = await marcaveis.count();
ok(antes >= 1, `a rotina tem ${antes} item(ns) para marcar`);
const texto = await marcaveis.first().getAttribute("aria-label");
await card.getByLabel(texto).click();
await page.waitForTimeout(400);
ok(!(await card.locator("details[open]").count()), "a lista de feitos fica fechada");
ok(await card.locator(":scope > .marcar", { hasText: texto }).count() === 0, "o item marcado sai da lista");
ok(await card.getByText("Feito hoje (1)").count() === 1, "aparece o 'Feito hoje' discreto");
ok(JSON.stringify(banco.tabelas.loja_rotina).includes("feitos"), "guarda o feito no banco");
// Ordem: rotina de hoje, depois Seus atalhos, antes do "Seu time no mês".
const t = (await page.locator("main").innerText()).toLowerCase();
const iR = t.indexOf("sua rotina de hoje"), iA = t.indexOf("seus atalhos"), iT = t.indexOf("seu time no mês");
ok(iR >= 0 && iA > iR && (iT < 0 || iA < iT), "Seus atalhos vêm logo abaixo do dia");
ok((t.match(/seus atalhos/g) ?? []).length === 1, "os atalhos aparecem uma vez só");
if (process.env.PRINT) await page.screenshot({ path: process.env.PRINT });
// Desmarcar pelo "Feito hoje" devolve o item à lista.
await card.getByText(/Feito hoje/).click();
await card.locator("details").getByLabel(texto).click();
await page.waitForTimeout(400);
ok(await card.locator(":scope > .marcar", { hasText: texto }).count() === 1, "desmarcar devolve o item à lista");
ok(erros.length === 0, "sem erros na página");
await browser.close();
console.log("rotina-hoje: tudo certo");
