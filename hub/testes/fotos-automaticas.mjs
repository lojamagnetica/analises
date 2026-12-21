// Teste de tela: fotos automáticas do mês em Equipe › Modelos para revisar (uso, gasto estimado e limites por loja).
// Rode com o `next dev` ligado: node testes/fotos-automaticas.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, m) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const agora = new Date().toISOString();
const banco = await simular(page, { usuario: { id: "u1", email: "u@t.com" }, tabelas: {
  perfis: [{ id: "u1", nome: "Camilla", email: "u@t.com", papel: "equipe", aprova: true, monta: true, portal_id: null }],
  portais: [{ id: "p1", loja: "Loja Um", ativo: true }, { id: "p2", loja: "Loja Dois", ativo: true }],
  modelos_design: [], hub_config: [{ chave: "fotos_tratadas", valor: { por_loja: 30, lojas: {}, teto: 810 } }],
  loja_fotos_peca_uso: [1, 2, 3].map((n) => ({ id: `f${n}`, portal_id: "p1", created_at: agora })),
} });
await page.goto(`${BASE}/equipe/modelos/`);
const painel = page.locator('details[aria-label="Fotos automáticas do mês"]');
await painel.waitFor();
ok(await painel.locator("summary", { hasText: "3 de 810 · cerca de US$ 0,40" }).count() === 1, "mostra o uso do mês e o gasto estimado");
await painel.locator("summary").click();
ok(await painel.getByText("3 de 30").count() === 1 && await painel.getByText("Loja Dois").count() === 0, "só as lojas que usaram aparecem na lista");
await painel.getByRole("button", { name: "Mudar os limites" }).click();
await painel.getByLabel("Limite do Hub inteiro no mês").fill("quinhentas");
await painel.getByRole("button", { name: "Salvar" }).click();
ok(await painel.getByText("Use só números inteiros.").count() === 1 && banco.tabelas.hub_config[0].valor.teto === 810, "limite que não é número não salva");
await painel.getByLabel("Limite do Hub inteiro no mês").fill("500");
await painel.getByLabel("Fotos por mês de Loja Dois").fill("50");
await painel.getByRole("button", { name: "Salvar" }).click();
await painel.getByRole("button", { name: "Mudar os limites" }).waitFor();
const v = banco.tabelas.hub_config.find((c) => c.chave === "fotos_tratadas").valor;
ok(v.teto === 500 && v.por_loja === 30 && v.lojas.p2 === 50 && Object.keys(v.lojas).length === 1, "salva o limite geral e a exceção de uma loja");
await painel.getByText("0 de 50").waitFor();
ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "cabe no celular");
await browser.close();
console.log("fotos automáticas: tudo certo");
