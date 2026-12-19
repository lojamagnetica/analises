// Teste de tela: Plano Mensal. Com a chave ligada na loja: o menu mostra PLANO MENSAL (e não "Meu plano 2026"),
// o mês de janeiro mostra foco (Contrato de Foco), meta (plano do mês) e os itens pelas 4 frentes, com os trazidos marcados;
// as decisões pendentes aparecem no mês aberto; o mês passado fica somente leitura; o histórico 2026 abre; a tarefa do mês
// entra na Sua semana do Início. Sem a chave, nada muda (continua "Meu plano 2026").
// Rode com o site servido: node testes/plano-mensal.mjs [porta]   (PRINT=pasta para salvar as telas)
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const PRINT = process.env.PRINT;

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const mes = hoje.slice(0, 7);
const somarMes = (m, n) => { const [a, b] = m.split("-").map(Number); const d = new Date(Date.UTC(a, b - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const prox = somarMes(mes, 1), ant = somarMes(mes, -1);

const item = (o) => ({ id: o.id, portal_id: "p-teste", tipo: "tarefa", ordem: 0, status: "aberto", origem: "manual", vindo_do_plano_anterior: false, veio_de: null, bloco_2026: null, decisao_obs: null, feito_em: null, responsavel: null, prazo: null, frente: null, ...o });
const itens = [
  item({ id: "m1", mes: prox, tipo: "marco", frente: "pessoas", texto: "Correção: papel de cada uma no time", origem: "plano_2026", vindo_do_plano_anterior: true, responsavel: "Ana", prazo: `${prox}-10` }),
  item({ id: "m2", mes: prox, tipo: "marco", frente: "clientes", texto: "Impulsionador: carteira ativa por vendedora", origem: "plano_2026", vindo_do_plano_anterior: true, responsavel: "Ana", prazo: `${prox}-15` }),
  item({ id: "t1", mes: prox, frente: "estoque", texto: "Separar as peças paradas para a queima", origem: "plano_2026", vindo_do_plano_anterior: true, bloco_2026: 2, responsavel: "Bia", prazo: `${prox}-08` }),
  item({ id: "t2", mes: prox, frente: "conteudo", texto: "Postar 3 reels por semana", origem: "plano_2026", vindo_do_plano_anterior: true, bloco_2026: 2, responsavel: "Lu", prazo: `${prox}-20` }),
  item({ id: "d1", mes: prox, frente: "pessoas", texto: "Escrever as normas da loja", status: "decidir", origem: "plano_2026", vindo_do_plano_anterior: true, bloco_2026: 1, decisao_obs: "Parece repetir uma tarefa que já veio para este mês" }),
  item({ id: "d2", mes: prox, frente: "clientes", texto: "Look de Natal para cada cliente da carteira", status: "decidir", origem: "plano_2026", vindo_do_plano_anterior: true, bloco_2026: 1 }),
  // Mês aberto: uma tarefa com prazo hoje (vai para a Sua semana e para a ação nº 1).
  item({ id: "a1", mes, frente: "clientes", texto: "Ligar para as 10 melhores clientes", responsavel: "Bia", prazo: hoje }),
  // Mês passado, fechado: uma feita e uma que virou decisão.
  item({ id: "p1", mes: ant, frente: "estoque", texto: "Queima das peças paradas de inverno", status: "decidir", responsavel: "Bia", prazo: `${ant}-20` }),
  item({ id: "p2", mes: ant, frente: "clientes", texto: "Lista VIP com 50 clientes", status: "feito", responsavel: "Lu", prazo: `${ant}-15` }),
];

const browser = await chromium.launch();
const erros = [];
async function abrir(caminho, { ligado = true, esperar = "main h1" } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1600 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => { erros.push(e.message); console.log("erro na página:", e.message); });
  const l = lojaBase();
  l.tabelas.portais[0].plano_inicio = "2026-12-01";
  l.tabelas.portais[0].plano_titulos = { 1: "Correção: caixa lançado todo dia · Impulsionador: Natal com a carteira" };
  const banco = await simular(page, { tabelas: { ...l.tabelas,
    hub_config: [{ chave: "plano_mensal", valor: { ligado: false, lojas_teste: ligado ? [l.portal] : [] } }],
    plano_mensal_itens: itens.map((i) => ({ ...i })),
    plano_itens: [
      { id: "x1", portal_id: l.portal, mes: 1, texto: "Lançar o caixa todo dia", feito: true, ordem: 1 },
      { id: "x2", portal_id: l.portal, mes: 1, texto: "Escrever as normas da loja", feito: false, ordem: 2 },
    ],
    loja_plano_mes: [
      { portal_id: l.portal, mes: prox, status: "rascunho", dados: { base: 50000, crescimento: 20 }, fechado_em: null, fechamento: null },
      { portal_id: l.portal, mes: ant, status: "ok", dados: { base: 40000, crescimento: 0 }, fechado_em: `${mes}-01T06:00:00Z`, fechamento: { feitos: 1, nao_feitos: 1 } },
      { portal_id: l.portal, mes, status: "ok", dados: { base: 45000, crescimento: 0 } },
    ],
    loja_area_estado: [{ portal_id: l.portal, area: "plano_mensal", estado: "liberada", evidencia: null, falta: null, falta_de: null, passo_loja: null }],
    loja_equipe: [{ id: "e1", portal_id: l.portal, nome: "Bia Teste", funcao: "Vendedora", ativo: true, loja: null }],
    loja_caixa: [], loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_posts: [], loja_estoque_foto: [],
    loja_crediario_foto: [], loja_chamar: [], reunioes: [], loja_leituras: [], loja_fontes: [], datas_comerciais: [],
  }, rpc: {
    contrato_foco: () => [{ resultado: "Faturar R$ 60 mil por mês em 90 dias", indicador: "início R$ 40 mil · hoje R$ 45 mil · meta R$ 60 mil", de_acordo_em: "2026-12-10T12:00:00Z", curto: "Faturar R$ 60 mil por mês com o caixa no Hub", trabalhando: [] }],
    meu_contrato: () => [],
  } });
  await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, l.portal);
  await page.goto(`${BASE}${caminho}`);
  try { await page.locator(esperar).first().waitFor({ timeout: 20000 }); }
  catch (e) { await page.screenshot({ path: "/tmp/falhou.png" }); console.log((await page.locator("body").innerText()).slice(0, 600)); throw e; }
  await page.waitForTimeout(900);
  return { page, banco };
}

// 1) Janeiro (próximo mês): foco, meta, 4 frentes, trazidos marcados, decisões com o aviso de repetida.
{
  const { page } = await abrir(`/plano-mensal/?m=${prox}`);
  const h1 = await page.locator("main h1").first().innerText();
  ok(/Plano Mensal/.test(h1) && /de \d{4}/.test(h1), `cabeçalho com o mês: "${h1}"`);
  const main = await page.locator("main").innerText();
  ok(/Faturar R\$ 60 mil por mês com o caixa no Hub/.test(main), "foco vem do Contrato de Foco");
  ok(/R\$\s?60\.000/.test(main), "meta do mês = base + 20% do plano do mês (R$ 60 mil)");
  for (const f of ["Estoque", "Pessoas", "Clientes", "Conteúdo"]) ok(main.includes(f), `frente ${f}`);
  ok((await page.getByText("vindo do plano anterior").count()) >= 4, "itens trazidos marcados como vindos do plano anterior");
  ok(/Decisões pendentes \(3\)/.test(main) && main.includes("Plano 2026 · mês 1 da jornada"), "as decisões do plano 2026 (e a do mês fechado) aparecem, agrupadas");
  ok(main.includes("Parece repetir uma tarefa que já veio para este mês"), "aviso de tarefa repetida");
  ok(!/somente leitura/.test(main), "mês futuro não é somente leitura");
  ok(/0\s*feitos · 4\s*não feitos/.test(main.replace(/\n/g, " ")), "andamento conta só as tarefas e marcos do mês (decisões à parte)");
  if (PRINT) await page.screenshot({ path: `${PRINT}/plano-mensal-janeiro.png`, fullPage: true });
  await page.close();
}

// 2) Mês passado: somente leitura, com o fechamento.
{
  const { page } = await abrir(`/plano-mensal/?m=${ant}`);
  const main = await page.locator("main").innerText();
  ok(/somente leitura/.test(main), "mês passado é somente leitura");
  ok(/1\s*feito · 1\s*não feito/.test(main.replace(/\n/g, " ")), "fechamento: 1 feito × 1 não feito");
  ok(await page.getByRole("button", { name: "+ Incluir" }).count() === 0, "mês passado não deixa incluir");
  ok(!/Decisões pendentes/.test(main), "decisões ficam no mês aberto, não no fechado");
  if (PRINT) await page.screenshot({ path: `${PRINT}/plano-mensal-mes-fechado.png`, fullPage: true });
  await page.close();
}

// 3) Mês aberto: a decisão do mês fechado aparece (sem cópia da tarefa) e dá para reagendar.
{
  const { page, banco } = await abrir("/plano-mensal/");
  const main = await page.locator("main").innerText();
  ok(/Decisões pendentes \(1\)/.test(main) && main.includes("Queima das peças paradas de inverno"), "não feito do mês fechado volta como decisão");
  ok((await page.locator(".card", { hasText: "Estoque" }).getByText("Queima das peças paradas de inverno").count()) === 0, "e não como tarefa copiada");
  await page.getByRole("button", { name: "Reagendar" }).first().click();
  await page.getByRole("button", { name: "Reagendar para este mês" }).click();
  await page.waitForTimeout(500);
  ok(banco.chamadas.some((c) => c.rpc === "plano_mensal_decidir" && c.args.p_decisao === "reagendar" && c.args.p_item === "p1"), "reagendar chama a decisão no banco");
  await page.close();
}

// 4) Menu e histórico: "PLANO MENSAL" no lugar de "MEU PLANO 2026"; o histórico abre somente leitura.
{
  const { page } = await abrir("/plano-mensal/historico/");
  const menu = await page.locator("aside").innerText();
  ok(/PLANO MENSAL/.test(menu) && !/MEU PLANO 2026/.test(menu), "menu mostra PLANO MENSAL e não Meu plano 2026");
  const grupo = page.locator("aside button.nav-grupo", { hasText: "Estratégia e plano" });
  if ((await grupo.getAttribute("aria-expanded")) !== "true") await grupo.click();
  const menu2 = await page.locator("aside").innerText();
  ok(/Plano 2026 \(histórico\)/.test(menu2) && !/Plano de ação/.test(menu2), "Plano de ação vira Plano 2026 (histórico) no menu");
  const main = await page.locator("main").innerText();
  ok(/1 de 2 tarefas feitas em 2026/.test(main) && main.includes("Escrever as normas da loja"), "histórico mostra o plano 2026 inteiro");
  ok(await page.locator("main input[type=checkbox]").count() === 0, "histórico não tem nada para marcar");
  if (PRINT) await page.screenshot({ path: `${PRINT}/plano-2026-historico.png`, fullPage: true });
  await page.close();
}

// 5) Início: a tarefa do mês com prazo hoje está na Sua semana.
{
  const { page } = await abrir("/inicio/", { esperar: ".dd-hoje" });
  const semana = page.locator("section[aria-label='Sua semana']");
  if (await semana.getByRole("button", { name: /Ver todas/ }).count()) await semana.getByRole("button", { name: /Ver todas/ }).click();
  ok(await semana.getByText("Ligar para as 10 melhores clientes").count() === 1, "tarefa do Plano Mensal na Sua semana");
  const acao = await page.locator(".dd-acao").innerText();
  console.log("  ação nº 1:", acao.split("\n").slice(0, 2).join(" · "));
  if (PRINT) await page.screenshot({ path: `${PRINT}/inicio-com-plano-mensal.png`, fullPage: true });
  await page.close();
}

// 6) Sem a chave: nada muda para a loja.
{
  const { page } = await abrir("/inicio/", { ligado: false, esperar: ".dd-hoje" });
  const menu = await page.locator("aside").innerText();
  ok(/MEU PLANO 2026/.test(menu) && !/PLANO MENSAL/.test(menu), "sem a chave, o menu continua igual");
  ok(await page.getByText("Ligar para as 10 melhores clientes").count() === 0, "sem a chave, a Início não lê o Plano Mensal");
  await page.close();
}

await browser.close();
ok(erros.length === 0, "nenhum erro de página");
console.log("plano-mensal: tudo certo");
