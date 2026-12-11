// Teste de tela: relatório da semana sem arquivo, com "Ainda não tenho" e resposta à mão.
// Rode com o site servido: node testes/relatorios-a-mao.mjs [porta]
import { createRequire } from "node:module";
import { simular, lojaBase } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 1200 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const l = lojaBase();
await simular(page, { tabelas: { ...l.tabelas, loja_caixa: [] } });
// Storage em memória (só o que a tela de relatórios usa).
const arquivos = new Map();
await page.route(/\/storage\/v1\/object\/.*/, async (route) => {
  const req = route.request(); const u = new URL(req.url());
  if (u.pathname.includes("/object/list/")) {
    const { prefix } = req.postDataJSON();
    const lista = [...arquivos.entries()].filter(([k]) => k.startsWith(prefix + "/")).map(([k, v]) => ({ name: k.slice(prefix.length + 1), id: k, created_at: "2026-12-11T12:00:00Z", metadata: { size: v.length } }));
    return route.fulfill({ json: lista });
  }
  const caminho = decodeURIComponent(u.pathname.replace(/^.*\/object\/(authenticated\/)?relatorios\//, ""));
  if (req.method() === "POST") {
    // O supabase-js manda o Blob em multipart: guarda só o conteúdo.
    let corpo = req.postDataBuffer()?.toString() ?? "";
    const m = corpo.match(/Content-Type: text\/plain[^\r\n]*\r\n\r\n([\s\S]*?)\r\n--/);
    if (m) corpo = m[1];
    arquivos.set(caminho, corpo); return route.fulfill({ json: { Key: caminho } }); }
  if (req.method() === "GET") return route.fulfill({ body: arquivos.get(caminho) ?? "", contentType: "text/plain" });
  if (req.method() === "DELETE") { for (const p of req.postDataJSON()?.prefixes ?? []) arquivos.delete(p); return route.fulfill({ json: [] }); }
  return route.fulfill({ json: {} });
});
await page.goto(`${BASE}/envios/`);
await page.getByText("Estoque atualizado").first().waitFor({ timeout: 15000 });
const linha = (t) => page.locator("div.linha.entre", { hasText: t }).last();
await linha("Crediário atualizado").getByRole("button", { name: "Ainda não tenho" }).click();
await page.getByText("ainda não tem").first().waitFor({ timeout: 5000 });
ok(true, "Ainda não tenho conta como respondido");
await linha("Estoque atualizado").getByRole("button", { name: "Responder à mão" }).click();
const caixa = page.locator("textarea");
await caixa.pressSequentially("Cerca de 6.500 peças");
ok((await caixa.inputValue()) === "Cerca de 6.500 peças", "o campo não perde o foco enquanto digita");
await page.getByRole("button", { name: "Salvar resposta" }).click();
await page.getByText("respondido à mão").first().waitFor({ timeout: 5000 });
ok(true, "resposta à mão salva");
await linha("Estoque atualizado").getByRole("button", { name: "Ver e editar" }).click();
ok((await page.locator("textarea").inputValue()) === "Cerca de 6.500 peças", "editar traz o texto salvo");
await page.screenshot({ path: "/tmp/relatorios-a-mao.png", fullPage: true });
await browser.close();
