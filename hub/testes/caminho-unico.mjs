// Teste de tela: CAMINHO ÚNICO na loja que recebe o plano, a campanha e os posts prontos (pedido da Camilla, 28/12/2026).
// Com o jeito antigo escondido: some do menu, dos atalhos e dos botões; o link antigo leva para onde a coisa ficou.
// Sem esconder, tudo continua como era. Rode com o site servido: node testes/caminho-unico.mjs [porta]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();
const ANTIGO = ["/planeje", "/planeje/mes", "/campanha/calendario", "/campanha/planejar", "montar-semana", "/conteudo/montador"];
for (const escondido of [true, false]) {
  const l = lojaBase({ tipo: "Consultoria" });
  Object.assign(l.tabelas.portais[0], { area_campanhas: true, menu_oculto: escondido ? ANTIGO : [] });
  l.tabelas.loja_equipe = [{ id: "e1", portal_id: l.portal, nome: "Bia Teste", funcao: "Vendedora", loja: null, ativo: true, apelidos: [] }];
  const page = await browser.newPage({ viewport: { width: 1300, height: 1800 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: { ...l.tabelas, ...conteudoLiberado(l.portal), loja_posts: [], datas_comerciais: [], loja_acoes: [], hub_config: [{ chave: "plano_mensal", valor: { ligado: true } }] }, rpc: { meu_contrato: () => [], contrato_foco: () => [] } });
  const quando = escondido ? "escondido" : "sem esconder";
  await page.goto(`${BASE}/inicio/`);
  await page.locator("aside.side .nav-area").first().waitFor({ timeout: 20000 });
  await page.locator("a.atalho").first().waitFor({ timeout: 20000 }).catch(() => null);
  await page.waitForTimeout(1000);
  const fechadas = page.locator("aside.side .nav-abrir[aria-expanded='false']");
  for (let n = 0; n < 30 && (await fechadas.count()); n++) await fechadas.first().click();
  const menu = await page.locator("aside.side").innerText();
  ok(menu.includes("Planejar o próximo mês") === !escondido && menu.includes("Calendário anual") === !escondido, `${quando}: menu`);
  ok(["Conteúdo da semana", "Campanha do mês", "Plano do mês"].every((x) => menu.includes(x)), `${quando}: o caminho novo continua no menu`);
  ok(menu.includes("Montador de conteúdo") === !escondido, `${quando}: Montador no menu`);
  const atalhos = (await page.locator("a.atalho").allInnerTexts()).join(" · ");
  ok(atalhos.includes("Calendário anual") === !escondido && atalhos.includes("Plano do mês"), `${quando}: atalhos do Início`);
  await page.goto(`${BASE}/campanhas/`);
  await page.getByRole("heading", { name: "Campanha do mês" }).first().waitFor({ timeout: 20000 });
  ok(((await page.locator("main").getByText("Construir uma campanha").count()) > 0) === !escondido, `${quando}: botão Construir uma campanha`);
  await page.goto(`${BASE}/conteudo/semana/`);
  await page.getByRole("button", { name: "Lista de gravação" }).waitFor({ timeout: 20000 });
  ok(((await page.getByRole("button", { name: "Montar a minha semana" }).count()) > 0) === !escondido, `${quando}: botão Montar a minha semana`);
  if (escondido) for (const [de, para] of [["/planeje/mes/?m=2027-02", /\/plano-mensal/], ["/planeje/", /\/plano-mensal/], ["/campanha/calendario/", /\/campanhas/], ["/campanha/planejar/", /\/campanhas/], ["/conteudo/montador/", /\/conteudo\/semana/]]) {
    await page.goto(BASE + de);
    await page.waitForURL(para, { timeout: 20000 }).catch(() => null);
    ok(para.test(page.url()), `${de} leva para onde ficou (${page.url().split("/portal")[1]})`);
  }
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("caminho-unico: tudo certo");
