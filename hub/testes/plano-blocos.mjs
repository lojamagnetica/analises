// Teste de tela: os 3 blocos que abrem o Plano Mensal (método da Camilla).
// a) ano passado (venda, categorias, ações com REPETIR/TROCAR), b) meta com a conta +20%, c) estoque de hoje
// (parados por categoria com o movimento, o que chegou). Sem base, cada bloco diz o que enviar.
// Rode com o site servido: node testes/plano-blocos.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const d = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(Date.now() + n * 86400000));
const hoje = d(0), mes = hoje.slice(0, 7);
const [a, m] = mes.split("-").map(Number);
const mesPassado = `${a - 1}-${String(m).padStart(2, "0")}`;
const browser = await chromium.launch();

async function abrir(cheio, meta = 120000, status = "enviado") {
  const l = lojaBase({ tipo: "Consultoria" });
  const P = l.portal;
  const tabelas = { ...l.tabelas,
    loja_plano_mes: [{ id: "pl", portal_id: P, mes, status, plano_liberado_em: new Date().toISOString(),
      dados: { base: null, crescimento: 20, canais: [{ canal: "Loja", faixas: [{ valor: meta }] }], metas: {}, acoes: [], datas: [], semanas: [], acoes_passadas: [] } }],
  };
  if (cheio) Object.assign(tabelas, {
    loja_campanhas: [{ id: "c1", portal_id: P, nome: "Esquenta de Verão", inicio: `${mesPassado}-05`, fim: `${mesPassado}-12`, loja: null, status: "liberada" }],
    loja_caixa: [{ id: "x1", portal_id: P, loja: null, dia: `${mesPassado}-06`, faturamento: 8000, vendas: 10, pecas: 20, vendedoras: [] }],
    loja_estoque_foto: [{ id: "f1", portal_id: P, loja: null, data: d(-1), valor_custo: 50000, valor_venda: 125000, pecas: 30, produtos: 2, arquivo: "f1", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0, pecas_listadas: 30, lista_completa: true }],
    loja_estoque_posicao: [
      { foto_id: "f1", portal_id: P, produto: "Saia Linho", codigo: "S1", quantidade: 20, custo: 100, venda: 250, ultima_entrada: d(-200), categoria: "SAIAS" },
      { foto_id: "f1", portal_id: P, produto: "Biquíni Novo", codigo: "B1", quantidade: 10, custo: 60, venda: 150, ultima_entrada: d(-5), categoria: "BIQUÍNIS" },
    ],
    loja_itens_vendidos: [{ portal_id: P, loja: null, dia: d(-70), produto: "Biquíni Novo", codigo: "B1", quantidade: 1, valor: 150, arquivo: "x/caixa_1", categoria: "BIQUÍNIS" },
      { portal_id: P, loja: null, dia: d(-3), produto: "Biquíni Novo", codigo: "B1", quantidade: 2, valor: 300, arquivo: "x/caixa_2", categoria: "BIQUÍNIS" }],
  });
  const page = await browser.newPage({ viewport: { width: 1400, height: 2200 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas, rpc: {
    meu_contrato: () => [], contrato_foco: () => [],
    venda_do_mes: (x) => (cheio && x.p_mes === mesPassado ? { valor: 100000, fonte: "caixa", rotulo: "Fechamento de caixa" } : null),
    campeoes_por_categoria: () => (cheio ? { categorias: [{ categoria: "Vestidos", pecas: 40, valor: 20000 }], sem_categoria: { pecas: 0, valor: 0 }, pecas_total: 40 } : { categorias: [], sem_categoria: { pecas: 0, valor: 0 }, pecas_total: 0 }),
  } });
  await page.goto(`${BASE}/plano-mensal/`);
  await page.getByText("ESSE MÊS NO ANO PASSADO").waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  return { page, banco, t: await page.locator("main").innerText() };
}

{
  const { page, banco, t } = await abrir(true);
  const i = (s) => t.indexOf(s);
  ok(i("ESSE MÊS NO ANO PASSADO") >= 0 && i("ESSE MÊS NO ANO PASSADO") < i("META DO MÊS") && i("META DO MÊS") < i("ESTOQUE DE HOJE"), "os 3 blocos abrem o plano, na ordem: ano passado, meta, estoque");
  ok(/R\$\s?100\.000/.test(t) && /Fechamento de caixa de/.test(t), "a) faturamento do mesmo mês no ano passado, com a fonte");
  ok(/Vestidos — 40 peças · R\$\s?20\.000/.test(t) && /Análise de números de peças por categoria/.test(t), "a) mais vendidos por categoria, no formato da regra");
  ok(/Esquenta de Verão/.test(t) && /vendeu R\$\s?8\.000 no período/.test(t) && /REPETIR/.test(t) && /TROCAR/.test(t), "a) ação do ano passado com o resultado e REPETIR/TROCAR");
  ok(/ano passado R\$\s?100\.000 → meta R\$\s?120\.000/.test(t) && /\+20%/.test(t), "b) a conta na tela: ano passado → meta (+20%)");
  ok(/Saias/.test(t) && /200 dias/.test(t) && /Oferta/.test(t), "c) parado por categoria, com o tempo parado e o movimento (oferta)");
  ok(/O que chegou/.test(t) && /Biquínis — 10 peças/.test(t), "c) o que chegou (pela data de entrada), como isca");
  ok(!/Sem base/.test(t), "com toda a base, nenhum aviso de sem base");
  await page.getByRole("button", { name: "REPETIR" }).first().click();
  await page.waitForTimeout(800);
  const pl = banco.tabelas.loja_plano_mes[0].dados.acoes_passadas ?? [];
  ok(pl.some((x) => x.titulo === "Esquenta de Verão" && x.resultado === "repetir"), "REPETIR grava no plano do mês (o mesmo campo do Planeje)");
  await page.screenshot({ path: "/tmp/claude-0/s/583044013907/scratchpad/plano-blocos.png", fullPage: false });
  await page.close();
}
{
  const { page, t } = await abrir(true, 150000);
  ok(/R\$\s?150\.000/.test(t) && /ano passado R\$\s?100\.000 → meta R\$\s?120\.000/.test(t) && /A meta foi editada; a conta original continua/.test(t), "meta editada: vale a do plano, e a conta original continua visível");
  await page.close();
}
{
  const { page, t } = await abrir(false);
  const n = (t.match(/Sem base/g) ?? []).length;
  ok(n >= 5, `sem base: cada bloco diz o que enviar (${n} avisos), nunca bloco vazio e mudo`);
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("plano-blocos: tudo certo");
