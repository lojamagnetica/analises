// Teste de tela: relatório de estoque em partes ainda sendo lido não vira o número de cabeça.
// A página Estoque mostra a última foto completa e o aviso "X de Y partes"; só com a parcial, nenhum número.
// Rode com o site servido: node testes/estoque-em-leitura.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
async function abrir(fotos) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const l = lojaBase({ tipo: "Consultoria" });
  const foto = (id, data, custo, completa, lidas, total) => ({ id, portal_id: l.portal, loja: null, data, valor_custo: custo, valor_venda: null, pecas: 100, produtos: 10, arquivo: id, completa, partes_total: total, partes_lidas: lidas, partes_falhas: 0 });
  await simular(page, { tabelas: { ...l.tabelas, loja_estoque_foto: fotos.map((f) => foto(...f)) } });
  await page.goto(`${BASE}/estoque/`);
  await page.getByText("Estoque hoje").first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  return { page, t: await page.locator("main").innerText() };
}
let { page, t } = await abrir([["f1", "2026-12-07", 624555.57, true, 0, 0], ["f2", "2026-12-14", 192286.24, false, 8, 19]]);
ok(/624\.556|624\.555/.test(t) && !/192\.286/.test(t), "o número é o da última foto completa, não o da parcial");
ok(/em leitura, 8 de 19 partes/.test(t), "aparece o aviso do relatório em leitura com as partes");
await page.close();
({ page, t } = await abrir([["f2", "2026-12-14", 192286.24, false, 8, 19]]));
ok(!/192\.286/.test(t) && /O número aparece quando a última parte for lida/.test(t), "só com a parcial: nenhum número, só o aviso");
ok(!/falta o relatório de estoque/.test(t), "não diz que falta o relatório (ele chegou)");
await browser.close();
console.log("estoque-em-leitura: tudo certo");
