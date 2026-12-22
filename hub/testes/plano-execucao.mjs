// Teste de tela: a ação da semana do Plano Mensal chega na Programação da semana e a execução volta para o plano.
// Programação: mostra a ação do plano da semana e liga os posts a ela (loja_posts.plano_item_id).
// Plano Mensal: a semana mostra feito (publicado) × não feito (gravado, programado, por fazer).
// Rode com o site servido: node testes/plano-execucao.mjs [porta]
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
const quinta = fuso(Date.parse(`${segunda}T12:00:00Z`) + 3 * 86400000);
const mes = quinta.slice(0, 7);
const n = Math.min(4, Math.floor((Number(quinta.slice(8)) - 1) / 7) + 1);
const fimMes = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0)).getUTCDate();
const prazo = `${mes}-${String(n === 4 ? fimMes : n * 7).padStart(2, "0")}`;
const browser = await chromium.launch();

function tabelas(ligados) {
  const l = lojaBase({ tipo: "Consultoria" });
  const P = l.portal;
  const item = { id: "it1", portal_id: P, mes, frente: "estoque", tipo: "marco", texto: `Semana ${n} · PARADO: Girar Saias: oferta (categorias: Saias)`, responsavel: null, prazo, ordem: n, status: "aberto", origem: "semana", vindo_do_plano_anterior: false, veio_de: null, bloco_2026: null, decisao_obs: null, feito_em: null, loja: null };
  const post = (id, status) => ({ id, portal_id: P, data: segunda, hora: "19:00", formato: "Reels", objetivo: "Vender", tema: `Post ${id}`, gancho: `Gancho ${id}`, roteiro: "", legenda: "", cta: "", origem: null, status, com_rosto: null, views: null, comentarios: null, mensagens: null, vendas: null, alcance: null, envios: null, salvamentos: null, modelo: null, created_at: new Date().toISOString(), plano_item_id: ligados ? "it1" : null });
  return { P, t: { ...l.tabelas, ...conteudoLiberado(P),
    loja_plano_mes: [{ id: "pl", portal_id: P, mes, status: "enviado", plano_liberado_em: new Date().toISOString(), dados: { base: null, crescimento: 20, canais: [{ canal: "Loja", faixas: [{ valor: 100000 }] }], metas: {}, acoes: [], datas: [], semanas: [], acoes_passadas: [] } }],
    plano_mensal_itens: [item],
    loja_posts: [post("p1", "Publicado"), post("p2", "Gravado")],
    datas_comerciais: [], loja_acoes: [],
  } };
}
const rpc = { meu_contrato: () => [], contrato_foco: () => [], venda_do_mes: () => null, campeoes_por_categoria: () => ({ categorias: [], sem_categoria: { pecas: 0, valor: 0 }, pecas_total: 0 }) };

// 1) Programação da semana: a ação do plano aparece e os posts se ligam a ela.
{
  const { t } = tabelas(false);
  const page = await browser.newPage({ viewport: { width: 1300, height: 2200 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/semana/`);
  await page.getByText("Ação do plano nesta semana").waitFor({ timeout: 20000 });
  const txt = await page.locator("main").innerText();
  ok(/PARADO: Girar Saias: oferta/.test(txt), "a Programação mostra a ação do plano desta semana");
  await page.getByRole("button", { name: /Ligar os 2 posts desta semana/ }).click();
  await page.waitForTimeout(800);
  ok(banco.tabelas.loja_posts.every((p) => p.plano_item_id === "it1"), "os posts da semana ficam ligados à ação do plano");
  await page.close();
}
// 2) Plano Mensal: feito × não feito, vindo dos posts.
{
  const { t } = tabelas(true);
  const page = await browser.newPage({ viewport: { width: 1300, height: 2200 } });
  await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/plano-mensal/?m=${mes}`);
  await page.getByText(/Semana \d · PARADO/).waitFor({ timeout: 20000 });
  const txt = await page.locator("main").innerText();
  ok(/feito: 1 publicado/.test(txt) && /não feito: 1 \(1 gravado\)/.test(txt), "o plano mostra o feito (publicado) e o não feito (gravado)");
  // G2b: o feito vem da execução. Com post por publicar, não dá para marcar à mão e a tela diz quantos faltam.
  ok(await page.getByRole("checkbox", { name: "Marcar como feito" }).first().isDisabled(), "item com posts ligados: o feito não se marca à mão");
  ok(/Faltam 1 post para publicar: fica feito sozinho quando ele for publicado/.test(txt), "a tela diz quantos posts faltam para o item ficar feito");
  await page.close();
}
// 3) G2b: "Montar a minha semana" usa o tipo e as categorias da ação (PARADO · Saias) nos posts sugeridos.
{
  const { t } = tabelas(true);
  t.loja_posts = [];
  const page = await browser.newPage({ viewport: { width: 1300, height: 2200 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/semana/`);
  await page.getByText("Ação do plano nesta semana").waitFor({ timeout: 20000 });
  const botao = page.getByRole("button", { name: "Montar a minha semana" });
  if (await botao.isEnabled()) {
    await botao.click();
    await page.waitForTimeout(1500);
    const novos = banco.tabelas.loja_posts.filter((p) => p.origem !== "complementar" && p.origem !== "acao" && p.origem !== "data");
    ok(novos.length > 0 && novos.every((p) => /^Parado · Saias · /.test(p.tema)), `os posts sugeridos levam a ação da semana (ex.: ${novos[0]?.tema ?? "nenhum"})`);
    ok(novos.every((p) => ["Atrair", "Vender"].includes(p.objetivo)), "PARADO: os posts sugeridos são de Atrair ou Vender");
  } else ok(true, "semana já passou: sem posts novos para sugerir");
  await page.close();
}
// 4) G2b: a Leitura (caixa da equipe no Início) mostra a execução de cada ação da semana do plano.
{
  const { t } = tabelas(true);
  t.perfis = [{ id: "u-eq", nome: "Equipe Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }];
  const page = await browser.newPage({ viewport: { width: 1300, height: 2200 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: t, rpc });
  await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, "p-teste");
  await page.goto(`${BASE}/leitura/`);
  const bloco = page.locator("[data-acoes-plano]");
  await bloco.waitFor({ timeout: 20000 }).catch(() => null);
  const tx = await bloco.innerText().catch(() => "");
  if (!tx && process.env.DEBUG) console.log((await page.locator("main").innerText().catch(() => "")).slice(0, 1500));
  ok(/PARADO: Girar Saias/.test(tx) && /1 de 2 posts publicados/.test(tx), `a Leitura mostra "1 de 2 posts publicados" na ação da semana (veio: ${tx.slice(0, 120) || "nada"})`);
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("plano-execucao: tudo certo");
