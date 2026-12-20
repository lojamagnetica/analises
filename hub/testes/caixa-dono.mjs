// Teste de tela: regra do dono no Fechamento de caixa (duas lojas).
// Quem está cadastrado só como dono aparece no caixa das duas lojas, com o papel ao lado do nome, para passar venda
// no nome dele; quem é "Dona e vendedora" segue como vendedora; a vendedora da outra loja não aparece.
// Rode com o site servido: node testes/caixa-dono.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1200 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const l = lojaBase({ tipo: "Consultoria" });
l.tabelas.portais[0].lojas = ["Morena", "Men"];
const pessoa = (id, nome, funcao, loja) => ({ id, portal_id: l.portal, nome, funcao, loja, ativo: true, apelidos: [] });
await simular(page, { tabelas: { ...l.tabelas, loja_caixa: [], loja_equipe: [
  pessoa("p1", "Ana", "Vendedora", "Morena"), pessoa("p2", "Bruna", "Vendedora", "Men"),
  pessoa("p3", "Clara", "Dona", "Morena"), pessoa("p4", "Duda", "Dona e vendedora", "Morena"),
] } });
await page.route("https://gnbjberxugnqzbxvzinh.supabase.co/storage/**", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
await page.route("https://gnbjberxugnqzbxvzinh.supabase.co/functions/**", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ lido: { achou: false } }) }));
await page.addInitScript((id) => { try { if (!sessionStorage.getItem("ja")) { localStorage.setItem(`loja-foco:${id}`, "Men"); sessionStorage.setItem("ja", "1"); } } catch {} }, l.portal);
await page.goto(`${BASE}/gestao/caixa/`);
await page.getByText("Lançar o dia").first().waitFor({ timeout: 15000 });
let t = await page.locator("main").innerText();
ok(/Clara \(dona\)/.test(t), "a dona cadastrada na Morena aparece no caixa da Men, com o papel ao lado");
ok(/Bruna/.test(t) && !/\bAna\b/.test(t), "na Men aparece a vendedora da Men, e não a da Morena");
ok(!/Duda \(dona\)/.test(t), "\"Dona e vendedora\" não ganha o rótulo de dono");
await page.getByRole("group", { name: "Ver o portal de qual loja" }).getByRole("button", { name: "Morena", exact: true }).click();
await page.waitForTimeout(400);
t = await page.locator("main").innerText();
ok(/Clara \(dona\)/.test(t) && /\bAna\b/.test(t) && /Duda/.test(t), "na Morena: a dona, a vendedora e a dona que vende");
await browser.close();
console.log("caixa-dono: tudo certo");
