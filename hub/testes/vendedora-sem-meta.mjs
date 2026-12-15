// Teste de tela: vendedora sem meta individual (meta 0 no plano, ex.: extra de Natal). Vê o que vendeu, P.A., ticket e o resto; as outras dividem a meta da loja.
// Rode com o site servido: node testes/vendedora-sem-meta.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const TOKEN = "11111111-2222-3333-4444-555555555555";
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const plano = { meta_loja: 400000, ajustes: { e3: 0 }, vendedoras: ["e1", "e2", "e3"] };
for (const [id, nome, sem] of [["e3", "Daiane", true], ["e1", "Iara", false]]) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const painel = { pessoa: { id, nome, loja: "Loja Um" }, hoje, fila: [], atend: [], missoes: [], mes: { faturamento: 3500, vendas: 4, pecas: 9, ate: hoje }, plano, mural: { pa: 2.5, tkm: 800 }, loja_mes: { faturamento: 71000, ate: hoje } };
  await simular(page, { rpc: { vez_acesso: () => ({ sem_senha: true }), vez_painel: () => painel, vez_entrar: () => null }, tabelas: lojaBase().tabelas });
  await page.goto(`${BASE}/vez/?t=${TOKEN}`);
  await page.getByText("Objetivo de hoje").first().waitFor();
  const t = await page.locator("body").innerText();
  if (sem) {
    ok(!/da meta/.test(t) && !/meta do mês aparece/.test(t) && !/não definiu/.test(t), "sem meta: não mostra meta nem 'a gestora não definiu'");
    ok(/R\$\s?3\.500/.test(t) && /tudo soma na meta da loja/.test(t), "mostra o que ela vendeu no mês, somando na loja");
    ok(/P\.A\./.test(t) && /Ticket médio/.test(t), "mostra os indicadores");
    await page.screenshot({ path: "/tmp/vendedora-sem-meta.png" });
  } else {
    ok(/200\.000/.test(t), "as outras vendedoras dividem a meta da loja entre elas (R$ 200 mil)");
  }
  await page.close();
}
await browser.close();
