// Teste de tela: Suas reuniões da loja (próximos encontros com o link do Meet; histórico com o resumo).
// Rode com o `next dev` ligado: node testes/reunioes-da-loja.mjs [porta] [pasta-dos-prints]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINTS = process.argv[3];
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const l = lojaBase();
const P = l.portal;
const dia = (n, h) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10) + `T${h}:00-03:00`;
const reu = (id, titulo, data, extra = {}) => ({ id, portal_id: P, titulo, data, selecionar: "Pendente", status: "Não iniciada", gravacao_url: null, ata: null, meet_url: null, gcal_event_id: null, ...extra });
const tabelas = {
  ...l.tabelas,
  reunioes: [
    reu("r1", "Plano do mês", dia(3, "10:00"), { meet_url: "https://meet.google.com/abc-defg-hij", gcal_event_id: "g1" }),
    reu("r2", "Reunião individual", dia(10, "15:00"), { gcal_event_id: "g2" }),
    reu("r3", "Diagnóstico", dia(-7, "09:00"), { selecionar: "Realizado", ata: "O que trouxemos da análise…", gravacao_url: "https://exemplo.com/g" }),
    reu("r4", "Reunião individual", dia(-2, "14:00")),
    reu("r5", "Reunião individual", dia(5, "11:00"), { selecionar: "Adiado", gcal_event_id: "g5" }),
  ],
};

const browser = await chromium.launch();
for (const [nome, viewport] of [["computador", { width: 1360, height: 900 }], ["celular", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: structuredClone(tabelas) });
  await page.goto(`${BASE}/reunioes/`);
  await page.getByText("Próximos encontros").first().waitFor();
  await page.waitForTimeout(800);
  if (nome === "computador") {
    const y = async (t) => (await page.getByText(t, { exact: true }).first().boundingBox()).y;
    ok(await y("Plano do mês") < await y("Histórico"), "reunião marcada aparece em Próximos encontros");
    ok((await page.getByRole("link", { name: "Entrar no Google Meet" }).getAttribute("href")) === "https://meet.google.com/abc-defg-hij", "botão do Meet com o link do evento");
    ok(await page.getByText("O link chega aqui antes da reunião.").count() === 1, "sem link: avisa que o link chega");
    ok(await page.getByText("Desmarcada", { exact: true }).count() === 1, "desmarcada vai para o histórico como Desmarcada");
    ok(await page.getByText("Realizada", { exact: true }).count() === 2, "as que passaram ficam no histórico como Realizada");
    ok(await page.getByText("O resumo aparece aqui assim que a equipe publicar.").count() === 1, "realizada sem resumo não espera o resumo para aparecer");
    ok(await page.getByText("Ver o resumo").count() === 1, "resumo liberado aparece no histórico");
  }
  if (PRINTS) await page.screenshot({ path: `${PRINTS}/reunioes-da-loja-${nome}.png`, fullPage: true });
  await page.close();
}
await browser.close();
