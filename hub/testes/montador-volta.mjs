// Teste de tela (Etapa F): Montador de conteúdo ↔ Conteúdo da semana.
// 1) Aberto de um post, o Montador mostra "Montando o post de …" e a biblioteca já vem filtrada pelo objetivo do post
//    (Atrair = novidade e desejo; Conectar = prova; Vender = vender).
// 2) Data = agendamento: a peça com data entra no post como Programado; sem post, vira um post novo Programado
//    na loja em foco, no dia escolhido, e aparece no Conteúdo da semana daquele dia.
// 3) A Marca fica no cabeçalho do Montador e "Marca" sai do menu da loja; o nome é "Montador de conteúdo".
// Rode com o site servido: node testes/montador-volta.mjs [porta]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const fuso = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(t));
const hoje = fuso(Date.now());
const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
const segunda = fuso(Date.parse(`${hoje}T12:00:00Z`) - ((dow + 6) % 7) * 86400000);
const quarta = fuso(Date.parse(`${segunda}T12:00:00Z`) + 2 * 86400000);
const browser = await chromium.launch();

const html = (cor) => `<div style="width:1080px;height:1350px;background:${cor}"><h1 data-campo="t1">Título</h1></div>`;
const design = (id, nome, objetivo) => ({
  id, segmento: "Multimarca feminina", colecao: "Teste", nome, grupo: "Teste", ordem: 1, largura: 1080, altura: 1350,
  campos: [{ chave: "t1", rotulo: "Título", tipo: "texto", valor: "Título" }], liberado: true, categoria: null, objetivo,
  capa: null, origem: "canva", situacao: "aprovado", motivo: null, original: null, html: html(objetivo === "prova" ? "#cfa" : "#fca"),
});
function tabelas() {
  const l = lojaBase();
  const P = l.portal;
  return { P, t: { ...l.tabelas, ...conteudoLiberado(P),
    loja_marca_kit: [{ portal_id: P, identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } } }],
    loja_montadores: [],
    modelos_design: [design("d1", "Depoimento da cliente", "prova"), design("d2", "Look do dia", "desejo"), design("d3", "Peça e preço", "vender")],
    modelos_mes: [], modelos_datas: [],
    loja_posts: [{ id: "p1", portal_id: P, data: quarta, hora: "19:00", formato: "Post", objetivo: "Conectar", tema: "Prova da semana", gancho: "O que a cliente disse", roteiro: "", legenda: "", cta: "", origem: null, status: "Roteiro", com_rosto: null, views: null, comentarios: null, mensagens: null, vendas: null, alcance: null, envios: null, salvamentos: null, modelo: null, created_at: new Date().toISOString(), imagens: [], plano_item_id: null, loja: null }],
    plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [],
  } };
}
const rpc = { meu_contrato: () => [], contrato_foco: () => [] };

// 1) Aberto de um post (Conectar): aviso do post, filtro por "prova" e a peça entra no post como Programado.
{
  const { t } = tabelas();
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/montador/?post=p1`);
  await page.getByText("Montando o post de").waitFor({ timeout: 20000 });
  // A biblioteca carrega depois do aviso do post: espera o filtro "Do post" aparecer.
  await page.getByText(/Do post:/).first().waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Abrir o modelo Depoimento da cliente" }).waitFor({ timeout: 20000 });
  const txt = await page.locator("main").innerText();
  ok(/Montador de conteúdo/.test(txt), "o título é Montador de conteúdo");
  ok(/Editar minha marca/.test(txt), "a Marca está no cabeçalho do Montador");
  if (!/Do post: Conectar \(Prova\)/.test(txt)) console.log((txt.match(/Do post[^\n]*/) ?? ["(sem chip)"])[0]);
  ok(/Do post: Conectar \(Prova\)/.test(txt), "a biblioteca vem filtrada pelo objetivo do post");
  ok(await page.getByRole("button", { name: "Abrir o modelo Depoimento da cliente" }).count() === 1
    && await page.getByRole("button", { name: "Abrir o modelo Look do dia" }).count() === 0, "Conectar mostra só os modelos de prova");
  const menu = await page.locator("nav, aside").first().innerText().catch(() => "");
  ok(!/^\s*Marca\s*$/m.test(menu) && /Montador de conteúdo/.test(menu), "o menu da loja tem o Montador de conteúdo e não tem mais a área Marca");
  await page.getByRole("button", { name: "Abrir o modelo Depoimento da cliente" }).click();
  await page.getByRole("button", { name: "Salvar com data" }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Salvar com data" }).click();
  await page.getByText(/Programado para/).waitFor({ timeout: 20000 });
  const p1 = banco.tabelas.loja_posts.find((p) => p.id === "p1");
  ok(p1.status === "Programado" && p1.imagens.length === 1 && p1.data === quarta, "a peça entrou no post, que ficou Programado no mesmo dia");
  await page.close();
}
// 2) Sem post: sem data não grava; com data vira post novo Programado e aparece no Conteúdo da semana daquele dia.
{
  const { t } = tabelas();
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-secao=unica]").click({ timeout: 20000 });
  await page.getByRole("button", { name: "Abrir o modelo Peça e preço" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Abrir o modelo Peça e preço" }).click();
  await page.getByRole("button", { name: "Salvar com data" }).waitFor({ timeout: 15000 });
  ok(await page.getByRole("button", { name: "Só baixar (sem data)" }).count() === 1, "sem data, dá para só baixar");
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Salvar com data" }).click();
  await page.getByText(/Coloque a data da postagem/).waitFor({ timeout: 15000 });
  ok(banco.tabelas.loja_posts.length === 1, "sem data a peça não entra na semana");
  await page.locator('input[type="date"]').fill(quarta);
  await page.locator('input[type="time"]').fill("18:30");
  await page.getByRole("button", { name: "Salvar com data" }).click();
  await page.getByText(/Programado para/).waitFor({ timeout: 20000 });
  const novo = banco.tabelas.loja_posts.find((p) => p.id !== "p1");
  ok(!!novo && novo.status === "Programado" && novo.data === quarta && novo.hora === "18:30" && novo.objetivo === "Vender" && novo.origem === "montador" && (novo.imagens ?? []).length === 1,
    "com data vira post novo Programado, no dia e hora escolhidos, com o objetivo Vender");
  await page.goto(`${BASE}/conteudo/semana/`);
  await page.waitForTimeout(6000);
  const sem = await page.locator("main").innerText();
  if (!/Peça e preço/.test(sem)) console.log(sem.slice(0, 1500));
  ok(/Peça e preço/.test(sem), "a peça aparece no Conteúdo da semana daquele dia");
  ok(await page.getByRole("link", { name: "Montar no Montador" }).count() >= 1, "o Conteúdo da semana abre o Montador a partir do post");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("montador-volta: tudo certo");
