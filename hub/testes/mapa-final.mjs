// Teste de tela: MAPA FINAL das áreas da loja (G1, aprovado em 22/12/2026).
// 1) O menu lateral da loja tem as áreas do mapa, nesta ordem, e nada fora dele (Guia das marcas, Envios, Planejador…).
// 2) Os 12 atalhos do Início, na ordem do mapa, cada um com o mesmo destino de um item do menu.
// 3) As abas da área aparecem no topo da página (Caixa: Fechamento, Resultado do mês, Semana e mês).
// 4) Porta única por área: a subida do estoque fica aberta mesmo com Estoque com cadeado; /envios leva a Caixa › Semana e mês.
// 5) Consultoria: Minha consultoria entra antes das Configurações do portal.
// Rode com o site servido: node testes/mapa-final.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();

const ORDEM = ["Caixa", "Conteúdo da semana", "Montador de conteúdo", "Campanha do mês", "Plano do mês", "Calendário anual de Ações estratégicas",
  "Placar dos 90 dias", "Leitura da semana", "Estoque e Compras", "Clientes", "Área da equipe", "Reuniões e combinados", "Mural da loja",
  "Fale com a Camilla", "Club Lojas Magnéticas", "Configurações do portal"];
const ATALHOS = ["Caixa", "Conteúdo da semana", "Montador de conteúdo", "Campanha do mês", "Clientes", "Leitura da semana", "Plano do mês",
  "Placar dos 90 dias", "Calendário anual de Ações estratégicas", "Reuniões e combinados", "Mural da loja", "Fale com a Camilla"];
const FORA = ["Guia das marcas", "Envios da loja", "Calendário de postagens", "Planejador de campanha", "Calendário magnético", "PLANEJE AQUI", "Ações do Mês"];

async function abrir(tipo, extra = {}) {
  const l = lojaBase({ tipo });
  Object.assign(l.tabelas.portais[0], { area_campanhas: true, menu_trancado: ["estoque"], ...extra });
  l.tabelas.loja_equipe = [{ id: "e1", portal_id: l.portal, nome: "Bia Teste", funcao: "Vendedora", loja: null, ativo: true, apelidos: [] }];
  const page = await browser.newPage({ viewport: { width: 1300, height: 2200 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: { ...l.tabelas, hub_config: [{ chave: "plano_mensal", valor: { ligado: true } }] }, rpc: { meu_contrato: () => [], contrato_foco: () => [] } });
  return page;
}
const areasDoMenu = (page) => page.locator("aside.side .nav-area > a.nav-item").allInnerTexts().then((xs) => xs.map((x) => x.trim()));

// 1 e 2) Mentoria: o menu e os atalhos.
{
  const page = await abrir("Mentoria");
  await page.goto(`${BASE}/inicio/`);
  await page.locator("aside.side .nav-area").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  const areas = await areasDoMenu(page);
  ok(JSON.stringify(areas) === JSON.stringify(ORDEM), `o menu da loja tem as áreas do mapa, na ordem (veio: ${areas.join(" · ")})`);
  const menu = await page.locator("aside.side").innerText();
  ok(FORA.every((f) => !menu.includes(f)), "nada fora do mapa no menu (Guia das marcas, Envios, Planejador, Calendário de postagens…)");
  await page.locator("a.atalho").first().waitFor({ timeout: 20000 }).catch(() => null);
  const atalhos = await page.locator("a.atalho").evaluateAll((xs) => xs.map((a) => ({ t: (a.textContent ?? "").trim(), h: a.getAttribute("href") })));
  const nomes = atalhos.map((a) => ATALHOS.find((n) => a.t.startsWith(n)) ?? a.t);
  ok(JSON.stringify(nomes) === JSON.stringify(ATALHOS), `os 12 atalhos na ordem do mapa (veio: ${nomes.join(" · ")})`);
  // Cada atalho = um item do menu (abro as abas de todas as áreas para ler todos os endereços).
  const fechadas = page.locator("aside.side .nav-abrir[aria-expanded='false']");
  for (let n = 0; n < 30 && (await fechadas.count()); n++) await fechadas.first().click();
  const doMenu = await page.locator("aside.side a").evaluateAll((xs) => xs.map((a) => (a.getAttribute("href") ?? "").replace(/\/analises\/portal/, "").replace(/\/$/, "").split(/[?#]/)[0]));
  const soNoAtalho = atalhos.filter((a) => !doMenu.includes((a.h ?? "").replace(/\/analises\/portal/, "").replace(/\/$/, "").split(/[?#]/)[0]));
  ok(soNoAtalho.length === 0, `nenhum atalho existe só no atalho${soNoAtalho.length ? ` (sobrou: ${soNoAtalho.map((a) => a.h).join(", ")})` : ""}`);
  ok(!/Tudo de /.test(atalhos.map((a) => a.t).join(" ")), "o \"Tudo de [mês]\" não é atalho");
  await page.close();
}
// 3) Abas da área no topo da página.
{
  const page = await abrir("Mentoria");
  await page.goto(`${BASE}/gestao/resultado/`);
  await page.locator(".abas-area").waitFor({ timeout: 20000 });
  const abas = await page.locator(".abas-area .chip").allInnerTexts();
  ok(["Fechamento de caixa", "Resultado do mês", "Semana e mês"].every((a) => abas.some((x) => x.includes(a))), `as abas do Caixa aparecem no topo (veio: ${abas.join(" · ")})`);
  ok((await page.locator(".abas-area .chip.escolhido").innerText()).includes("Resultado do mês"), "a aba da página aberta fica marcada");
  await page.close();
}
// 4) Porta única por área: estoque aberto com cadeado na área; /envios leva para Caixa › Semana e mês.
{
  const page = await abrir("Mentoria");
  await page.goto(`${BASE}/estoque-compras/relatorios/`);
  await page.getByRole("heading", { name: "Relatórios de estoque" }).first().waitFor({ timeout: 20000 });
  const txt = await page.locator("main").innerText();
  ok(!/abre em breve/.test(txt), "a subida do estoque fica aberta mesmo com a área de Estoque com cadeado");
  await page.goto(`${BASE}/envios/`);
  await page.waitForURL(/\/gestao\/semana/, { timeout: 20000 }).catch(() => null);
  ok(/\/gestao\/semana/.test(page.url()), "na loja completa, /envios leva a Caixa › Semana e mês");
  await page.close();
}
// 5) Consultoria: Minha consultoria antes das Configurações do portal.
{
  const page = await abrir("Consultoria");
  await page.goto(`${BASE}/inicio/`);
  await page.locator("aside.side .nav-area").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1000);
  const areas = await areasDoMenu(page);
  ok(areas.at(-2) === "Minha consultoria" && areas.at(-1) === "Configurações do portal", `consultoria: Minha consultoria e depois Configurações (veio: ${areas.slice(-3).join(" · ")})`);
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("mapa-final: tudo certo");
