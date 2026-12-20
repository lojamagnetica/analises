// Teste de tela do pacote de 20/12: (5) a Leitura no portal da loja abre pelos próximos passos e recolhe o histórico
// embaixo; (6) reunião salva só com a data mostra "horário a combinar" na equipe e no portal da loja; (8) a ficha
// mostra o estado da área como vale no portal (com cadeado, nunca "Liberada").
// Rode com o site servido: node testes/pacote-pitanga.mjs [porta] [pasta-dos-prints]
import { createRequire } from "node:module";
import { lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINTS = process.argv[3] ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const seg = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
const antes = (n) => { const d = new Date(`${seg}T12:00:00`); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const browser = await chromium.launch();
const l = lojaBase();

// (5) Leitura da loja: pendentes em cima, histórico recolhido embaixo.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: { ...structuredClone(l.tabelas), loja_leituras: [
    { id: "a1", portal_id: l.portal, semana: seg, texto: "A análise desta semana.", acoes: [{ t: "Ação em aberto um", feita: false }, { t: "Ação já feita", feita: true }, { t: "Ação em aberto dois", feita: false }], autor_nome: "Camilla", publicada: true, rascunho: null, updated_at: seg, tipo: "leitura" },
    { id: "a0", portal_id: l.portal, semana: antes(14), texto: "Análise de duas semanas atrás.", acoes: [{ t: "Ação antiga", feita: true }], autor_nome: "Camilla", publicada: true, rascunho: null, updated_at: antes(14), tipo: "leitura" },
  ] } });
  await page.goto(`${BASE}/leitura/`);
  await page.locator("#proximos-passos").waitFor({ timeout: 15000 });
  const passos = await page.locator("#proximos-passos").innerText();
  ok(/2 ações em aberto/.test(passos) && /Ação em aberto um/.test(passos) && !/Ação já feita/.test(passos), "em cima e em destaque, só as ações em aberto");
  const hist = page.locator("details.leitura-historico");
  ok(await hist.count() === 1 && !(await hist.evaluate((e) => e.open)), "o histórico existe e está recolhido");
  const yPassos = (await page.locator("#proximos-passos").boundingBox()).y, yHist = (await hist.boundingBox()).y;
  ok(yPassos < yHist, "o histórico fica abaixo do que falta fazer");
  ok(/1 ação feita/.test(await hist.innerText()) && /1 semana anterior/.test(await hist.innerText()), "feitas e semanas anteriores dentro do histórico");
  await page.screenshot({ path: `${PRINTS}/leitura-loja-pendentes.png`, fullPage: true });
  await page.close();
}

// (6) Reunião só com a data.
{
  const page = await browser.newPage({ viewport: { width: 1300, height: 1400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const t = structuredClone(l.tabelas);
  t.perfis = [...t.perfis, { id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }];
  t.reunioes = [];
  const banco = await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: t });
  await aceitarNaTela(page);
  await page.goto(`${BASE}/equipe/portal/?id=${l.portal}`);
  await page.locator("#reunioes").waitFor({ timeout: 20000 });
  await page.locator("#reunioes summary", { hasText: "+ Nova reunião" }).click();
  const form = page.locator("#reunioes form").first();
  await form.locator('input[name="titulo"]').fill("Reunião de janeiro");
  const dia = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  await form.locator('input[name="dia"]').fill(dia);
  await form.getByRole("button", { name: "Criar" }).click();
  await page.waitForTimeout(1200);
  const r = banco.tabelas.reunioes[0];
  ok(r && r.hora_a_combinar === true && r.data, "salvou só com a data, como horário a combinar");
  ok(/horário a combinar/.test(await page.locator("#reunioes").innerText()), "a lista da equipe mostra horário a combinar");
  // Portal da loja.
  const p2 = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  await simular(p2, { tabelas: { ...structuredClone(l.tabelas), reunioes: banco.tabelas.reunioes } });
  await p2.goto(`${BASE}/reunioes/`);
  await p2.getByText("Reunião de janeiro").first().waitFor({ timeout: 15000 });
  ok(/horário a combinar/.test(await p2.locator("main").innerText()), "o portal da loja mostra horário a combinar");
  await p2.screenshot({ path: `${PRINTS}/reuniao-a-combinar.png` });
  await p2.close();
  await page.close();
}

// (8) Ficha: com cadeado, o estado é o do portal.
{
  const page = await browser.newPage({ viewport: { width: 1300, height: 1400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const t = structuredClone(l.tabelas);
  t.perfis = [...t.perfis, { id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }];
  t.portais[0].menu_trancado = ["conteudo"];
  t.loja_area_estado = [{ portal_id: l.portal, area: "conteudo", estado: "liberada", evidencia: null, falta: null, falta_de: null, passo_loja: null }, { portal_id: l.portal, area: "gestao", estado: "liberada", evidencia: null, falta: null, falta_de: null, passo_loja: null }];
  await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: t });
  await page.goto(`${BASE}/equipe/loja/?id=${l.portal}`);
  await page.locator('[data-area="conteudo"]').waitFor({ timeout: 20000 });
  ok(/Com cadeado/.test(await page.locator('[data-area="conteudo"]').innerText()) && !/Liberada/.test(await page.locator('[data-area="conteudo"]').innerText()), "área com cadeado: a ficha diz Com cadeado, não Liberada");
  ok(/Liberada/.test(await page.locator('[data-area="gestao"]').innerText()), "área sem cadeado e liberada: Liberada");
  await page.locator('[data-area="conteudo"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${PRINTS}/ficha-areas.png` });
  await page.close();
}
await browser.close();
console.log("pacote-pitanga: tudo certo");
