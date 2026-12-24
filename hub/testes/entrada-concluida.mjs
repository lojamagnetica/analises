// Teste de tela: entrada da loja concluída pela equipe (23/12/2026). Loja veterana (Diagnóstico liberado, vídeo não
// assistido, sem marca): sem concluir, o Início mostra os passos da entrada; a equipe conclui pelo Editar portal e a loja
// cai no Início sem "Comece aqui", com o vídeo ainda "não assistiu" na visão da equipe; reabrir desfaz. Loja nova: nada muda.
// Rode com o site servido: node testes/entrada-concluida.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();
const rpc = { entrada_concluir: ({ p_portal, p_concluir }, b) => {
  const e = b.tabelas.portal_entrada.find((x) => x.portal_id === p_portal);
  const h = { em: new Date().toISOString(), por: "Equipe Teste", acao: p_concluir ? "concluiu" : "reabriu" };
  e.concluida_em = p_concluir ? h.em : null; e.concluida_por = p_concluir ? "Equipe Teste" : null; e.historico = [...(e.historico ?? []), h];
  return h;
} };
function veterana(concluida) {
  const l = lojaBase({ diagnostico: true, video: false });
  l.tabelas.portal_entrada[0].dados_enviados_em = null;
  l.tabelas.portal_entrada[0].concluida_em = concluida ? "2026-12-23T12:00:00Z" : null;
  l.tabelas.portal_entrada[0].historico = [];
  l.tabelas.loja_equipe = [{ id: "e1", portal_id: l.portal, nome: "Ana Teste", funcao: "Vendedora", ativo: true, loja: null, apelidos: [] }];
  l.tabelas.loja_area_estado = [{ portal_id: l.portal, area: "gestao", estado: "liberada" }];
  Object.assign(l.tabelas, { loja_rotina: [], loja_planner: [], loja_clientes: [], loja_combinados: [], loja_posts: [], loja_crediario_foto: [], loja_estoque_foto: [], loja_chamar: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [], loja_marca_kit: [] });
  return l;
}
async function abrir(t, usuario) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1800 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { ...(usuario ? { usuario } : {}), tabelas: t, rpc });
  return { page, banco };
}
const passosDaEntrada = async (page) => (await page.locator("main").innerText().catch(() => "")).includes("Assistir ao vídeo de boas-vindas");
const comeceNoMenu = async (page) => (await page.getByText("COMECE AQUI").count()) > 0;

// 1) Loja veterana sem concluir (Diagnóstico já liberado): é loja atual, então cai no Início padrão, sem os passos da
//    entrada (decisão da Camilla, 23/12/2026: a entrada é só de loja nova; testes/inicio-loja-atual.mjs).
{
  const { page } = await abrir(veterana(false).tabelas);
  await page.goto(`${BASE}/inicio/`);
  await page.waitForTimeout(3000);
  // Áreas liberadas por estado: não cai mais no vídeo antes de os estados carregarem, mas os passos da entrada seguem no Início.
  ok(!page.url().includes("/comece") && !(await passosDaEntrada(page)), "veterana com Diagnóstico liberado: não é desviada para o vídeo e o Início não mostra os passos da entrada");
  await page.close();
}
// 2) A equipe conclui pelo Editar portal; o vídeo continua "ainda não assistiu"; reabrir desfaz.
{
  const l = veterana(false);
  const t = { ...l.tabelas, perfis: [{ id: "u-eq", nome: "Equipe Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }] };
  const { page, banco } = await abrir(t, { id: "u-eq", email: "e@e.com" });
  aceitarNaTela(page);
  await page.goto(`${BASE}/equipe/portal/?id=${l.portal}`);
  const caixa = page.locator("[data-entrada-concluir]");
  await caixa.waitFor({ timeout: 20000 });
  await caixa.getByRole("button", { name: "Concluir a entrada desta loja" }).click();
  await page.getByText("Entrada concluída pela equipe").waitFor({ timeout: 10000 }).catch(() => null);
  ok(!!banco.tabelas.portal_entrada[0].concluida_em, "a equipe concluiu: fica gravado quem e quando");
  ok((await page.locator("main").innerText()).includes("ainda não assistiu"), "o vídeo continua \"ainda não assistiu\" na visão da equipe");
  ok(banco.tabelas.portal_entrada[0].video_visto_em == null, "concluir não marca o vídeo como assistido");
  await caixa.getByRole("button", { name: "Reabrir a entrada" }).click();
  await page.getByText("Entrada aberta").waitFor({ timeout: 10000 }).catch(() => null);
  ok(banco.tabelas.portal_entrada[0].concluida_em == null && banco.tabelas.portal_entrada[0].historico.length === 2, "reabrir desfaz e fica no registro");
  await page.close();
}
// 3) Loja veterana com a entrada concluída: cai no Início, sem passos da entrada nem "Comece aqui".
{
  const { page } = await abrir(veterana(true).tabelas);
  await page.goto(`${BASE}/inicio/`);
  await page.waitForTimeout(3000);
  ok(!page.url().includes("/comece") && !(await passosDaEntrada(page)) && !(await comeceNoMenu(page)), "entrada concluída: Início direto, sem os passos e sem \"Comece aqui\" no menu");
  await page.close();
}
// 4) Loja nova: a entrada continua (vai para o Comece aqui e vê o vídeo).
{
  const l = lojaBase({ diagnostico: false, video: false });
  l.tabelas.portal_entrada[0].dados_enviados_em = null;
  l.tabelas.personalizacao = l.tabelas.personalizacao.slice(0, 2);
  const { page } = await abrir({ ...l.tabelas, hub_config: [] });
  await page.goto(`${BASE}/inicio/`);
  await page.waitForURL(/\/comece/, { timeout: 15000 }).catch(() => null);
  ok(page.url().includes("/comece") && await comeceNoMenu(page), "loja nova: continua caindo no Comece aqui, com ele no menu");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("entrada-concluida: tudo certo");
