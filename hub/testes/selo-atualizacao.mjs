// Teste de tela: selo "⟳ Em atualização" (portal_em_atualizacao). Ligado pela equipe por superfície, aparece nas
// três visões (cada loja e as lojas juntas) sem esconder o dado; o ligado só para uma loja aparece na visão dela e
// na das lojas juntas; desligado, some. A página da equipe lista tudo o que está marcado num lugar só.
// Rode com o site servido: node testes/selo-atualizacao.mjs [porta] [pasta-dos-prints]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINTS = process.argv[3] ?? "/tmp/selos";
mkdirSync(PRINTS, { recursive: true });
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const ontem = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(Date.now() - 86400000));
const mes = hoje.slice(0, 7);
const l = lojaBase({ tipo: "Consultoria" });
const P = l.portal;
l.tabelas.portais[0].lojas = ["Morena", "Men"];
const vend = (id, nome, loja) => ({ id, portal_id: P, nome, funcao: "Vendedora", loja, ativo: true, apelidos: [] });
const linha = (id, nome, v) => ({ pessoa_id: id, nome, faturamento: v, vendas: 2, pecas: 3 });
const marca = (superficie, loja = "") => ({ portal_id: P, superficie, loja, ligado: true, nota: null, ligado_em: new Date().toISOString() });
const SUPS = ["campeoes_ranking", "saudacao", "metas_vendedoras", "mural", "paginas_vendedoras", "estoque_parados", "caixa_boletos"];
const tabelas = {
  ...l.tabelas,
  loja_equipe: [vend("a", "Anabela", "Morena"), vend("a2", "Cecília", "Morena"), vend("b", "Brunilda", "Men"), vend("b2", "Dalva", "Men")],
  loja_caixa: [
    { id: "c1", portal_id: P, loja: "Morena", dia: ontem, faturamento: 1111, vendas: 4, pecas: 6, pagamentos: { pix: 1111 }, vendedoras: [linha("a", "Anabela", 700), linha("a2", "Cecília", 411)], created_at: new Date().toISOString() },
    { id: "c2", portal_id: P, loja: "Men", dia: ontem, faturamento: 7777, vendas: 4, pecas: 6, pagamentos: { pix: 7777 }, vendedoras: [linha("b", "Brunilda", 5000), linha("b2", "Dalva", 2777)], created_at: new Date().toISOString() },
  ],
  loja_estoque_foto: [
    { id: "f1", portal_id: P, loja: "Morena", data: ontem, valor_custo: 50505, valor_venda: null, pecas: 100, produtos: 1, arquivo: "f1", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0 },
    { id: "f2", portal_id: P, loja: "Men", data: ontem, valor_custo: 80808, valor_venda: null, pecas: 200, produtos: 1, arquivo: "f2", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0 },
  ],
  loja_plano_mes: [{ id: "pl", portal_id: P, mes, status: "ok", dados: { base: null, crescimento: 20, canais: [{ canal: "Morena", faixas: [{ valor: 30000 }] }, { canal: "Men", faixas: [{ valor: 60000 }] }], metas: {}, acoes: [], datas: [], semanas: [] } }],
  metodo: [...(l.tabelas.metodo ?? []), { chave: "pessoas", dados: { perguntas: [], perfis: {}, motores: {}, diagnostico: {}, estagios: {}, habilidades: [], modelos: {}, textos: {}, ensinar_passos: [], rotina: [] } }],
  portal_em_atualizacao: [...SUPS.map((s) => marca(s)), marca("total_mes", "Men")],
};
// Página → superfícies que precisam aparecer nela.
const PAGINAS = [
  ["/inicio/", ["saudacao", "campeoes_ranking"]],
  ["/estoque/", ["estoque_parados", "campeoes_ranking"]],
  ["/gestao/caixa/", ["caixa_boletos", "metas_vendedoras", "total_mes"]],
  ["/mural/", ["mural"]],
  ["/pessoas/pessoa/?id=a", ["paginas_vendedoras"]],
];
const browser = await chromium.launch();
for (const visao of ["Morena", "Men", ""]) {
  const nomeVisao = visao || "juntas";
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: structuredClone(tabelas) });
  await page.addInitScript(([id, lj]) => { try { localStorage.setItem(`loja-foco:${id}`, lj); } catch {} }, [P, visao]);
  for (const [pg0, sups] of PAGINAS) {
    // A ficha é de uma vendedora da loja da visão (a trava de loja esconde a da outra).
    const pg = pg0.replace("id=a", visao === "Men" ? "id=b" : "id=a");
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(3000);
    for (const s of sups) {
      // O total do mês foi ligado só para a Men: aparece na Men e nas juntas, nunca na Morena.
      const espera = !(s === "total_mes" && visao === "Morena");
      const selo = page.locator(`.selo-atualizacao[data-superficie="${s}"]`).first();
      const tem = (await selo.count()) > 0;
      ok(tem === espera, `${nomeVisao} · ${pg} · ${s}: ${espera ? "selo aparece" : "selo não aparece"}`);
      if (tem) {
        await selo.scrollIntoViewIfNeeded();
        const b = await selo.boundingBox();
        await page.screenshot({ path: `${PRINTS}/${nomeVisao}-${s}-${pg.replace(/[/?=]+/g, "-").replace(/^-|-$/g, "")}.png`, clip: { x: 0, y: Math.max(0, b.y - 140), width: 1200, height: 480 } });
      }
    }
  }
  // O selo não esconde o dado: o caixa continua com o número.
  await page.goto(`${BASE}/gestao/caixa/`);
  await page.waitForTimeout(2500);
  const t = await page.locator("main").innerText();
  ok(visao === "Morena" ? t.includes("1.111") : t.includes("7.777"), `${nomeVisao} · o número continua na tela com o selo`);
  await page.close();
}
// Desligado, some.
{
  const t2 = structuredClone(tabelas);
  t2.portal_em_atualizacao = t2.portal_em_atualizacao.map((m) => (m.superficie === "saudacao" ? { ...m, ligado: false } : m));
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  await simular(page, { tabelas: t2 });
  await page.goto(`${BASE}/inicio/`);
  await page.waitForTimeout(3000);
  ok((await page.locator('.selo-atualizacao[data-superficie="saudacao"]').count()) === 0, "desligado: o selo da saudação some");
  await page.close();
}
// Página da equipe: tudo o que está marcado num lugar só.
{
  const page = await browser.newPage({ viewport: { width: 1300, height: 1400 } });
  await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: { ...structuredClone(tabelas), perfis: [...tabelas.perfis, { id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }] } });
  await page.goto(`${BASE}/equipe/em-atualizacao/`);
  await page.locator("#selos-ligados").waitFor({ timeout: 15000 });
  const t = await page.locator("#selos-ligados").innerText();
  ok(/Marcados agora · 8/.test(await page.locator("main").innerText()), "a equipe vê os 8 selos ligados");
  ok(/Total do mês/.test(t) && /Men/.test(t) && /Mural/.test(t), "a lista diz a superfície e a visão");
  await page.screenshot({ path: `${PRINTS}/equipe-selos.png`, fullPage: true });
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("selo-atualizacao: tudo certo");
