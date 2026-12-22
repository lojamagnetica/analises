// Teste de tela: a Análise do Instagram liberada acende o atalho Conteúdo da semana (a análise é aba dele, mapa final G1)
// até a loja marcar "Já vi";
// o caixa é um atalho só, com as abas Fechar o caixa e Conferência dentro dele.
// Rode com o site servido: node testes/analise-atalho.mjs [porta]
import { createRequire } from "node:module";
import { simular, lojaBase, conteudoLiberado } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const l = lojaBase();
const chamadas = [];
await simular(page, {
  tabelas: { ...l.tabelas, ...conteudoLiberado(l.portal), loja_equipe: [] },
  rpc: { analise_vista: (a) => { chamadas.push(a); return null; } },
});
await page.goto(`${BASE}/inicio/`);
await page.getByText("Seus atalhos").waitFor({ timeout: 15000 });
const atalhos = await page.locator(".atalhos").innerText();
ok(await page.locator(".atalho.novo", { hasText: "Conteúdo da semana" }).count() === 1, "análise nova acende o atalho Conteúdo da semana (novidade)");
ok(/Caixa/.test(atalhos) && !/Conferência do caixa/.test(atalhos) && !/Fechar o caixa/.test(atalhos), "caixa virou um atalho só");
ok(/Montador de conteúdo/.test(atalhos), "montador de conteúdo nos atalhos de toda loja");
await page.screenshot({ path: "/tmp/atalhos.png" });
await page.goto(`${BASE}/conteudo/`);
await page.getByRole("button", { name: "Já vi a minha análise ✓" }).click();
await page.waitForTimeout(300);
ok(chamadas.some((a) => a.p === l.portal && a.vista === true), "marcar que viu chama o banco");
ok(!(await page.getByRole("button", { name: "Já vi a minha análise ✓" }).count()), "o aviso some depois do check");
await page.goto(`${BASE}/gestao/caixa/`);
await page.getByRole("group", { name: "Caixa" }).waitFor({ timeout: 15000 });
ok(await page.getByRole("link", { name: "Conferência do caixa" }).count() === 1, "aba da conferência dentro do caixa");
await browser.close();
