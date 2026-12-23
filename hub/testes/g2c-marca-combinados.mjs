// Teste de tela (G2c): o kit da marca alimenta a Bio e o Mural; combinados no Mural (só os da parede) e na reunião
// de origem; excluir pelo registro; "Seu mês" do Início com o vendido e o que falta (igual ao Placar).
// Rode com o site servido: node testes/g2c-marca-combinados.mjs [porta]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const fmt = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(d);
const hoje = fmt(new Date()), ontem = fmt(new Date(Date.now() - 86400000)), mes = hoje.slice(0, 7);
const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
const sabado = fmt(new Date(Date.parse(`${hoje}T12:00:00Z`) + (dow === 0 ? 6 : 6 - dow) * 86400000));
const browser = await chromium.launch();
const LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const rgb = (h) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`;
function base(cores, extra = {}) {
  const l = lojaBase();
  const P = l.portal;
  return { P, t: { ...l.tabelas, ...conteudoLiberado(P),
    loja_equipe: [{ id: "a", portal_id: P, nome: "Ana Teste", funcao: "Vendedora", ativo: true, loja: null, apelidos: [] }],
    loja_marca_kit: [{ portal_id: P, identidade: { cores, logo_img: LOGO }, cores: [] }],
    bio_paginas: [{ id: "bio1", portal_id: P, slug: "loja-teste", publicada: false, perfil: { nome: "Loja Teste", arroba: "lojateste", frase: "Oi", foto: null }, blocos: [], aparencia: { modelo: "areia", botao: "redondo" } }],
    loja_mural: [], loja_rotina: [], loja_planner: [], loja_clientes: [], loja_posts: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], loja_leituras: [], loja_fontes: [],
    ...extra } };
}
// 1) O kit muda, a Bio e o Mural mudam juntos.
for (const destaque of ["#8A3B12", "#1F4E3D"]) {
  const cores = { fundo: "#F1E9DD", apoio: "#C9B79C", destaque, texto: "#2A1A12" };
  const { t } = base(cores);
  const page = await browser.newPage({ viewport: { width: 1300, height: 1800 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: t });
  await page.goto(`${BASE}/conteudo/bio/`);
  await page.locator("[data-logo-da-marca]").first().waitFor({ timeout: 20000 }).catch(() => null);
  ok(await page.locator("[data-logo-da-marca]").count() > 0, `Bio (${destaque}): a logo do kit aparece na página`);
  const fundoBio = await page.locator(".bio-celular > div").first().evaluate((e) => getComputedStyle(e).backgroundColor).catch(() => "");
  ok(fundoBio === rgb(cores.fundo), `Bio (${destaque}): o fundo é a cor de fundo do kit (veio ${fundoBio})`);
  await page.goto(`${BASE}/mural/`);
  await page.locator(".mu-m2-topo").first().waitFor({ timeout: 20000 }).catch(() => null);
  const faixa = await page.locator(".mu-m2-topo").first().evaluate((e) => getComputedStyle(e).backgroundColor).catch(() => "");
  ok(faixa === rgb(destaque), `Mural (${destaque}): a faixa da folha é o destaque do kit (veio ${faixa})`);
  ok(await page.locator(`img.mu-simb[src^="data:image/png"]`).count() > 0, `Mural (${destaque}): o símbolo é a logo do kit`);
  await page.close();
}
// 2) Combinados: no Mural só os da parede; o seletor mostra os da semana; na reunião de origem, os dela.
{
  const P = "p-teste";
  const { t } = base({ fundo: "#F1E9DD", apoio: "#C9B79C", destaque: "#8A3B12", texto: "#2A1A12" }, {
    loja_combinados: [
      { id: "c1", portal_id: P, texto: "Vitrine nova com o time", quem: "loja", prazo: sabado, status: "aberto", no_mural: true, vinculo_origem: "reuniao", vinculo_id: "r1", origem: "reuniao" },
      { id: "c2", portal_id: P, texto: "Conversa da dona com a Camilla", quem: "loja", prazo: sabado, status: "aberto", no_mural: false, vinculo_origem: null, vinculo_id: null, origem: "reuniao" },
      { id: "c3", portal_id: P, texto: "Item excluído", quem: "loja", prazo: sabado, status: "excluido", no_mural: true, vinculo_origem: "reuniao", vinculo_id: "r1", origem: "reuniao" },
    ],
    reunioes: [{ id: "r1", portal_id: P, titulo: "Reunião de teste", data: `${ontem}T15:00:00-03:00`, selecionar: "Realizado", gravacao_url: null, ata: "Resumo", meet_url: null }],
  });
  const page = await browser.newPage({ viewport: { width: 1300, height: 1800 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc: { combinado_no_mural: ({ p_id, p_sim }, b) => { b.tabelas.loja_combinados.find((c) => c.id === p_id).no_mural = p_sim; return p_sim; } } });
  await page.goto(`${BASE}/mural/`);
  const bloco = page.locator("[data-combinados-do-mural]");
  await bloco.waitFor({ timeout: 20000 });
  const parede = await bloco.locator("ul").innerText().catch(() => "");
  ok(parede.includes("Vitrine nova com o time") && !parede.includes("Conversa da dona") && !parede.includes("Item excluído"), "Mural: na parede só o combinado marcado para o time");
  await bloco.locator("summary").click();
  await bloco.getByRole("button", { name: "Pôr na parede do time" }).click();
  await page.waitForTimeout(800);
  ok(banco.tabelas.loja_combinados.find((c) => c.id === "c2").no_mural === true, "Mural: a dona põe um combinado na parede pela mesma linha do combinado");
  await page.goto(`${BASE}/reunioes/`);
  const daReuniao = page.locator("[data-combinados-da-reuniao]");
  await daReuniao.waitFor({ timeout: 20000 }).catch(() => null);
  const tx = await daReuniao.innerText().catch(() => "");
  ok(tx.includes("Vitrine nova com o time") && !tx.includes("Item excluído"), "Reuniões: a reunião mostra os combinados que saíram dela (sem o excluído)");
  await page.close();
}
// 3) "Seu mês": vendido até hoje e quanto falta (a mesma conta do Placar); sem meta, só o vendido.
for (const comMeta of [true, false]) {
  const l = lojaBase();
  const P = l.portal;
  const t = { ...l.tabelas, loja_equipe: [{ id: "a", portal_id: P, nome: "Ana Teste", funcao: "Vendedora", ativo: true, loja: null, apelidos: [] }],
    loja_caixa: [{ id: "x1", portal_id: P, loja: null, dia: ontem, faturamento: 60296, vendas: 30, pecas: 60, pagamentos: { pix: 60296 }, vendedoras: [{ pessoa_id: "a", nome: "Ana", faturamento: 60296, vendas: 30, pecas: 60 }], created_at: new Date().toISOString() }],
    loja_plano_mes: comMeta ? [{ id: "pl", portal_id: P, mes, status: "ok", dados: { base: null, canais: [{ canal: "Loja", faixas: [{ valor: 120000 }] }], metas: {}, acoes: [], datas: [], semanas: [] } }] : [],
    loja_ciclo: [{ portal_id: P, inicio: hoje, semanas: 12, liberado: true, marcos: [], missoes: [], numero_semana: { nome: "", meta: "", valores: {} }, metas_vendedora: [], ritual: {}, responsavel: "x" }],
    loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_posts: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [] };
  const page = await browser.newPage({ viewport: { width: 1300, height: 1800 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: t });
  await page.goto(`${BASE}/inicio/`);
  const v = page.locator("[data-vendido-mes]");
  await v.waitFor({ timeout: 20000 }).catch(() => null);
  const vendido = await v.innerText().catch(() => "");
  const falta = await page.locator("[data-falta-mes]").innerText().catch(() => "");
  ok(/60\.296/.test(vendido) && /vendidos até hoje/.test(vendido), `${comMeta ? "com meta" : "sem meta"} · Início: "R$ 60.296 vendidos até hoje" em destaque (veio: ${vendido || "nada"})`);
  if (comMeta) {
    ok(/Faltam R\$\s59\.704/.test(falta), `com meta · Início: "Faltam R$ 59.704" (veio: ${falta || "nada"})`);
    await page.goto(`${BASE}/ciclo/`);
    await page.waitForTimeout(2500);
    ok((await page.locator("main").innerText()).includes("120.000"), "com meta · o Placar tem a mesma meta (R$ 120.000), então vendido + falta batem");
  } else ok(!falta, "sem meta · Início: o \"Faltam\" some");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("g2c-marca-combinados: tudo certo");
