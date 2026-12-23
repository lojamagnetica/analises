// Teste de tela (fusão de 23/12/2026): o Painel da empresa saiu; /empresa abre as Entregas e os números (vendas, lucro,
// faturamento do ano, ativas por plano) estão no Financeiro, escondidos até um clique. Rode com o `next dev` ligado: node testes/painel-empresa-oculto.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const mes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date()).slice(0, 7);
await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
  perfis: [{ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true }],
  fin_config: [{ id: 1, imposto: 0, socios: [], historico: [] }],
  fin_lancamentos: [
    { id: "e1", mes, tipo: "entrada", natureza: "variavel", descricao: "Venda", categoria: "", valor: 12345, bruto: 12345, pagador: "", parcela: "", dia: 1, pago: true, fixa_id: null, obs: "", created_at: "x" },
  ],
  fin_fixas: [],
} });
await page.goto(`${BASE}/empresa/`);
await page.waitForURL(/\/empresa\/plano-2026\/?$/, { timeout: 15000 });
ok(true, "/empresa abre as Entregas");
await page.goto(`${BASE}/empresa/financeiro/`);
await page.getByText("Faturamento de").waitFor();
const bloco = page.locator("[data-painel-financeiro]");
const texto = () => bloco.innerText();
ok(!(await texto()).includes("12.345"), "ao abrir, o faturamento não aparece");
ok((await bloco.locator(".oculto").count()) >= 4, "os números estão no lugar dos •••••");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/painel-oculto.png", fullPage: true });
await bloco.locator(".oculto").first().click();
ok((await texto()).includes("12.345"), "um clique mostra os números");
ok((await bloco.locator(".oculto").count()) === 0, "nada fica escondido depois do clique");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/painel-visivel.png", fullPage: true });
await bloco.getByRole("button", { name: "Ocultar os números" }).click();
ok(!(await texto()).includes("12.345"), "o botão esconde de novo");
await browser.close();
console.log("painel-empresa-oculto: tudo certo");
