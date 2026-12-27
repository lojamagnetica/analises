// Teste de tela (pedido da Camilla, 27/12/2026): a legenda sobe junto com a peça do Montador.
// 1) Carrossel: abre com a legenda sugerida, a loja muda, fecha, continua de onde parou e salva com data: vai para o post
//    e aparece no Conteúdo da semana. 2) Imagem única: sem mexer, vai a sugerida; story não pede legenda.
// 3) Post que já tem legenda: vale a dele. 4) A equipe salva o texto como sugestão do modelo; a loja não vê esse botão.
// Rode com o site servido: node testes/montador-legenda.mjs [porta]
import { createRequire } from "node:module";
import { aceitarNaTela, conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const amanha = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(Date.now());
const browser = await chromium.launch();
const design = (id, nome, extra = {}) => ({
  id, segmento: "Multimarca feminina", colecao: "Teste", nome, grupo: "Teste", ordem: 1, largura: 1080, altura: 1350, categoria: null, objetivo: "desejo", capa: null, origem: "canva",
  campos: [{ chave: "t1", rotulo: "Título", tipo: "texto", valor: nome }], situacao: "aprovado", liberado: true, motivo: null, original: null, ajustes: {}, fotos_modelo: {}, legenda: "",
  html: `<div style="width:1080px;height:${extra.altura ?? 1350}px;background:#fca"><h1 data-campo="t1">Título</h1></div>`, ...extra,
});
const post = (P, extra) => ({ portal_id: P, data: amanha, hora: "19:00", formato: "Carrossel", objetivo: "Atrair", tema: "Tema", gancho: "", roteiro: "", legenda: "", cta: "", origem: null, status: "Roteiro", com_rosto: null, modelo: null, created_at: new Date().toISOString(), imagens: [], plano_item_id: null, loja: null, ...extra });
function base() {
  const l = lojaBase(), P = l.portal;
  Object.assign(l.tabelas.portais[0], { segmentos: ["feminino"], segmento_capa: "feminino" });
  return { P, t: { ...l.tabelas, ...conteudoLiberado(P),
    loja_marca_kit: [{ portal_id: P, cores: [], identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } } }],
    loja_montadores: [], plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [], modelos_datas: [], modelos_mes: [],
    modelos_design: [design("a1", "Capa"), design("a2", "Fim"), design("a3", "Look do dia", { legenda: "Legenda do look." }), design("a4", "Story do dia", { altura: 1920 }), design("a5", "Sem legenda", { objetivo: "vender" }), design("a6", "Reels · Capa", { altura: 1920, legenda: "Legenda do Reels." })],
    modelos_carrossel: [{ id: "k1", nome: "Abertura", colecao: "Teste", fonte: "design", pecas: ["a1", "a2"], situacao: "aprovado", motivo: null, ordem: 1, revisado_por: null, revisado_em: null, textos: {}, fotos: {}, legenda: "Legenda da abertura." }],
    loja_posts: [post(P, { id: "p1", legenda: "A legenda que já estava no post." })],
  } };
}
const rpc = { meu_contrato: () => [], contrato_foco: () => [] };
const campo = (page) => page.locator("[data-legenda-do-post] textarea");
const abrirCarrossel = async (page, busca = "") => {
  await page.goto(`${BASE}/conteudo/montador/${busca}`);
  await page.locator("[data-secao=colecoes]").click({ timeout: 30000 });
  const pasta = page.getByRole("button", { name: /Abrir a coleção Teste/ });
  await page.locator("[data-carrossel-capa=k1]").or(pasta).first().waitFor();
  if (await pasta.count()) await pasta.first().click();
  await page.locator("[data-carrossel-capa=k1]").click();
  await campo(page).waitFor();
  await page.waitForTimeout(700);
};
const abrirUnica = async (page, nome) => {
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-secao=unica]").click({ timeout: 30000 });
  await page.getByRole("button", { name: `Abrir o modelo ${nome}` }).click();
  await page.getByRole("button", { name: "Salvar com data" }).waitFor();
  await page.waitForTimeout(900);
};

async function carrossel() {
  const { t } = base();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on("pageerror", (e) => ok(false, `erro na página: ${e.message}`));
  const banco = await simular(page, { tabelas: t, rpc });
  await abrirCarrossel(page);
  ok(await campo(page).inputValue() === "Legenda da abertura.", "o carrossel abre com a legenda sugerida dele");
  ok(await page.getByRole("button", { name: "Salvar como sugestão do modelo" }).count() === 0, "a loja não vê o botão da equipe");
  await campo(page).fill("Do meu jeito.\n\nCom duas linhas.");
  await page.locator("[data-rascunho]").waitFor();
  await page.waitForTimeout(900);
  await abrirCarrossel(page);
  ok(await campo(page).inputValue() === "Do meu jeito.\n\nCom duas linhas.", "fechou no meio: a legenda continua de onde parou");
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no celular a tela não passa da largura");
  await page.getByRole("button", { name: "Usar a legenda sugerida" }).click();
  ok(await campo(page).inputValue() === "Legenda da abertura.", "dá para voltar à sugerida");
  await page.getByRole("button", { name: "Escrever do zero" }).click();
  ok(await campo(page).inputValue() === "", "dá para escrever do zero");
  await campo(page).fill("a".repeat(2201));
  await page.locator("[data-passo=postar] input[type=date]").fill(amanha);
  await page.getByRole("button", { name: "Salvar o carrossel com data" }).click();
  await page.getByText(/Encurte o texto/).waitFor({ timeout: 20000 });
  ok(banco.tabelas.loja_posts.length === 1, "acima do limite do Instagram não salva");
  await campo(page).fill("Do meu jeito.\n\nCom duas linhas.");
  await page.getByRole("button", { name: "Salvar o carrossel com data" }).click();
  await page.getByText(/Programado para/).waitFor({ timeout: 25000 });
  const novo = banco.tabelas.loja_posts.find((p) => p.id !== "p1");
  ok(novo?.legenda === "Do meu jeito.\n\nCom duas linhas." && novo.imagens.length === 2 && novo.status === "Programado", "o post sobe Programado, com as 2 telas e a legenda da loja");
  await page.goto(`${BASE}/conteudo/semana/`);
  await page.locator("[data-legenda-no-cartao]", { hasText: "Do meu jeito." }).first().waitFor({ timeout: 20000 });
  ok(true, "a legenda aparece no Conteúdo da semana");
  await page.goto(`${BASE}/conteudo/post/?id=${novo.id}`);
  await page.getByRole("button", { name: "Copiar legenda" }).waitFor({ timeout: 20000 });
  ok(/Com duas linhas\./.test(await page.locator("main").innerText()), "e em Pronto para postar, com o copiar");
  await page.close();
}
async function unica() {
  const { t } = base();
  const page = await browser.newPage({ viewport: { width: 1300, height: 1600 } });
  page.on("pageerror", (e) => ok(false, `erro na página: ${e.message}`));
  const banco = await simular(page, { tabelas: t, rpc });
  const salvar = async () => {
    const antes = new Set(banco.tabelas.loja_posts.map((p) => p.id));
    await page.locator(".agenda-peca input[type=date]").fill(amanha);
    await page.getByRole("button", { name: "Salvar com data" }).click();
    await page.getByText(/Programado para/).waitFor({ timeout: 20000 });
    return banco.tabelas.loja_posts.find((p) => !antes.has(p.id));
  };
  await abrirUnica(page, "Look do dia");
  ok((await salvar()).legenda === "Legenda do look.", "imagem única sem mexer: sobe com a sugerida");
  await abrirUnica(page, "Sem legenda");
  ok(/Essa peça está na loja/.test(await campo(page).inputValue()), "modelo novo, sem legenda própria, abre com a do objetivo");
  await abrirUnica(page, "Story do dia");
  ok(await campo(page).count() === 0, "story não pede legenda");
  const s = await salvar();
  ok(s.formato === "Stories" && s.legenda === "", "story sobe como Stories, sem legenda");
  await abrirUnica(page, "Reels · Capa");
  const r = await salvar();
  ok(r.formato === "Reels" && r.legenda === "Legenda do Reels.", "capa de Reels sobe como Reels, com a legenda");
  await abrirCarrossel(page, "?post=p1");
  ok(await campo(page).inputValue() === "A legenda que já estava no post.", "post que já tem legenda: vale a dele");
  await page.getByRole("button", { name: "Salvar o carrossel com data" }).click();
  await page.getByText(/Programado para/).waitFor({ timeout: 25000 });
  ok(banco.tabelas.loja_posts.find((p) => p.id === "p1").legenda === "A legenda que já estava no post.", "e ela continua lá depois de salvar");
  await page.close();
}
async function equipe() {
  const { t } = base();
  t.perfis.push({ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null });
  const page = await browser.newPage({ viewport: { width: 1300, height: 1600 } });
  page.on("pageerror", (e) => ok(false, `erro na página: ${e.message}`));
  await simular(page, { tabelas: t, rpc, usuario: { id: "u-eq", email: "e@e.com" } });
  await aceitarNaTela(page);
  await page.goto(`${BASE}/equipe/montador/`);
  await page.locator("[data-secao=unica]").click({ timeout: 30000 });
  await page.getByRole("button", { name: "Abrir o modelo Look do dia" }).click();
  await campo(page).fill("Sugestão nova.");
  await page.getByRole("button", { name: "Salvar como sugestão do modelo" }).click();
  await page.getByText("Legenda sugerida salva no modelo.").waitFor({ timeout: 15000 });
  ok(t.modelos_design.find((d) => d.id === "a3").legenda === "Sugestão nova.", "a equipe muda a legenda sugerida do modelo");
  await page.close();
}
const r = await Promise.allSettled([carrossel(), unica(), equipe()]);
for (const x of r) if (x.status === "rejected") ok(false, String(x.reason).slice(0, 700));
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("montador-legenda: tudo certo");
