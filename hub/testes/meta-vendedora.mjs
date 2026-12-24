// Teste de tela (G2b, item 4): a meta de cada vendedora tem UMA conta (metasDasVendedoras) em Início, Placar, Caixa e
// Mural. Time de teste (nomes fictícios): loja Morena com Iara, Sther e Daiane (meta 0 no plano); loja Men só com a
// Thamy; sem loja, a dona (fora da meta), o marketing e o financeiro (com venda lançada no caixa). Meta da Morena
// R$ 400.000 e da Men R$ 150.000. Meta individual (23/12/2026): vale o valor GRAVADO no plano para cada pessoa
// (Iara R$ 180.000, Sther R$ 200.000, Thamy R$ 150.000), mesmo que a soma não bata com a meta da loja; a tela nunca
// divide a meta da loja sozinha (sem valor gravado = sem meta no plano).
// Rode com o site servido: node testes/meta-vendedora.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const fmt = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(d);
const hoje = fmt(new Date()), ontem = fmt(new Date(Date.now() - 86400000)), mes = hoje.slice(0, 7);
const browser = await chromium.launch();
const l = lojaBase();
const P = l.portal;
l.tabelas.portais[0].lojas = ["Morena", "Men"];
const pessoa = (id, nome, funcao, loja) => ({ id, portal_id: P, nome, funcao, loja, ativo: true, apelidos: [] });
const t = {
  ...l.tabelas,
  loja_equipe: [pessoa("iara", "Iara Teste", "Vendedora · Morena", "Morena"), pessoa("sther", "Sther Teste", "Vendedora · Morena", "Morena"), pessoa("dai", "Daiane Teste", "Vendedora · Morena", "Morena"),
    pessoa("thamy", "Thamy Teste", "Vendedora · Men", "Men"), pessoa("val", "Val Teste", "Dona e gestora", null), pessoa("bia", "Bia Teste", "MKT", null), pessoa("ste", "Stefani Teste", "Caixa e financeiro", null)],
  loja_caixa: [
    { id: "c1", portal_id: P, loja: "Morena", dia: ontem, faturamento: 3000, vendas: 3, pecas: 5, pagamentos: { pix: 3000 }, vendedoras: [{ pessoa_id: "iara", nome: "Iara", faturamento: 1000, vendas: 1, pecas: 2 }, { pessoa_id: "sther", nome: "Sther", faturamento: 1000, vendas: 1, pecas: 2 }, { pessoa_id: "bia", nome: "Bia", faturamento: 1000, vendas: 1, pecas: 1 }], created_at: new Date().toISOString() },
    { id: "c2", portal_id: P, loja: "Men", dia: ontem, faturamento: 2000, vendas: 2, pecas: 3, pagamentos: { pix: 2000 }, vendedoras: [{ pessoa_id: "thamy", nome: "Thamy", faturamento: 1500, vendas: 1, pecas: 2 }, { pessoa_id: "ste", nome: "Stefani", faturamento: 500, vendas: 1, pecas: 1 }], created_at: new Date().toISOString() },
  ],
  loja_plano_mes: [{ id: "pl", portal_id: P, mes, status: "ok", dados: { base: null, crescimento: 20, canais: [{ canal: "Morena", faixas: [{ valor: 400000 }] }, { canal: "Men", faixas: [{ valor: 150000 }] }], metas: { iara: 180000, sther: 200000, thamy: 150000, dai: 0 }, acoes: [], datas: [], semanas: [] } }],
  loja_ciclo: [{ portal_id: P, inicio: hoje, semanas: 12, liberado: true, marcos: [], missoes: [], numero_semana: { nome: "", meta: "", valores: {} }, metas_vendedora: [], ritual: {}, responsavel: "x" }],
  loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_posts: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [],
};
const ESPERADO = { Morena: { Iara: "180.000", Sther: "200.000" }, Men: { Thamy: "150.000" } };
const NUNCA = ["220.000", "75.000", "133.333", "133.300", "275.000", "550.000", "600.000"];
for (const loja of ["Morena", "Men"]) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 2000 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: structuredClone(t) });
  await page.addInitScript((lj) => { try { localStorage.setItem("loja-foco:p-teste", lj); } catch {} }, loja);
  for (const pg of ["/ciclo/", "/gestao/caixa/", "/inicio/"]) {
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(3000);
    const tx = await page.locator("main").innerText().catch(() => "");
    for (const [nome, v] of Object.entries(ESPERADO[loja])) ok(new RegExp(`${nome}[^\\n]*${v.replace(".", "\\.")}|${v.replace(".", "\\.")}[^\\n]*${nome}`).test(tx) || (tx.includes(nome) && tx.includes(v)), `${loja} · ${pg}: ${nome} com meta R$ ${v}`);
    ok(!NUNCA.some((x) => tx.includes(x)), `${loja} · ${pg}: nenhuma meta de vendedora fora da conta única`);
  }
  // Mural: a meta do mês de cada vendedora na folha (coluna META DO MÊS).
  await page.goto(`${BASE}/mural/`);
  await page.waitForTimeout(3000);
  const folha = await page.locator("[data-folha='metas'] table").innerText().catch(() => "");
  for (const [nome, v] of Object.entries(ESPERADO[loja])) ok(new RegExp(`${nome}[\\s\\S]{0,80}${v.replace(".", "\\.")}`).test(folha), `${loja} · /mural/: ${nome} com meta R$ ${v}`);
  // Só a coluna META DO MÊS (a 4ª): a meta da semana é outra conta (o que falta ÷ semanas que restam).
  const mensal = folha.split("\n").slice(1).map((ln) => ln.split("\t")[3] ?? "").join(" ");
  ok(!NUNCA.some((x) => mensal.includes(x)), `${loja} · /mural/: nenhuma meta do mês fora da conta única`);
  await page.close();
}
// Plano sem valor gravado: ninguém recebe a meta da loja dividida (sem meta no plano).
{
  const t2 = structuredClone(t);
  t2.loja_plano_mes[0].dados.metas = {};
  const page = await browser.newPage({ viewport: { width: 1300, height: 2000 } });
  await simular(page, { tabelas: t2 });
  await page.addInitScript(() => { try { localStorage.setItem("loja-foco:p-teste", "Men"); } catch {} });
  for (const pg of ["/ciclo/", "/gestao/caixa/"]) {
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(3000);
    const tx = await page.locator("main").innerText().catch(() => "");
    ok(tx.includes("Thamy") && !/Thamy[^\n]*150\.000/.test(tx), `sem valor gravado · ${pg}: Thamy sem meta dividida`);
  }
  await page.close();
}
// Loja única, meta pela base do ano passado +0% (R$ 75.733 → R$ 75.700) e meta individual gravada (R$ 37.850 cada):
// todas as telas mostram a meta da loja e os dois valores gravados, sem divisão própria.
{
  const t3 = structuredClone(t);
  t3.portais[0].lojas = [];
  t3.loja_equipe = [pessoa("ana", "Ana Teste", "Vendedora", null), pessoa("bea", "Bea Teste", "Vendedora", null), pessoa("rita", "Rita Teste", "Lojista (dona)", null)];
  t3.loja_caixa = [{ id: "c9", portal_id: P, loja: null, dia: ontem, faturamento: 2000, vendas: 4, pecas: 8, pagamentos: { pix: 2000 }, vendedoras: [{ pessoa_id: "ana", nome: "Ana", faturamento: 1000, vendas: 2, pecas: 4 }, { pessoa_id: "bea", nome: "Bea", faturamento: 1000, vendas: 2, pecas: 4 }], created_at: new Date().toISOString() }];
  t3.loja_plano_mes = [{ id: "pl3", portal_id: P, mes, status: "ok", dados: { base: 75733, crescimento: 0, metas: { ana: 37850, bea: 37850 }, acoes: [], datas: [], semanas: [] } }];
  const page = await browser.newPage({ viewport: { width: 1300, height: 2200 } });
  await simular(page, { tabelas: t3 });
  for (const pg of ["/inicio/", "/ciclo/", "/gestao/caixa/", "/mural/"]) {
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(3000);
    const tx = await page.locator("main").innerText().catch(() => "");
    ok(tx.includes("75.700"), `loja única · ${pg}: meta da loja R$ 75.700`);
    ok((tx.match(/37\.850/g) ?? []).length >= 2, `loja única · ${pg}: Ana e Bea com R$ 37.850 gravados`);
    ok(!/sem meta no plano/i.test(tx), `loja única · ${pg}: ninguém sem meta`);
  }
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("meta-vendedora: tudo certo");
