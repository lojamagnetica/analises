// Teste de tela: META ÚNICA. Rode com o site servido: node testes/meta-unica.mjs [porta]
// (cabeçalho do trava-de-loja) (regra geral). Com uma loja marcada no seletor, a página inteira é dela:
// nenhum número, vendedora ou estoque da outra loja aparece, em nenhuma tela; com "as duas", aparece a empresa.
// Cada loja tem marcas únicas: vendedora Anabela + R$ 1.111 + estoque R$ 50.505 (Morena) e
// vendedora Brunilda + R$ 7.777 + estoque R$ 80.808 (Men).
// Rode com o site servido: node testes/trava-de-loja.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const ontem = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(Date.now() - 86400000));
const mes = hoje.slice(0, 7);
const browser = await chromium.launch();
const l = lojaBase({ tipo: "Consultoria" });
const P = l.portal;
l.tabelas.portais[0].lojas = ["Morena", "Men"];
const tabelas = {
  ...l.tabelas,
  loja_equipe: [
    { id: "a", portal_id: P, nome: "Anabela", funcao: "Vendedora", loja: "Morena", ativo: true, apelidos: [] },
    { id: "b", portal_id: P, nome: "Brunilda", funcao: "Vendedora", loja: "Men", ativo: true, apelidos: [] },
  ],
  loja_caixa: [
    { id: "c1", portal_id: P, loja: "Morena", dia: ontem, faturamento: 1111, vendas: 3, pecas: 5, pagamentos: { pix: 1111 }, vendedoras: [{ pessoa_id: "a", nome: "Anabela", faturamento: 1111, vendas: 3, pecas: 5 }], created_at: new Date().toISOString() },
    { id: "c2", portal_id: P, loja: "Men", dia: ontem, faturamento: 7777, vendas: 4, pecas: 6, pagamentos: { pix: 7777 }, vendedoras: [{ pessoa_id: "b", nome: "Brunilda", faturamento: 7777, vendas: 4, pecas: 6 }], created_at: new Date().toISOString() },
  ],
  loja_estoque_foto: [
    { id: "f1", portal_id: P, loja: "Morena", data: ontem, valor_custo: 50505, valor_venda: null, pecas: 100, produtos: 1, arquivo: "f1", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0 },
    { id: "f2", portal_id: P, loja: "Men", data: ontem, valor_custo: 80808, valor_venda: null, pecas: 200, produtos: 1, arquivo: "f2", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0 },
  ],
  loja_plano_mes: [{ id: "pl", portal_id: P, mes, status: "ok", plano_liberado_em: new Date().toISOString(), dados: { base: null, crescimento: 20, canais: [{ canal: "Morena", faixas: [{ valor: 30000 }] }, { canal: "Men", faixas: [{ valor: 60000 }] }], metas: {}, acoes: [], datas: [], semanas: [] } }],
};
tabelas.plano_mensal_itens = [
  { id: "pm1", portal_id: P, mes, frente: "estoque", tipo: "tarefa", texto: "Tarefa da Brunilda", responsavel: null, prazo: null, ordem: 1, status: "aberto", origem: "manual", vindo_do_plano_anterior: false, veio_de: null, bloco_2026: null, decisao_obs: null, feito_em: null, loja: "Men" },
  { id: "pm2", portal_id: P, mes, frente: "estoque", tipo: "tarefa", texto: "Tarefa da Anabela", responsavel: null, prazo: null, ordem: 2, status: "aberto", origem: "manual", vindo_do_plano_anterior: false, veio_de: null, bloco_2026: null, decisao_obs: null, feito_em: null, loja: "Morena" },
];
tabelas.loja_ciclo = [{ portal_id: P, inicio: hoje, semanas: 12, liberado: true, marcos: [], missoes: [], numero_semana: { nome: "", meta: "", valores: {} }, metas_vendedora: [{ pessoa: "Anabela", meta: "R$ 99.999" }], responsavel: "x" }];
// META ÚNICA (interligação): a meta do mês é a do Plano Mensal em todas as telas, por loja. A cópia antiga do Placar
// (R$ 99.999) nunca aparece; a meta da outra loja nunca aparece.
// (No Mural, a meta da SEMANA pode coincidir com outro valor; o teste olha o cabeçalho "META DA LOJA".)
const META = { Morena: "30.000", Men: "60.000" };
for (const loja of ["Morena", "Men"]) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: structuredClone(tabelas) });
  await page.addInitScript(([id, lj]) => { try { localStorage.setItem(`loja-foco:${id}`, lj); } catch {} }, [P, loja]);
  for (const pg of ["/plano-mensal/", "/ciclo/", "/mural/"]) {
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(2500);
    let t = await page.locator("main").innerText().catch(() => "");
    if (pg === "/mural/") t = (t.match(/META DA LOJA[^·]*·[^\n]*/) ?? [""])[0];
    const outra = META[loja === "Morena" ? "Men" : "Morena"];
    ok(t.includes(META[loja]) && !t.includes(outra) && !t.includes("99.999"), `${loja} · ${pg}: meta do Plano Mensal (R$ ${META[loja]}), sem a outra loja nem cópia antiga`);
  }
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("meta-unica: tudo certo");
