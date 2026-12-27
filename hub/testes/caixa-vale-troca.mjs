// Teste de tela: trava do Fechamento de caixa. Formas + vale-troca têm que somar o faturamento; a loja não salva
// divergente nem com motivo; o vale digitado libera; a equipe força com motivo; o rótulo do vale segue a padronização.
// Rode com o site servido: node testes/caixa-vale-troca.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const browser = await chromium.launch();

async function abrir({ equipe = false, regras = false, lido = null, caixa = [], tela = { width: 1100, height: 1300 } } = {}) {
  const page = await (await browser.newContext({ viewport: tela })).newPage();
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await aceitarNaTela(page);
  const l = lojaBase({ tipo: "Consultoria" });
  l.tabelas.portais[0].regras_caixa = regras;
  if (equipe) Object.assign(l.tabelas.perfis[0], { papel: "equipe", portal_id: null, aprova: true, monta: true, nome: "Pessoa da Equipe" });
  const banco = await simular(page, { tabelas: { ...l.tabelas, loja_equipe: [], loja_caixa: caixa.map((c) => ({ portal_id: l.portal, loja: null, ...c })) } });
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("https://gnbjberxugnqzbxvzinh.supabase.co/storage/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: "[]" }));
  await page.route("https://gnbjberxugnqzbxvzinh.supabase.co/functions/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: cab, body: JSON.stringify({ lido: lido ?? { achou: false } }) }));
  if (equipe) await page.addInitScript((id) => localStorage.setItem("lm_portal", id), l.portal);
  await page.goto(`${BASE}/gestao/caixa/`);
  await page.getByText("Lançar o dia").first().waitFor({ timeout: 20000 });
  const salvos = () => banco.chamadas.filter((c) => c.tabela === "loja_caixa" && c.metodo !== "DELETE").map((c) => (Array.isArray(c.corpo) ? c.corpo[0] : c.corpo));
  const preencher = async (o) => { for (const [k, v] of Object.entries(o)) await page.locator(`#cx-${k}`).fill(v); };
  const salvar = () => page.locator("form:has(#cx-dia) button[type=submit]").click();
  return { page, salvos, preencher, salvar };
}
const texto = async (page) => (await page.locator("main").innerText()).replace(/\u00a0/g, " ");
const DIA = { fat: "14.448,67", vendas: "15", pecas: "46", pix: "6.474,27", debito: "197", credito: "5.859,80", crediario: "1.019,60" };
const FRASE = "As formas somam R$ 13.550,67 e o faturamento é R$ 14.448,67 — faltam R$ 898,00. Confira o vale-troca.";

{
  const { page, salvos, preencher, salvar } = await abrir({ caixa: [{ id: "c1", dia: `${hoje.slice(0, 7)}-01`, faturamento: 1898, vendas: 2, pecas: 3, pagamentos: { pix: 1000, vale_troca: 898 } }] });
  let t = await texto(page);
  ok(t.includes("Vale-troca R$ 898 (entra no faturamento; não é dinheiro em caixa)") && !/não é recebido/.test(t), "rótulo do vale na lista de dias");
  ok(t.includes("Some os pagamentos em VALE da Lista de Vendas do dia. Vale-troca soma no faturamento."), "ajuda fixa do campo do vale");
  await preencher(DIA); await salvar();
  await page.locator("form:has(#cx-dia) [role=alert]").waitFor();
  ok((await page.locator("form:has(#cx-dia) [role=alert]").innerText()).replace(/\u00a0/g, " ").includes(FRASE), "bloqueia com os dois valores e a diferença");
  ok(salvos().length === 0, "nada foi gravado");
  ok(await page.locator("#cx-forca").count() === 0 && await page.locator("#cx-just").count() === 0, "a loja não tem \"salvar assim mesmo\" nem motivo para a diferença");
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/trava-loja.png` });
  // Tirar uma peça faz aparecer o motivo das outras faltas: ele não pode abrir a trava.
  await preencher({ pecas: "" }); await page.locator("#cx-just").fill("qualquer motivo"); await salvar(); await page.waitForTimeout(300);
  ok(salvos().length === 0, "motivo escrito não abre a trava");
  await preencher({ pecas: "46", vale: "898" });
  await page.waitForTimeout(200);
  ok(/com o vale-troca: R\$ 14\.448,67 ✓/.test(await texto(page)), "o vale cobre a diferença: bate");
  await salvar(); await page.getByText("salvo.").first().waitFor();
  const s = salvos().at(-1);
  ok(s.faturamento === 14448.67 && s.pagamentos.vale_troca === 898 && s.forcado_motivo === null, "gravou com o vale dentro, sem forçar");
}
{
  const { page, salvos, preencher, salvar } = await abrir();
  await preencher({ ...DIA, fat: "13.550,67", vale: "898" }); await salvar();
  await page.locator("form:has(#cx-dia) [role=alert]").waitFor();
  ok(/sobram R\$ 898,00\. O faturamento está sem o vale-troca/.test(await texto(page)) && !salvos().length, "total líquido com o vale digitado: explica que falta somar o vale");
  await preencher({ fat: "100", pix: "", debito: "", credito: "", crediario: "", vale: "", vendas: "1", pecas: "1" }); await salvar(); await page.waitForTimeout(400);
  ok(/faltam R\$ 100,00/.test(await texto(page)) && !salvos().length, "sem nenhuma forma também não salva");
}
{
  const { page, salvos, preencher, salvar } = await abrir({ lido: { achou: true, faturamento: 14448.67, vendas: 15, pecas: 46, pagamentos: { pix: 6474.27, vale_troca: 898 }, vendedoras: null, observacao: "Lista de Vendas." } });
  await preencher(DIA); await salvar();
  await page.getByText("Completei com os arquivos").waitFor();
  ok(await page.locator("#cx-vale").inputValue() === "898" && await page.locator("#cx-pix").inputValue() === "6.474,27" && !salvos().length, "o vale esquecido vem do arquivo do dia, sem mexer nas formas, e a loja confere antes de salvar");
}
{
  const { page, salvos, preencher, salvar } = await abrir({ equipe: true });
  await preencher(DIA); await salvar(); await page.waitForTimeout(400);
  ok(!salvos().length, "a equipe sem motivo também não salva");
  await page.locator("#cx-forca").fill("Relatório do sistema fora do ar");
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/trava-equipe.png` });
  await page.getByRole("button", { name: "Forçar e salvar" }).click(); await page.getByText("salvo.").first().waitFor();
  const s = salvos().at(-1);
  ok(s.forcado_motivo === "Relatório do sistema fora do ar" && s.justificativa === s.forcado_motivo, "a equipe força com o motivo, que vai para o banco");
}
{
  const { page, salvos, preencher, salvar } = await abrir({ regras: true });
  await preencher(DIA);
  ok(await page.locator("form:has(#cx-dia) button[type=submit]").isDisabled(), "loja com Regras do caixa: sem motivo, não salva");
  await page.locator("#cx-just").fill("uso de vale crédito"); await salvar(); await page.getByText("salvo.").first().waitFor();
  ok(salvos().at(-1).justificativa === "uso de vale crédito", "loja com Regras do caixa: segue com o motivo escrito");
}
{
  const { page } = await abrir({ tela: { width: 390, height: 844 } });
  await page.locator("[data-vale]").scrollIntoViewIfNeeded();
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no celular não passa da largura");
  if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/trava-celular.png` });
}
await browser.close();
console.log("caixa-vale-troca: tudo certo");
