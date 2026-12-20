// Teste de tela: ao subir o arquivo do caixa, a tela mostra para qual loja vai e, quando o Hub lança o dia, o retorno "Recebido e lido".
// Rode com o site servido: node testes/caixa-arquivo-retorno.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const l = lojaBase({ tipo: "Consultoria" });
l.tabelas.portais[0].lojas = ["Loja Um", "Loja Dois"];
const banco = await simular(page, { tabelas: { ...l.tabelas, loja_caixa: [],
  loja_equipe: [{ id: "e1", portal_id: l.portal, nome: "Ana", funcao: "Vendedora", ativo: true, loja: "Loja Um" }] } });
const enviados = [];
await page.route("https://gnbjberxugnqzbxvzinh.supabase.co/storage/**", async (route) => {
  const u = route.request().url();
  if (u.includes("/object/list/")) return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" });
  if (route.request().method() === "POST") enviados.push(u);
  return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ Key: "x" }) });
});
// Uma loja por vez: a loja escolhida no topo (aqui, a Loja Um).
await page.addInitScript((id) => { try { localStorage.setItem(`loja-foco:${id}`, "Loja Um"); } catch {} }, l.portal);
await page.goto(`${BASE}/gestao/caixa/`);
await page.getByText("Arquivos do caixa de").first().waitFor({ timeout: 15000 });
let t = await page.locator("main").innerText();
ok(/Você está enviando o caixa da LOJA UM/.test(t), "mostra em destaque para qual loja o arquivo vai");
await page.locator(".card", { hasText: "Arquivos do caixa de" }).locator('input[type="file"]').first().setInputFiles({ name: "lista.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
await page.getByText("Arquivo recebido. O Hub está lendo agora").waitFor({ timeout: 8000 });
ok(enviados.some((u) => u.includes("/gestao/loja-um/")), "o arquivo vai para a pasta da loja escolhida");
// O porteiro lança o dia (simulado aqui).
banco.tabelas.loja_caixa.push({ id: "c1", portal_id: l.portal, loja: "Loja Um", dia: hoje, faturamento: 4591.2, vendas: 9, pecas: 14, obs: "lido" });
await page.getByText("Recebido e lido").waitFor({ timeout: 20000 });
t = await page.locator("main").innerText();
ok(/lançado na Loja Um/i.test(t) && /4\.591/.test(t) && /9 vendas/.test(t), "retorno com loja, valor e vendas do dia");
await page.screenshot({ path: "/tmp/caixa-retorno.png", fullPage: false });
await browser.close();
