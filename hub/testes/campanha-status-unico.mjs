// Teste de tela (G2b, L4): a campanha tem UM status (statusCampanha) e aparece pela mesma regra (campanhaNoFoco) em
// Campanha do mês, Início, Mural, Sua campanha e Conteúdo da semana, em 4 datas: antes do preparo, no preparo, vendendo
// e encerrada. Rode com o site servido: node testes/campanha-status-unico.mjs [porta]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();
const l = lojaBase();
const P = l.portal;
const camp = { id: "camp1", portal_id: P, nome: "Campanha Aurora", chamada: "Sua campanha", preparo_desde: "2027-03-10", inicio: "2027-03-15", fim: "2027-03-31",
  aprovada_em: null, livro: null, antes: [], dias: {}, feitos: {}, abas: ["antes", "semanas"], status: "liberada", loja: null };
const post = (id, data) => ({ id, portal_id: P, data, hora: "10:00", formato: "Carrossel", objetivo: "Vender", tema: "Aurora · post", gancho: "Gancho", roteiro: "", legenda: "", cta: "", status: "Ideia", fazer: "", imagens: [], origem: "campanha", campanha_id: "camp1", loja: null });
const DATAS = [
  { dia: "2027-03-05", nome: "antes do preparo", status: "em preparação", aparece: false },
  { dia: "2027-03-12", nome: "no preparo", status: "em preparação", aparece: true },
  { dia: "2027-03-20", nome: "vendendo", status: "vendendo", aparece: true },
  { dia: "2027-04-05", nome: "encerrada", status: "encerrada", aparece: false },
];
for (const d of DATAS) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await page.clock.setFixedTime(new Date(`${d.dia}T10:00:00-03:00`));
  await simular(page, { tabelas: { ...l.tabelas, ...conteudoLiberado(P), loja_equipe: [], loja_campanhas: [structuredClone(camp)], loja_posts: [post("p1", d.dia)],
    loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [], plano_mensal_itens: [] }, rpc: { campanha_marcar: () => ({}) } });
  await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, P);
  const statusEm = async (pg) => {
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(2500);
    return page.locator("[data-status-campanha]").allInnerTexts().catch(() => []);
  };
  const lista = await statusEm("/campanhas/");
  ok(lista.length > 0 && lista.every((t) => t.trim() === d.status), `${d.nome} · Campanha do mês: "${d.status}" (veio: ${lista.join(", ") || "nada"})`);
  // Início: a campanha entra na frente Conteúdo com o status único ("Campanha Aurora: vendendo.").
  await page.goto(`${BASE}/inicio/`);
  await page.waitForTimeout(3000);
  const ini = await page.locator("main").innerText().catch(() => "");
  if (d.aparece) ok(ini.includes(`Campanha Campanha Aurora: ${d.status}.`), `${d.nome} · /inicio/: aparece com "${d.status}"`);
  else ok(!ini.includes("Campanha Aurora"), `${d.nome} · /inicio/: não aparece`);
  for (const pg of ["/mural/", "/campanha/"]) {
    const s = await statusEm(pg);
    const tem = (await page.locator("main").innerText().catch(() => "")).includes("Campanha Aurora");
    if (d.aparece) ok(s.length > 0 && s.every((t) => t.trim() === d.status), `${d.nome} · ${pg}: aparece com "${d.status}" (veio: ${s.join(", ") || "nada"})`);
    else ok(!tem && s.length === 0, `${d.nome} · ${pg}: não aparece`);
  }
  if (d.aparece) {
    const s = await statusEm("/conteudo/semana/");
    ok(s.length > 0 && s.every((t) => t.trim() === d.status), `${d.nome} · Conteúdo da semana: o post mostra a campanha com "${d.status}" (veio: ${s.join(", ") || "nada"})`);
  }
  await page.close();
}
// Caso real: preparo marcado DEPOIS do início (campanha que começou antes do "Antes"). Vendendo aparece em todas as telas.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await page.clock.setFixedTime(new Date("2027-03-20T10:00:00-03:00"));
  const c2 = { ...structuredClone(camp), preparo_desde: "2027-04-01" };
  await simular(page, { tabelas: { ...l.tabelas, ...conteudoLiberado(P), loja_equipe: [], loja_campanhas: [c2], loja_posts: [post("p1", "2027-03-20")],
    loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [], plano_mensal_itens: [] } });
  await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, P);
  for (const pg of ["/campanhas/", "/mural/", "/campanha/", "/conteudo/semana/"]) {
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(2500);
    const s2 = await page.locator("[data-status-campanha]").allInnerTexts().catch(() => []);
    ok(s2.length > 0 && s2.every((t) => t.trim() === "vendendo"), `preparo depois do início · ${pg}: "vendendo" (veio: ${s2.join(", ") || "nada"})`);
  }
  await page.goto(`${BASE}/inicio/`);
  await page.waitForTimeout(3000);
  ok((await page.locator("main").innerText()).includes("Campanha Campanha Aurora: vendendo."), "preparo depois do início · /inicio/: vendendo");
  await page.close();
}
// Loja sem nenhuma campanha (caso Eleganza): nenhuma tela mostra campanha nem status; o modelo do calendário nunca vira campanha da loja.
const vazio = { ...l.tabelas, ...conteudoLiberado(P), loja_equipe: [], loja_posts: [], loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [], plano_mensal_itens: [] };
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await page.clock.setFixedTime(new Date("2026-12-23T10:00:00-03:00"));
  await simular(page, { tabelas: { ...vazio, loja_campanhas: [] } });
  await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, P);
  for (const pg of ["/campanhas/", "/mural/", "/inicio/"]) {
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(2500);
    const s = await page.locator("[data-status-campanha]").count();
    const txt = await page.locator("main").innerText().catch(() => "");
    ok(s === 0 && !/: vendendo\.|: em preparação\./.test(txt), `sem campanha · ${pg}: nenhum status de campanha`);
  }
  await page.goto(`${BASE}/campanhas/`);
  await page.waitForTimeout(2000);
  ok((await page.locator("main").innerText()).includes("Nenhuma campanha ainda"), "sem campanha · /campanhas/: diz que não há campanha");
  await page.close();
}
// Portal com duas lojas (caso Pitanga): cada loja vê só a campanha dela, e a primeira de "Agora" é a mesma do Início e do Mural.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await page.clock.setFixedTime(new Date("2027-03-20T10:00:00-03:00"));
  const t = structuredClone(vazio);
  t.portais = t.portais.map((p) => ({ ...p, lojas: ["Loja A", "Loja B"] }));
  const ca = { ...structuredClone(camp), id: "ca", nome: "Campanha Alfa", loja: "Loja A" };
  const cb = { ...structuredClone(camp), id: "cb", nome: "Campanha Beta", loja: "Loja B" };
  await simular(page, { tabelas: { ...t, loja_campanhas: [ca, cb] } });
  await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); localStorage.setItem(`loja-foco:${id}`, "Loja B"); } catch {} }, P);
  await page.goto(`${BASE}/campanhas/`);
  await page.waitForTimeout(2500);
  const txt = await page.locator("main").innerText();
  ok(txt.includes("Campanha Beta") && !txt.includes("Campanha Alfa"), "duas lojas · /campanhas/: a Loja B vê só a campanha dela");
  await page.goto(`${BASE}/mural/`);
  await page.waitForTimeout(2500);
  const mural = await page.locator("main").innerText();
  ok(mural.includes("Campanha Beta") && !mural.includes("Campanha Alfa"), "duas lojas · /mural/: a mesma campanha da Loja B");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("campanha-status-unico: tudo certo");
