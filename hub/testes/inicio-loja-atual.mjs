// Teste de tela (decisão da Camilla, 23/12/2026): toda loja atual cai no Início padrão, com o "Seu mês" e os blocos,
// com ou sem Diagnóstico liberado. A boas-vindas ("Que bom ter você aqui"), o "Recebemos tudo" (espera do Diagnóstico)
// e o "Rever o passo a passo da entrada" ficam só para a loja nova na fase de entrada.
// Rode com o site servido: node testes/inicio-loja-atual.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const fmt = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(d);
const hoje = fmt(new Date()), ontem = fmt(new Date(Date.now() - 86400000)), mes = hoje.slice(0, 7);
const browser = await chromium.launch();

function loja({ diagnostico, concluida = false, livre = false }) {
  const l = lojaBase({ diagnostico, video: true });
  Object.assign(l.tabelas.portal_entrada[0], { livre, concluida_em: concluida ? "2026-12-23T12:00:00Z" : null, historico: [] });
  l.tabelas.loja_equipe = [{ id: "e1", portal_id: l.portal, nome: "Ana Teste", funcao: "Vendedora", ativo: true, loja: null, apelidos: [] }];
  l.tabelas.loja_area_estado = [{ portal_id: l.portal, area: "gestao", estado: "liberada" }];
  l.tabelas.loja_caixa = ontem.startsWith(mes) ? [{ id: "c1", portal_id: l.portal, loja: null, dia: ontem, faturamento: 4000, vendas: 4, pecas: 8, pagamentos: { pix: 4000 }, vendedoras: [{ pessoa_id: "e1", nome: "Ana", faturamento: 4000, vendas: 4, pecas: 8 }], created_at: new Date().toISOString() }] : [];
  l.tabelas.loja_plano_mes = [{ portal_id: l.portal, mes, status: "ok", dados: { base: 100000, crescimento: 20, metas: { e1: 120000 }, acoes: [], datas: [], semanas: [] } }];
  Object.assign(l.tabelas, { loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_posts: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [], loja_marca_kit: [] });
  return l.tabelas;
}
async function inicio(t) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 2000 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: t });
  await page.goto(`${BASE}/inicio/`);
  await page.waitForTimeout(3500);
  const tx = await page.locator("main").innerText().catch(() => "");
  const r = {
    url: page.url(), tx,
    seuMes: (await page.locator("[data-vendido-mes]").count()) > 0,
    boasVindas: /Que bom ter voc/.test(tx), recebemos: tx.includes("Recebemos tudo"), rever: tx.includes("Rever o passo a passo"),
    saudacao: /(Bom dia|Boa tarde|Boa noite), Ana/.test(tx),
  };
  await page.close();
  return r;
}

const atuais = [
  ["loja atual com a entrada concluída e SEM Diagnóstico liberado (caso Eleganza)", { diagnostico: false, concluida: true }],
  ["loja atual com a entrada concluída e Diagnóstico liberado (Oliva, Schiê)", { diagnostico: true, concluida: true }],
  ["loja atual liberada pela equipe (Pitanga)", { diagnostico: true, livre: true }],
  ["loja atual liberada sem Diagnóstico", { diagnostico: false, livre: true }],
];
for (const [nome, o] of atuais) {
  const r = await inicio(loja(o));
  ok(!r.url.includes("/comece"), `${nome}: abre no Início`);
  ok(r.seuMes, `${nome}: Início padrão com o "Seu mês"`);
  ok(!r.boasVindas && r.saudacao, `${nome}: saudação do dia, sem "Que bom ter você aqui"`);
  ok(!r.recebemos, `${nome}: sem o card "Recebemos tudo"`);
  ok(!r.rever, `${nome}: sem "Rever o passo a passo da entrada"`);
}

// Loja nova na fase de entrada (mandou tudo, Diagnóstico ainda não saiu): continua com a boas-vindas e a espera.
{
  const r = await inicio(loja({ diagnostico: false }));
  ok(r.boasVindas, "loja nova em entrada: \"Que bom ter você aqui\"");
  ok(r.recebemos, "loja nova em entrada: card \"Recebemos tudo\" com o prazo do Diagnóstico");
  ok(!r.seuMes, "loja nova em entrada: o Início fica só com a entrada");
}

await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("inicio-loja-atual: tudo certo");
