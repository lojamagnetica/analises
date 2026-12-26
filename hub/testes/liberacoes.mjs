// Teste de tela: padrão de liberações (Placar com checklist, tela da Claudia, filas por natureza, Liberado pela Claudia).
// Rode com o site servido: node testes/liberacoes.mjs [porta]
import { createRequire } from "node:module";
import { simular, lojaBase } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const SHOTS = process.env.SHOTS ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const PID = "11111111-2222-3333-4444-555555555555";
const camilla = { id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true };
const claudia = { id: "u-cl", nome: "Claudia", email: "cl@teste.com", papel: "equipe", portal_id: null, aprova: false, monta: true };

function tabelas(extra = {}) {
  const l = lojaBase();
  const t = JSON.parse(JSON.stringify(l.tabelas).replaceAll(l.portal, PID));
  return { ...t, loja_equipe: [], loja_campanhas: [], loja_reunioes: [], liberacoes_registro: [], loja_area_estado: [],
    loja_ciclo: [{ portal_id: PID, inicio: "2026-12-07", semanas: 12, liberado: false, ritual: {}, marcos: [{ id: "a", ate: 2, titulo: "Caixa lançado" }], missoes: [],
      numero_semana: { nome: "Vendas a prazo com a regra", meta: 100, unidade: "%", valores: {} }, metas_vendedora: [], responsavel: "" }],
    ...extra };
}
async function abrir(perfil, extra, rpc = {}) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await page.clock.setFixedTime(new Date("2026-12-21T10:00:00-03:00"));
  const t = tabelas(extra);
  t.perfis = [...t.perfis, perfil];
  const banco = await simular(page, { usuario: { id: perfil.id, email: perfil.email }, tabelas: t, rpc, local: { lm_portal: PID } });
  return { page, banco };
}

{
  // Placar incompleto: sem botão, com a lista do que falta.
  const falta = ["O responsável pelo Placar", "As metas por vendedora", "O número da semana de 14/12"];
  const { page } = await abrir(claudia, {}, { checklist_operacional: () => falta });
  await page.goto(`${BASE}/ciclo/`);
  await page.getByText("Falta para liberar").waitFor({ timeout: 20000 });
  await page.getByText(falta[0]).waitFor({ timeout: 10000 });
  const t = await page.locator("main").innerText();
  ok(falta.every((f) => t.includes(f)), "Placar incompleto lista o que falta");
  ok(!(await page.getByRole("button", { name: "Liberar o Placar" }).count()), "Placar incompleto não tem botão de liberar");
  ok(!(await page.getByText("A loja já vê o placar").count()), "a caixinha antiga de liberar saiu");
  await page.getByText("Falta para liberar").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/placar-incompleto.png`, fullPage: true });
  await page.close();
}
{
  // Placar completo: a Claudia libera sem a Camilla.
  const chamadas = [];
  const { page } = await abrir(claudia, {}, { checklist_operacional: () => [], liberar_operacional: (a) => { chamadas.push(a); return "r1"; } });
  await page.goto(`${BASE}/ciclo/`);
  const b = page.getByRole("button", { name: "Liberar o Placar" });
  await b.waitFor({ timeout: 20000 });
  await page.screenshot({ path: `${SHOTS}/placar-completo.png`, fullPage: true });
  await b.click();
  await page.waitForTimeout(500);
  ok(chamadas.some((a) => a.p_tipo === "placar"), "Claudia libera o Placar completo pelo banco (liberar_operacional)");
  await page.close();
}
{
  // Tela da Claudia: Liberar (montagem).
  const { page } = await abrir(claudia, {
    loja_campanhas: [{ id: "c1", portal_id: PID, nome: "Look de Festa", inicio: "2026-12-22", planejada: true, status: "rascunho", updated_at: "2026-12-15T10:00:00Z" }],
  }, { checklist_operacional: (a) => a.p_tipo === "campanha" ? ["Sobrou [brinde] no post de 22/12"] : [] });
  await page.goto(`${BASE}/equipe/liberar/`);
  await page.getByText("Look de Festa").waitFor({ timeout: 20000 });
  const t = await page.locator("main").innerText();
  ok(t.includes("Sobrou [brinde]"), "campanha mostra o que falta");
  ok((await page.getByRole("button", { name: /^Liberar/ }).count()) >= 1, "Placar completo aparece com o botão Liberar");
  await page.screenshot({ path: `${SHOTS}/claudia-liberar.png`, fullPage: true });
  await page.close();
}
{
  // Camilla: Liberado pela Claudia, com recolher.
  const { page } = await abrir(camilla, {
    liberacoes_registro: [{ id: "r1", natureza: "operacional", tipo: "placar", item_id: PID, portal_id: PID, titulo: "Placar dos 90 dias", liberado_por_nome: "Claudia", liberado_em: "2026-12-20T15:00:00Z", recolhido_em: null }],
  }, { recolher_liberacao: () => null });
  await page.goto(`${BASE}/equipe/liberado/`);
  await page.getByText("Placar dos 90 dias").waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: /Recolher/ }).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok((await page.getByRole("button", { name: /Recolher/ }).count()) === 1, "Camilla vê o que a Claudia liberou, com Recolher");
  await page.screenshot({ path: `${SHOTS}/camilla-liberado.png`, fullPage: true });
  // Lista única por loja: o Placar em montagem aparece em Revisar e liberar, com o Aprovar.
  await page.goto(`${BASE}/equipe/aprovar/`);
  await page.locator(".revisar-item", { hasText: "Placar dos 90 dias" }).waitFor({ timeout: 20000 });
  await page.screenshot({ path: `${SHOTS}/camilla-aprovar.png`, fullPage: true });
  ok(await page.locator(".revisar-item", { hasText: "Placar dos 90 dias" }).getByRole("button", { name: "Aprovar" }).count() === 1, "Placar aparece na lista única da Camilla");
  await page.close();
}
{
  // Loja: área em montagem por falta de um passo dela vira cartão com o passo; falta da equipe não aparece.
  const loja = { id: "u-loja", email: "loja@teste.com" };
  const page = await browser.newPage({ viewport: { width: 1000, height: 1200 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const t = tabelas({ loja_area_estado: [
    { portal_id: PID, area: "estoque", estado: "em_montagem", falta: "Relatório de estoque", falta_de: "loja", passo_loja: "Mande o relatório de estoque do seu sistema em Envios." },
    { portal_id: PID, area: "marca", estado: "em_montagem", falta: "Kit de marca", falta_de: "equipe", passo_loja: null },
  ] });
  await simular(page, { usuario: loja, tabelas: t });
  await page.goto(`${BASE}/estoque-compras/`);
  await page.getByText("falta um passo seu").waitFor({ timeout: 20000 });
  ok((await page.locator("main").innerText()).includes("Mande o relatório de estoque"), "área sem fonte mostra o passo exato para a loja");
  await page.screenshot({ path: `${SHOTS}/loja-passo.png` });
  const menu = (await page.locator("aside, nav").allInnerTexts()).join(" ");
  ok(!/Nossa marca|Marca da loja/.test(menu), "área em montagem pela equipe some do menu da loja");
  await page.close();
}
await browser.close();
