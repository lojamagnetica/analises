// Teste de tela: G2a, números únicos. Rode com o site servido: node testes/numeros-unicos.mjs [porta]
// (1) META ÚNICA: a meta do Plano do mês, por loja, aparece igual em Início, Plano do mês, Placar, Mural, Caixa,
//     Resultado e Calculadora de metas, e muda junto quando o plano muda. (A Reunião mensal lê a mesma metaDoPlano;
//     a tela depende do método de pessoas do banco e fica fora deste teste.)
// (2) VENDA ÚNICA: sem caixa no mês, a venda vem da fonte única (venda_do_mes: relatório de vendas) e aparece igual
//     (com a origem escrita) no Início, no Plano do mês, no Mural e no Resultado.
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const fmt = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(d);
const hoje = fmt(new Date());
const ontem = fmt(new Date(Date.now() - 86400000));
const mes = hoje.slice(0, 7);
const browser = await chromium.launch();

function cenario({ metaMorena = 30000, comCaixa = true } = {}) {
  const l = lojaBase({ tipo: "Mentoria" });
  const P = l.portal;
  l.tabelas.portais[0].lojas = ["Morena", "Men"];
  const t = {
    ...l.tabelas,
    loja_equipe: [
      { id: "a", portal_id: P, nome: "Anabela", funcao: "Vendedora", loja: "Morena", ativo: true, apelidos: [] },
      { id: "b", portal_id: P, nome: "Brunilda", funcao: "Vendedora", loja: "Men", ativo: true, apelidos: [] },
    ],
    loja_caixa: comCaixa ? [
      { id: "c1", portal_id: P, loja: "Morena", dia: ontem, faturamento: 1111, vendas: 3, pecas: 5, pagamentos: { pix: 1111 }, vendedoras: [{ pessoa_id: "a", nome: "Anabela", faturamento: 1111, vendas: 3, pecas: 5 }], created_at: new Date().toISOString() },
      { id: "c2", portal_id: P, loja: "Men", dia: ontem, faturamento: 7777, vendas: 4, pecas: 6, pagamentos: { pix: 7777 }, vendedoras: [{ pessoa_id: "b", nome: "Brunilda", faturamento: 7777, vendas: 4, pecas: 6 }], created_at: new Date().toISOString() },
    ] : [],
    // Relatório de vendas por produto do mês (sem caixa, é ele que vale).
    loja_itens_vendidos: comCaixa ? [] : [
      { id: "i1", portal_id: P, loja: "Morena", dia: ontem, produto: "Vestido", codigo: "V1", quantidade: 2, valor: 4321, categoria: "Vestidos" },
      { id: "i2", portal_id: P, loja: "Men", dia: ontem, produto: "Camisa", codigo: "C1", quantidade: 2, valor: 8642, categoria: "Camisas" },
    ],
    loja_plano_mes: [{ id: "pl", portal_id: P, mes, status: "ok", plano_liberado_em: new Date().toISOString(), dados: { base: null, crescimento: 20, canais: [{ canal: "Morena", faixas: [{ valor: metaMorena }] }, { canal: "Men", faixas: [{ valor: 60000 }] }], metas: {}, acoes: [], datas: [], semanas: [] } }],
    loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_posts: [], loja_crediario_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [],
    loja_ciclo: [{ portal_id: P, inicio: hoje, semanas: 12, liberado: true, marcos: [], missoes: [], numero_semana: { nome: "", meta: "", valores: {} }, metas_vendedora: [{ pessoa: "Anabela", meta: "R$ 99.999" }], ritual: {}, responsavel: "x" }],
  };
  return { P, t };
}
// venda_do_mes do banco (0326): caixa → relatório de vendas por produto → declarado.
const rpc = {
  venda_do_mes: ({ p_mes, p_loja }, banco) => {
    const dentro = (x) => x.dia.startsWith(p_mes) && (!p_loja || x.loja === p_loja);
    const cx = (banco.tabelas.loja_caixa ?? []).filter(dentro).reduce((s, x) => s + Number(x.faturamento), 0);
    if (cx > 0) return { valor: cx, fonte: "caixa", rotulo: "Fechamento de caixa" };
    const it = (banco.tabelas.loja_itens_vendidos ?? []).filter(dentro).reduce((s, x) => s + Number(x.valor), 0);
    if (it > 0) return { valor: it, fonte: "relatorio", rotulo: "Relatório de vendas por produto" };
    return null;
  },
};
async function abrir(t, loja) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1800 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: structuredClone(t), rpc });
  await page.addInitScript(([lj]) => { try { for (const k of Object.keys(localStorage)) if (k.startsWith("loja-foco:")) localStorage.removeItem(k); localStorage.setItem("loja-foco:p-teste", lj); } catch {} }, [loja]);
  return page;
}
const textoDa = async (page, pg) => {
  await page.goto(`${BASE}${pg}`);
  await page.waitForTimeout(2500);
  const t = await page.locator("main").innerText().catch(() => "");
  const vals = await page.locator("main input").evaluateAll((xs) => xs.map((x) => x.value).join(" ")).catch(() => "");
  return `${t}\n${vals}`;
};
const br = (n) => n.toLocaleString("pt-BR");
const brSemPonto = (n) => String(n);

// (1) Meta única em todas as telas, por loja; e muda junto quando o plano muda.
for (const metaMorena of [30000, 35000]) {
  const { t } = cenario({ metaMorena });
  const META = { Morena: metaMorena, Men: 60000 };
  for (const loja of ["Morena", "Men"]) {
    const page = await abrir(t, loja);
    const outra = META[loja === "Morena" ? "Men" : "Morena"];
    for (const pg of ["/inicio/", "/plano-mensal/", "/ciclo/", "/mural/", "/gestao/caixa/", "/gestao/resultado/", "/metas/"]) {
      let tx = await textoDa(page, pg);
      if (pg === "/mural/") tx = (tx.match(/META DA LOJA[^·]*·[^\n]*/) ?? [""])[0];
      const tem = tx.includes(br(META[loja])) || tx.includes(brSemPonto(META[loja]));
      if (process.env.DEBUG && !(tem && !tx.includes(br(outra)))) console.log(tx.slice(0, 1500));
      ok(tem && !tx.includes(br(outra)) && !tx.includes("99.999"), `meta ${br(metaMorena)} · ${loja} · ${pg}: meta do Plano do mês (R$ ${br(META[loja])}), sem a outra loja nem cópia`);
    }
    await page.close();
  }
}

// (2) Venda única sem caixa: o relatório de vendas do mês, com a origem escrita, igual em todas as telas.
{
  const { t } = cenario({ comCaixa: false });
  const VENDA = { Morena: 4321, Men: 8642 };
  for (const loja of ["Morena", "Men"]) {
    const page = await abrir(t, loja);
    for (const pg of ["/inicio/", "/plano-mensal/", "/mural/", "/gestao/resultado/"]) {
      let tx = await textoDa(page, pg);
      if (pg === "/mural/") tx = (tx.match(/VENDIDO NO MÊS[^\n]*/) ?? [""])[0];
      const outra = VENDA[loja === "Morena" ? "Men" : "Morena"];
      ok(tx.includes(br(VENDA[loja])) && !tx.includes(br(outra)), `sem caixa · ${loja} · ${pg}: venda do mês pela fonte única (R$ ${br(VENDA[loja])})`);
      if (pg !== "/mural/") ok(/Relatório de vendas/i.test(tx), `sem caixa · ${loja} · ${pg}: a origem da venda está escrita`);
    }
    await page.close();
  }
}
// (3) Parados: a mesma foto e a mesma conta no Estoque, no Início (as categorias que mais seguram dinheiro) e no
//     Diagnóstico (Parados de hoje, embaixo do texto da análise).
{
  const { P, t } = cenario({});
  const dias = (n) => fmt(new Date(Date.now() - n * 86400000));
  t.loja_estoque_foto = [{ id: "f1", portal_id: P, loja: "Morena", data: ontem, criado_em: new Date().toISOString(), valor_custo: 1500, valor_venda: 3000, pecas: 15, produtos: 3, arquivo: "f1", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0 }];
  t.loja_estoque_posicao = [
    { foto_id: "f1", produto: "Vestido Lírio", codigo: "V9", quantidade: 8, custo: 100, venda: 200, ultima_entrada: dias(120), categoria: "Vestidos" },
    { foto_id: "f1", produto: "Saia Flor", codigo: "S9", quantidade: 2, custo: 100, venda: 200, ultima_entrada: dias(90), categoria: "Saias" },
    { foto_id: "f1", produto: "Camisa Lisa", codigo: "C9", quantidade: 5, custo: 100, venda: 200, ultima_entrada: dias(30), categoria: "Camisas" },
  ];
  t.loja_itens_vendidos = [
    { id: "v1", portal_id: P, loja: "Morena", dia: dias(70), produto: "Camisa Lisa", codigo: "C9", quantidade: 1, valor: 1, categoria: "Camisas" },
    { id: "v2", portal_id: P, loja: "Morena", dia: dias(5), produto: "Camisa Lisa", codigo: "C9", quantidade: 1, valor: 1, categoria: "Camisas" },
  ];
  t.loja_diagnostico = [{ id: "d1", portal_id: P, loja: "Morena", status: "liberada", liberada_em: dias(40), updated_at: dias(40), dados: {} }];
  const page = await abrir(t, "Morena");
  const est = await textoDa(page, "/estoque/");
  ok(/Vestidos/.test(est) && /Saias/.test(est), "Estoque: parados por categoria (Vestidos, Saias)");
  const ini = await textoDa(page, "/inicio/");
  if (process.env.DEBUG) console.log((ini.match(/[^\n]*(parad|Estoque)[^\n]*/gi) ?? []).join("\n"));
  ok(/Vestidos \(R\$\s800, 120 dias\)/.test(ini) && /Saias \(R\$\s200, 90 dias\)/.test(ini) && !/Camisas \(R\$/.test(ini), "Início: as categorias paradas com o tempo parado, pela mesma conta");
  await page.goto(`${BASE}/painel/`);
  const bloco = page.locator("[data-parados-de-hoje]");
  await bloco.waitFor({ timeout: 15000 }).catch(() => null);
  const diag = await bloco.innerText().catch(() => "");
  if (process.env.DEBUG && !diag) console.log((await page.locator("main").innerText()).slice(0, 1200));
  ok(/Vestidos/.test(diag) && /Saias/.test(diag) && !/Camisas/.test(diag) && /800/.test(diag), "Diagnóstico: Parados de hoje com as mesmas categorias e valores");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("numeros-unicos: tudo certo");
