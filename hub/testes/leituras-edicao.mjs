// Teste de tela: Leituras da semana › Loja por loja. Ao abrir o rascunho de uma loja, a lista lateral recolhe e o editor
// ocupa a largura toda, com o nome da loja, "← Voltar para a lista" e as setas anterior/próxima loja.
// Rode com o site servido: node testes/leituras-edicao.mjs [porta] [pasta-do-print]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINT = process.argv[3] ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const seg = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const rasc = (id, p, txt) => ({ id, portal_id: p, semana: seg, texto: null, acoes: [], autor_nome: "Hub", publicada: false, rascunho: { texto: txt, acoes: ["Mandar o pós-venda"], para_camilla: null }, updated_at: seg });
const banco = await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
  perfis: [{ id: "u-ca", nome: "Camilla Ribeiro", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true }],
  portais: [
    { id: "p1", loja: "Loja Azul", tipo: "Mentoria", ativo: true, cs_acompanha: true, responsavel: "Ana" },
    { id: "p2", loja: "Loja Verde", tipo: "Mentoria", ativo: true, cs_acompanha: true, responsavel: "Bia" },
    { id: "p3", loja: "Loja Rosa", tipo: "Mentoria", ativo: true, cs_acompanha: true, responsavel: "Cris" },
  ],
  loja_leituras: [rasc("l1", "p1", "Texto da Azul."), rasc("l2", "p2", "Texto da Verde."), rasc("l3", "p3", "Texto da Rosa.")],
  loja_caixa: [], leitura_exemplos: [], loja_numeros_semana: [],
} });
await page.goto(`${BASE}/equipe/leituras/`);
await page.getByRole("button", { name: "Loja por loja" }).click();
const lista = page.locator("button", { hasText: "Loja Verde" }).first();
await lista.waitFor();
ok(await page.getByRole("button", { name: "← Voltar para a lista" }).count() === 0, "antes de abrir: lista e rascunho lado a lado");
await lista.click();
await page.getByRole("button", { name: "← Voltar para a lista" }).waitFor();
await page.getByText("Texto da Verde.").first().waitFor({ state: "attached" }).catch(() => undefined);
ok(await page.getByRole("heading", { name: "Loja Verde" }).count() === 1, "o nome da loja em destaque no topo do editor");
ok(await page.locator("button", { hasText: "Loja Azul" }).count() === 0, "a lista lateral recolheu");
const caixa = await page.locator("textarea").first().boundingBox();
const main = await page.locator("main").boundingBox();
ok(caixa.width > main.width * 0.8, "o editor ocupa a largura útil");
await page.screenshot({ path: `${PRINT}/leituras-edicao.png`, fullPage: true });
const nomeH2 = () => page.locator("main h2").first().innerText();
const pos = () => page.locator(".leitura-nav small").innerText();
const antes = [await nomeH2(), await pos()];
await page.getByRole("button", { name: "Próxima loja ›" }).click();
await page.waitForTimeout(800);
const depois = [await nomeH2(), await pos()];
ok(depois[0] !== antes[0] && depois[1] !== antes[1], `próxima loja sem voltar à lista (${antes.join(" ")} → ${depois.join(" ")})`);
await page.getByRole("button", { name: "‹ Anterior" }).click();
await page.waitForTimeout(800);
ok((await nomeH2()) === antes[0], "loja anterior volta para a mesma");
await page.getByRole("button", { name: "← Voltar para a lista" }).click();
await page.locator("button", { hasText: "Loja Azul" }).first().waitFor();
await page.waitForTimeout(800);
ok((await nomeH2()) === antes[0], "voltar: lista e rascunho da mesma loja lado a lado de novo");
// Escrever no texto também recolhe a lista.
await page.locator("textarea").first().click();
await page.getByRole("button", { name: "← Voltar para a lista" }).waitFor();
ok(true, "clicar no texto para editar recolhe a lista");
ok(!banco.tabelas.loja_leituras.some((l) => l.publicada), "nada foi publicado nem mudou");
await browser.close();
console.log("leituras-edicao: tudo certo");
