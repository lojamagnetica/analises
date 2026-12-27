// Teste de tela (pedido da Camilla, 27/12/2026): em "Campanhas por mês", o mês sem campanha atualizada fica com cadeado para a
// loja e as datas dele saem dos Avisos; a equipe entra, e só a Camilla abre ou fecha, sem publicar o site.
// Rode com o site servido: node testes/meses-cadeado.mjs [porta] [pasta dos prints]
import { createRequire } from "node:module";
import { aceitarNaTela, conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`, SHOTS = process.argv[3];
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const FECHADOS = ["fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro"];
const slide = (tit) => ({ tipo: "capa", kic: "", tit, pre: "" });
const data = (id, d, nome) => ({ id, data_comemorativa: d, segmento: "Todos", ordem: 1, nome, descricao: nome, referencia_url: null, slides: [slide(nome)], liberado: true });
const janeiro = { id: "j1", segmento: "Todos os nichos", colecao: "Janeiro · Summer Sale", nome: "Feed · Capa", grupo: "", ordem: 1, largura: 1080, altura: 1350, campos: [], liberado: true, categoria: null, objetivo: "desejo", capa: null, origem: "canva", situacao: "aprovado", html: '<div style="width:1080px;height:1350px;background:#fca"></div>' };
const l = lojaBase(), P = l.portal;
Object.assign(l.tabelas.portais[0], { segmentos: ["feminino"], segmento_capa: "feminino" });
Object.assign(l.tabelas.portal_entrada[0], { concluida_em: "2026-12-23T12:00:00Z", historico: [] });
const t = { ...l.tabelas, ...conteudoLiberado(P), loja_marca_kit: [{ portal_id: P, cores: [], identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } } }], loja_montadores: [], loja_posts: [], plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [],
  modelos_design: [janeiro], modelos_carrossel: [], modelos_mes: [], cal_modulos: [],
  modelos_datas: [data("m1", "Dia das Mães", "Mães teste"), data("m2", "Natal", "Natal teste")],
  // Dezembro só fecha depois: até lá continua aberto.
  hub_config: [...(l.tabelas.hub_config ?? []), { chave: "montador_meses_cadeado", valor: { ...Object.fromEntries(FECHADOS.map((m) => [m, "2026-12-27"])), dezembro: "2099-01-01" } }] };
const rpc = { meu_contrato: () => [], contrato_foco: () => [] };
const browser = await chromium.launch();
const mes = (page, m) => page.locator(`[data-secao="campanha:${m}"]`);
async function abrir(rota, viewport, extra = {}) {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e) => { falhas.push(e.message); console.log("erro na página:", e.message); });
  const banco = await simular(page, { tabelas: t, rpc, ...extra }); await aceitarNaTela(page);
  await page.goto(`${BASE}${rota}`);
  return { page, banco };
}
const irAosMeses = async (page) => {
  const aba = page.locator("[data-segmento-aba=feminino]"); await aba.waitFor({ timeout: 20000 });
  if (await aba.getAttribute("aria-selected") !== "true") await aba.click();
  await page.locator("[data-secao=campanhas]").click();
  await mes(page, "janeiro").waitFor({ timeout: 20000 });
};

for (const [nome, v] of [["computador", { width: 1300, height: 1500 }], ["celular", { width: 390, height: 900 }]]) {
  const { page } = await abrir("/conteudo/montador/", v);
  await irAosMeses(page);
  const travados = await page.locator("[data-meses] button:disabled").evaluateAll((x) => x.map((e) => e.dataset.secao.slice(9)));
  ok(JSON.stringify(travados) === JSON.stringify(FECHADOS), `${nome}: fevereiro a novembro com cadeado, janeiro e dezembro abertos (${travados.length})`);
  ok(/Abre quando as campanhas/.test(await mes(page, "maio").innerText()) && !/pasta/.test(await mes(page, "maio").innerText()), `${nome}: o mês fechado diz quando abre`);
  await mes(page, "maio").click({ force: true });
  ok(await page.locator("[data-campanhas]").count() === 0, `${nome}: tocar no mês fechado não abre`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nome}: sem sobra lateral`);
  if (SHOTS) await page.locator("[data-meses]").screenshot({ path: `${SHOTS}/meses-${nome}.png` });
  await mes(page, "janeiro").click();
  ok(await page.getByRole("button", { name: "Abrir a pasta Summer Sale" }).count() === 1 && await page.locator("[data-cadeado-do-mes]").count() === 0, `${nome}: janeiro abre, sem a barra da equipe`);
  await page.close();
}
{
  const { page } = await abrir("/conteudo/avisos/", { width: 1300, height: 1200 });
  await page.getByRole("tab", { name: /Datas comemorativas/ }).click({ timeout: 20000 });
  const txt = await page.locator("main").innerText();
  ok(!/Mães teste/.test(txt) && /Natal teste/.test(txt) && await page.locator("[data-datas-fechadas]").count() === 1, "nos Avisos, a data do mês fechado sai e a de dezembro fica");
  await page.close();
}
{
  t.perfis.push({ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null });
  const { page, banco } = await abrir("/equipe/montador/", { width: 1300, height: 1500 }, { usuario: { id: "u-eq", email: "e@e.com" } });
  await irAosMeses(page);
  ok(await page.locator("[data-meses] button:disabled").count() === 0 && /Com cadeado para as lojas/.test(await mes(page, "maio").innerText()), "a equipe vê o cadeado e entra no mês");
  await mes(page, "maio").click();
  ok(await page.getByRole("button", { name: "Abrir a pasta Dia das Mães" }).count() === 1, "a equipe vê o conteúdo do mês fechado");
  await page.getByRole("button", { name: "Abrir para as lojas" }).click();
  await page.getByText("Maio está aberto para as lojas.").waitFor({ timeout: 10000 });
  const valor = () => banco.tabelas.hub_config.find((c) => c.chave === "montador_meses_cadeado").valor;
  ok(!valor().maio && Object.keys(valor()).length === FECHADOS.length, "abrir um mês não mexe nos outros");
  await page.getByRole("button", { name: "Pôr cadeado" }).click();
  await page.getByText(/Maio está com cadeado/).waitFor({ timeout: 10000 });
  ok(/^\d{4}-\d\d-\d\d$/.test(valor().maio ?? ""), "pôr o cadeado fecha a partir de hoje");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("meses-cadeado: tudo certo");
