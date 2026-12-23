// Teste de tela: o Início como direção do dia. A ação nº 1 segue a prioridade (caixa atrasado primeiro; lançado o caixa,
// o Contrato de Foco assume), a Sua semana traz os combinados da loja com o prazo, as 4 frentes têm frase (ou o caminho
// de ativação) e o Seu mês projeta pelos números do caixa. Rode com o site servido: node testes/inicio-direcao.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };

const fmt = (d) => d.toISOString().slice(0, 10);
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const dia = (n) => { const x = new Date(`${hoje}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return fmt(x); };
const mes = hoje.slice(0, 7);
const ontem = dia(-1);
const ontemDeLoja = new Date(`${ontem}T12:00:00Z`).getUTCDay() !== 0 && ontem.startsWith(mes);
// Caixa do mês todo até anteontem (sem domingo); ontem fica faltando.
const caixa = [];
for (let d = `${mes}-01`; d < ontem; d = (() => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return fmt(x); })()) {
  if (new Date(`${d}T12:00:00Z`).getUTCDay() === 0) continue;
  caixa.push({ portal_id: "p-teste", dia: d, loja: null, faturamento: 1500, vendas: 10, pecas: 20,
    vendedoras: [{ pessoa_id: "e1", nome: "Bia", faturamento: 900, vendas: 6, pecas: 14 }, { pessoa_id: "e2", nome: "Lu", faturamento: 600, vendas: 4, pecas: 4 }] });
}

const browser = await chromium.launch();
const erros = [];
async function abrir(extra = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => { erros.push(e.message); console.log("erro na página:", e.message); });
  const l = lojaBase();
  const banco = await simular(page, { tabelas: { ...l.tabelas,
    loja_equipe: [{ id: "e1", portal_id: l.portal, nome: "Bia Teste", funcao: "Vendedora", ativo: true, loja: null }, { id: "e2", portal_id: l.portal, nome: "Lu Teste", funcao: "Vendedora", ativo: true, loja: null }],
    loja_caixa: caixa, loja_rotina: [], loja_planner: [], loja_clientes: [],
    loja_plano_mes: [{ portal_id: l.portal, mes, status: "ok", dados: { base: 50000, crescimento: 0 } }],
    loja_combinados: [{ id: "c1", portal_id: l.portal, texto: "Montar a vitrine de Natal", quem: "loja", prazo: dia(2), status: "aberto", link: "/mural" }],
    loja_posts: [{ portal_id: l.portal, data: dia(-2), status: "Publicado" }, { portal_id: l.portal, data: dia(-1), status: "Roteiro" }],
    loja_estoque_foto: [], loja_crediario_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [],
    ...extra,
  }, rpc: { meu_contrato: () => [], contrato_foco: () => [{ resultado: "Faturar R$ 60 mil por mês", indicador: "40 · 45 · 60", de_acordo_em: null, curto: "R$ 60 mil por mês", trabalhando: [] }], combinado_marcar: () => null } });
  await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, l.portal);
  await page.goto(`${BASE}/inicio/`);
  await page.locator(".dd-hoje").waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  return { page, banco };
}

// 1) Caixa de ontem faltando: a ação nº 1 é lançar o caixa, e uma só.
const { page } = await abrir();
const acao = page.locator(".dd-acao");
if (ontemDeLoja) ok(/Lançar o caixa/.test(await acao.innerText()), "caixa atrasado é a ação nº 1");
ok(await page.locator(".dd-acao h2").count() === 1, "uma ação só em destaque");
// 2) A Sua semana tem o combinado da loja, com o prazo e o botão de onde resolve.
const semana = page.locator("section[aria-label='Sua semana']");
if (process.env.PRINT) await page.screenshot({ path: process.env.PRINT, fullPage: true });
if (await semana.getByRole("button", { name: /Ver todas/ }).count()) await semana.getByRole("button", { name: /Ver todas/ }).click();
ok(await semana.getByText("Montar a vitrine de Natal").count() === 1, "o combinado da loja está na Sua semana");
ok(await semana.locator("li", { hasText: "Montar a vitrine" }).getByRole("link", { name: "Resolver" }).count() === 1, "o combinado leva para onde se resolve");
ok(await semana.getByText("Dar o de acordo no Contrato de Foco").count() === 1, "o Foco sem acordo está na lista");
// 3) As 4 frentes, cada uma com frase; sem relatório, o caminho de ativação.
const frentes = page.locator(".dd-frente");
ok(await frentes.count() === 4, "as 4 frentes aparecem");
for (let i = 0; i < 4; i++) ok(((await frentes.nth(i).locator("p").innerText()).trim().length) > 20, `a frente ${i + 1} tem frase`);
ok(/acende quando o relatório de estoque/.test(await frentes.nth(0).innerText()), "estoque sem fonte mostra o caminho de ativação");
// 4) Seu mês: projeção com frase.
ok(/No ritmo atual, fecha em|Faltam/.test(await page.locator(".dd-mes").innerText()), "o mês projeta com a frase");
// Curva do mês: um gráfico só, com as barras dos dias, a linha do ritmo, os dois números e o botão.
ok(await page.locator(".dd-mes .dd-curva svg").count() === 1 && await page.locator(".dd-mes figure").count() === 1, "um gráfico só no Seu mês");
ok(await page.locator(".dd-mes .dd-c-barra").count() > 0 && await page.locator(".dd-mes .dd-c-ritmo").count() === 1, "barras dos dias e a linha do ritmo");
// Ordem do Seu mês (23/12/2026): vendido até hoje, quanto falta, meta e %, e só depois o gráfico.
{
  const mesTx = await page.locator(".dd-mes").innerText();
  ok(/vendidos até hoje/.test(mesTx) && /Você está em \d+% da meta/.test(mesTx), "Seu mês: vendido até hoje em destaque e a frase única do ritmo com o %");
  const ordem = await page.locator(".dd-mes").evaluate((el) => { const v = el.querySelector("[data-vendido-mes]"), f = el.querySelector("figure"); return !!v && !!f && !!(v.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING); });
  ok(ordem, "Seu mês: os números vêm antes do gráfico");
}
ok(await page.locator(".dd-mes").getByRole("link", { name: "Ver o resultado do mês" }).count() === 1, "o botão do resultado continua");
// 5) O placar não se repete no Meu dia (a meta de hoje fica só no topo).
ok(await page.locator("#meu-dia").getByText("Meta de hoje").count() === 0, "a meta de hoje não se repete no Meu dia");
const t = (await page.locator("main").innerText()).toLowerCase();
ok(t.indexOf("ação nº 1 do dia") < t.indexOf("sua semana") && t.indexOf("sua semana") < t.indexOf("suas 4 frentes") && t.indexOf("suas 4 frentes") < t.indexOf("seu mês") && t.indexOf("seu mês") < t.indexOf("seus atalhos"), "ordem: Hoje, Semana, Frentes, Mês e depois os atalhos");
if (process.env.PRINT) await page.screenshot({ path: process.env.PRINT, fullPage: true });
await page.close();

// 6) Caixa lançado: a próxima da fila (o Foco) assume o destaque.
if (ontemDeLoja) {
  const { page: p2 } = await abrir({ loja_caixa: [...caixa, { portal_id: "p-teste", dia: ontem, loja: null, faturamento: 900, vendas: 5, pecas: 8, vendedoras: [] }] });
  ok(/Contrato de Foco/.test(await p2.locator(".dd-acao").innerText()), "com o caixa em dia, o Foco assume a ação nº 1");
  await p2.close();
}
ok(erros.length === 0, "sem erros na página");
await browser.close();
console.log("inicio-direcao: tudo certo");
