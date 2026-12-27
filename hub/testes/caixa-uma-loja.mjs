// Teste de tela: Fechamento de caixa com duas lojas.
// 1) a loja escolhida no topo isola o caixa (formulário, lista e totais) e "As duas lojas" é a única visão somada;
// 2) o campo Cheque existe e entra na soma das formas;
// 3) faturamento diferente da soma das formas não salva sem o motivo.
// Rode com o site servido: node testes/caixa-uma-loja.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const ontem = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(Date.now() - 86400000));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1200 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const l = lojaBase({ tipo: "Consultoria" });
l.tabelas.portais[0].lojas = ["Morena", "Men"];
const banco = await simular(page, { tabelas: { ...l.tabelas, loja_equipe: [],
  loja_caixa: [
    { id: "c1", portal_id: l.portal, loja: "Morena", dia: ontem, faturamento: 1000, vendas: 5, pecas: 9, pagamentos: { pix: 1000 }, vendedoras: null, obs: null, justificativa: null, created_at: new Date().toISOString() },
    { id: "c2", portal_id: l.portal, loja: "Men", dia: ontem, faturamento: 7777, vendas: 3, pecas: 4, pagamentos: { pix: 7777 }, vendedoras: null, obs: null, justificativa: null, created_at: new Date().toISOString() },
  ] } });
await page.route("https://gnbjberxugnqzbxvzinh.supabase.co/storage/**", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
await page.route("https://gnbjberxugnqzbxvzinh.supabase.co/functions/**", (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ lido: { achou: false } }) }));
await page.addInitScript((id) => { try { if (!sessionStorage.getItem("ja")) { localStorage.setItem(`loja-foco:${id}`, "Morena"); sessionStorage.setItem("ja", "1"); } } catch {} }, l.portal);
await page.goto(`${BASE}/gestao/caixa/`);
await page.getByText("Lançar o dia").first().waitFor({ timeout: 15000 });
const main = () => page.locator("main").innerText();
let t = await main();
ok(/Total do mês · Morena/.test(t) && /1\.000/.test(t) && !/7\.777/.test(t), "com a Morena no topo, o mês mostra só a Morena");
ok(await page.locator("#cx-loja").inputValue() === "Morena" && await page.locator("#cx-loja").isDisabled(), "o caixa abre só na Morena (a loja do formulário segue o topo)");
// Troca para a Men pelos botões de loja: tudo passa para ela.
// Troca pelo seletor de lojas do topo.
await page.getByRole("group", { name: "Ver o portal de qual loja" }).getByRole("button", { name: "Men", exact: true }).click();
await page.waitForTimeout(400);
t = await main();
ok(/Total do mês · Men/.test(t) && /7\.777/.test(t) && !/1\.000/.test(t), "trocando para a Men, os valores passam a ser só os da Men");
ok(await page.locator("#cx-loja").inputValue() === "Men", "o formulário também passa para a Men");
// As duas lojas: visão somada, e o caixa pede uma loja.
await page.getByRole("group", { name: "Ver por loja" }).getByRole("button", { name: "As duas lojas" }).click();
await page.waitForTimeout(400);
t = await main();
ok(/8\.777/.test(t), "\"As duas lojas\" é a visão somada");
ok(/o caixa é de uma loja por vez/.test(t) && await page.locator("#cx-loja").inputValue() === "", "com as duas lojas, o caixa pede para escolher uma loja (não abre as duas juntas)");
await page.locator("#cx-loja").selectOption("Morena");
await page.waitForTimeout(300);
// Cheque nas formas de pagamento.
ok(await page.locator("#cx-cheque").count() === 1, "existe o campo Cheque nas formas de pagamento");
await page.locator("#cx-fat").fill("7.848,50");
await page.locator("#cx-vendas").fill("3");
await page.locator("#cx-pecas").fill("5");
await page.locator("#cx-pix").fill("1.739,00");
await page.locator("#cx-credito").fill("2.802,90");
await page.locator("#cx-crediario").fill("399,00");
t = await main();
ok(/faltam R\$\s2\.907,60/.test(t), "sem o cheque, as formas não batem e a tela avisa");
await page.getByRole("button", { name: "Salvar o dia" }).click();
await page.waitForTimeout(800);
ok(!banco.tabelas.loja_caixa.some((c) => c.dia === hoje && c.loja === "Morena"), "o Salvar o dia não grava com faturamento diferente da soma das formas");
await page.locator("#cx-cheque").fill("2.907,60");
await page.waitForTimeout(200);
t = await main();
ok(/bate com o faturamento/.test(t), "com o cheque, a soma bate com o faturamento");
ok(!(await page.getByRole("button", { name: "Salvar o dia" }).isDisabled()), "batendo, o Salvar o dia libera");
// Divergência não salva mais nem com motivo (trava de 26/12/2026; ver caixa-vale-troca.mjs). Batendo, salva.
ok(await page.locator("#cx-just").count() === 0, "a loja não tem campo de motivo para a divergência");
await page.getByRole("button", { name: "Salvar o dia" }).click();
await page.waitForTimeout(800);
const salvo = banco.tabelas.loja_caixa.find((c) => c.dia === hoje && c.loja === "Morena");
ok(salvo && salvo.pagamentos.cheque === 2907.6, "batendo, salva com o cheque");
await browser.close();
console.log("caixa-uma-loja: tudo certo");
