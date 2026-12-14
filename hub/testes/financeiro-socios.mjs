// Teste de tela: a divisão do lucro muda com a sociedade (até nov/26 com o Yan, depois 70/30). Rode com o `next dev` ligado: node testes/financeiro-socios.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const mesAtual = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date()).slice(0, 7);
const [a, m] = mesAtual.split("-").map(Number);
const anterior = new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7);
await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
  perfis: [{ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true }],
  fin_config: [{ id: 1, imposto: 6, socios: [{ nome: "Camilla", pct: 70 }, { nome: "Claudia", pct: 30 }],
    historico: [{ ate: anterior, socios: [{ nome: "Camilla", pct: 50 }, { nome: "Claudia", pct: 10 }, { nome: "Yan", pct: 40 }] }] }],
  fin_lancamentos: [
    { id: "e1", mes: mesAtual, tipo: "entrada", natureza: "variavel", descricao: "Venda", categoria: "", valor: 1000, bruto: 1000, pagador: "", parcela: "", dia: 1, pago: true, fixa_id: null, obs: "", created_at: "x" },
    { id: "e2", mes: anterior, tipo: "entrada", natureza: "variavel", descricao: "Venda", categoria: "", valor: 1000, bruto: 1000, pagador: "", parcela: "", dia: 1, pago: true, fixa_id: null, obs: "", created_at: "x" },
  ],
  fin_fixas: [],
} });
await page.goto(`${BASE}/empresa/financeiro/`);
await page.getByText("Divisão do lucro").waitFor();
const tabela = () => page.locator("table").first().innerText();
ok(!(await tabela()).includes("Yan") && (await tabela()).includes("70%"), "mês atual: Camilla 70% e Claudia 30%, sem o Yan");
await page.getByRole("button", { name: "←" }).click();
await page.getByText("Yan").first().waitFor();
ok((await tabela()).includes("40%"), "mês anterior: a divisão antiga, com o Yan");
await page.getByRole("button", { name: "Sócios" }).click();
await page.getByText(/Divisões anteriores/).waitFor();
ok(true, "a aba Sócios mostra a divisão anterior");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/financeiro-socios.png", fullPage: true });
await browser.close();
console.log("financeiro-socios: tudo certo");
