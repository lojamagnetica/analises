// Teste de tela: Calendário magnético e Planejador de campanha (Vendas). Rode com o site servido: node testes/planejador.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const l = lojaBase();
const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const banco = await simular(page, {
  tabelas: { ...l.tabelas, loja_calendario: [] },
  rpc: { campanhas_planejadas: () => [], campanha_planejar: () => "c-nova" },
});

// Calendário: escolher o tipo, a ideia e o filtro; salva sozinho e leva ao planejador com o nome.
await page.goto(`${BASE}/campanha/calendario/`);
await page.getByRole("heading", { name: "Março" }).waitFor();
const marco = page.locator("article", { has: page.getByRole("heading", { name: "Março" }) });
await marco.getByRole("button", { name: "Desconto" }).click();
await marco.getByLabel("Ideia da campanha em Março").fill("Dia do Consumidor");
ok(await page.getByText("7 de 12 meses").count() === 1, "resumo conta os meses com campanha (6 já nascem com as campanhas-modelo + março)");
ok(await page.getByText(/Sem campanha em fev/).count() === 1, "aviso dos meses sem campanha (janeiro já nasce com o Verão)");
await page.waitForTimeout(1200);
ok(banco.chamadas.some((c) => JSON.stringify(c).includes("Dia do Consumidor")), "salva sozinho no banco");
const fev = page.locator("article", { has: page.getByRole("heading", { name: "Fevereiro" }) });
await fev.getByRole("button", { name: "Desconto" }).click();
ok(await page.getByText(/Desconto em meses seguidos/).count() === 1, "avisa desconto em meses seguidos");
await marco.getByRole("link", { name: "Planejar esta campanha" }).click();

// Planejador: vem com o nome; monta a régua e o quadro; muda a antecipação; salva.
await page.getByRole("heading", { name: "Régua de datas" }).waitFor();
ok(await page.getByLabel("Nome da campanha").inputValue() === "Dia do Consumidor", "abre com o nome do calendário");
ok(await page.locator('[aria-label^="Ideia do dia"]').count() === 7, "antecipação de 1 semana: 7 dias no quadro");
await page.getByRole("button", { name: "15 dias" }).click();
ok(await page.locator('[aria-label^="Ideia do dia"]').count() === 15, "15 dias de antecipação: 15 dias no quadro");
ok(await page.getByLabel("Tipo do dia 15", { exact: true }).inputValue() === "É amanhã: como comprar", "a véspera é É amanhã: como comprar");
await page.getByLabel("Ideia do dia 1", { exact: true }).fill("Arara chegando");
await page.getByRole("button", { name: "Salvar a campanha" }).click();
await page.getByText(/A Camilla revisa e libera/).waitFor();
const salvo = banco.chamadas.find((c) => c.rpc === "campanha_planejar");
ok(!!salvo && salvo.args.p_nome === "Dia do Consumidor" && salvo.args.p_antes.length === 16 && salvo.args.p_antes[1].texto.startsWith("Arara chegando"), "salva como campanha com o Antes de cada dia");
ok(salvo.args.p_dias[salvo.args.p_inicio]?.destaque.startsWith("Dia D"), "o Dia D vira destaque da campanha");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/planejador.png", fullPage: true });
await browser.close();
console.log("planejador ok");
