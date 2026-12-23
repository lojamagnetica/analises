// Teste de tela: Placar dos 90 dias (marcos e missão da semana) e, no Meu dia da segunda, a missão e o ritual.
// Rode com o site servido: node testes/ciclo.mjs [porta]
import { createRequire } from "node:module";
import { simular, lojaBase } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await page.clock.setFixedTime(new Date("2026-12-21T10:00:00-03:00"));
const l = lojaBase();
const chamadas = [];
await simular(page, {
  tabelas: { ...l.tabelas, loja_equipe: [], loja_ciclo: [{ portal_id: l.portal, inicio: "2026-12-14", semanas: 12, liberado: true, ritual: {},
    marcos: [{ id: "a", ate: 1, titulo: "Caixa lançado 6 dias seguidos" }, { id: "b", ate: 2, titulo: "Papel de cada uma escrito", abre: "marca" }],
    missoes: [{ semana: 2, titulo: "Escrever o papel de cada uma", oque: "Mostrar ao time." }, { semana: 3, titulo: "Look de Natal", oque: "" }] }] },
  rpc: { venda_do_mes: () => ({ valor: 12345, fonte: "caixa", rotulo: "Fechamento de caixa" }), ciclo_marcar: (a) => { chamadas.push(["marcar", a]); return null; }, ciclo_ritual: (a) => { chamadas.push(["ritual", a]); return null; } },
});
await page.goto(`${BASE}/ciclo/`);
await page.getByText("Placar de marcos").waitFor({ timeout: 15000 });
const t = await page.locator("main").innerText();
ok(/Semana 2 de 12/.test(t), "semana 2 do ciclo");
// Placar mostra o vendido do mês (venda_do_mes, a mesma fonte das outras telas) com a fonte escrita.
const vend = await page.locator("[data-placar-vendido]").innerText();
ok(/Vendido até hoje/.test(vend) && /12\.345/.test(vend), `Placar: vendido do mês do venda_do_mes (veio: ${vend})`);
ok(/Fonte: Fechamento de caixa de dezembro/.test(t), "Placar: fonte do vendido escrita");
ok(/0 de 2 marcos/.test(t), "Placar: a contagem de marcos (feitos de total)");
ok(/Escrever o papel de cada uma/.test(t), "missão da semana 2");
ok(/atrasado/.test(t), "marco da semana 1 aparece atrasado");
await page.locator("label", { hasText: "Papel de cada uma escrito" }).locator("input").check();
await page.waitForTimeout(300);
ok(chamadas.some(([n, a]) => n === "marcar" && a.marco === "b" && a.feito), "marcar o marco chama o banco");
await page.screenshot({ path: "/tmp/ciclo.png", fullPage: true });
await page.goto(`${BASE}/inicio/`);
await page.getByText("Ritual de segunda").waitFor({ timeout: 15000 });
ok(/Missão da semana 2/.test(await page.locator("main").innerText()), "missão da semana no Meu dia");
await page.getByLabel("Números").check();
await page.waitForTimeout(300);
ok(chamadas.some(([n, a]) => n === "ritual" && a.segunda === "2026-12-21"), "ritual de segunda salvo pelo Meu dia");
ok(!(await page.getByText("Abrir o planner").count()), "o atalho do Planner saiu do Início");
await page.screenshot({ path: "/tmp/meudia.png", fullPage: true });
await browser.close();
