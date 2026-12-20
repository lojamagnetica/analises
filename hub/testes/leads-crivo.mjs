// Teste de tela: crivo da Camilla, toques, vetadas, exclusividade por zona e mapa do Respondi nos Leads. Rode com o `next dev` ligado: node testes/leads-crivo.mjs [porta]
import { createRequire } from "node:module";
import { simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, m) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };
const base = { loja: null, whatsapp: null, instagram: null, origem: null, valor_estimado: null, responsavel: null, proximo_contato: null, obs: null, motivo_perda: null, portal_id: null, created_at: "2026-12-19T12:00:00Z", etapa_em: "2026-12-19T12:00:00Z", indicado_por: null, temperatura: null, prioridade: "normal", revisar_por: null, revisado_em: null, crivo_motivo: null };
const leads = () => [
  { ...base, id: "a", nome: "Ana Validar", loja: "Loja Ana", etapa: "Novo", funil: "presencial", crivo: "A validar", cidade: "Recife", bairro_zona: "Boa Viagem", segmento: "Multimarca dona-gestora" },
  { ...base, id: "b", nome: "Bia Fechada", loja: "Loja Bia", etapa: "Fechou", funil: "presencial", crivo: "Aprovada", cidade: "Recife", bairro_zona: "boa viagem", segmento: "Multimarca com gerentes" },
  { ...base, id: "c", nome: "Carla Proposta", loja: "Loja Carla", etapa: "Proposta", funil: "presencial", crivo: "Aprovada", cidade: "Recife", bairro_zona: "Boa  Viagem", segmento: "Multimarca dona-gestora" },
  { ...base, id: "d", nome: "Teste", etapa: "Novo", funil: "mentoria_turma", crivo: "Vetada", crivo_motivo: "limpeza da base 20/12/2026", cidade: null, bairro_zona: null, segmento: null },
  { ...base, id: "e", nome: "Elsa Antiga", etapa: "Novo", funil: "mentoria_turma", crivo: null, cidade: null, bairro_zona: null, segmento: null },
];
const browser = await chromium.launch();

async function abrir(usuarioNome, aceitar = true) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  if (aceitar) await aceitarNaTela(page);
  const banco = await simular(page, { usuario: { id: "u1", email: "u@t.com" }, tabelas: {
    perfis: [{ id: "u1", nome: usuarioNome, email: "u@t.com", papel: "equipe", aprova: usuarioNome.startsWith("Camilla"), portal_id: null }],
    leads: leads(), leads_toques: [], respondi_formularios: [{ form_id: "5KUUbsp3", funil: "presencial", nome: "Formação 2027.1", ativo: true, created_at: "2026-12-20T00:00:00Z" }], portais: [],
  } });
  await page.goto(`${BASE}/equipe/comercial/leads/`);
  await page.getByText("Ana Validar").first().waitFor();
  return { page, banco };
}

// Claudia: não aprova e não consegue avançar lead "A validar".
{
  const { page, banco } = await abrir("Claudia CS");
  ok(await page.getByText("Teste", { exact: true }).count() === 0, "vetada fora do quadro ativo");
  ok(await page.getByText("📍 Boa Viagem · Recife").first().isVisible(), "cidade e zona no cartão");
  ok(await page.getByText("Aguarda o crivo da Camilla").first().isVisible(), "Claudia vê que aguarda o crivo");
  await page.locator("#lead-a").getByRole("button", { name: /Conversando/ }).click();
  await page.getByText("lead ainda não passou no crivo da Camilla").first().waitFor();
  ok(banco.tabelas.leads.find((l) => l.id === "a").etapa === "Novo", "lead A validar não sai de Novo");
  await page.locator("#lead-e").getByRole("button", { name: /Conversando/ }).click();
  await page.waitForTimeout(500);
  ok(banco.tabelas.leads.find((l) => l.id === "e").etapa === "Conversando", "lead antigo (sem crivo) segue andando");
  await page.getByRole("button", { name: /Vetadas \(1\)/ }).click();
  ok(await page.getByText("Teste", { exact: true }).first().isVisible(), "filtro Vetadas mostra a vetada");
  await page.close();
}

// Camilla: aprova, registra toque e recebe o alerta de exclusividade ao fechar.
{
  const { page, banco } = await abrir("Camilla Ribeiro", false);
  await page.locator("#lead-a").getByRole("button", { name: "Aprovar" }).click();
  await page.waitForTimeout(500);
  ok(banco.tabelas.leads.find((l) => l.id === "a").crivo === "Aprovada", "Camilla aprova no crivo");
  // Toque com próximo contato
  await page.locator("#lead-a").getByRole("button", { name: /Toques \(0\)/ }).click();
  const f = page.locator("#lead-a form");
  await f.locator("select[name=canal]").selectOption("DM Instagram");
  await f.locator("textarea[name=resumo]").fill("Respondeu o direct, pediu o valor");
  await f.locator("input[name=proximo_passo]").fill("Mandar a proposta");
  await f.locator("input[name=proximo_contato]").fill("2026-12-22");
  await f.getByRole("button", { name: "Registrar toque" }).click();
  await page.waitForTimeout(500);
  const t = banco.tabelas.leads_toques[0];
  ok(t && t.canal === "DM Instagram" && t.proximo_contato === "2026-12-22" && t.lead_id === "a", "toque registrado com canal e próximo contato");
  // Exclusividade: Carla (Proposta) → Fechou na mesma zona que Bia
  await page.locator("#lead-c").getByRole("button", { name: /Fechou/ }).click();
  const caixa = page.locator(".confirmar-caixa");
  await caixa.waitFor();
  ok(/Já há uma loja confirmada nesta zona nesta turma: Loja Bia\. Exclusividade por bairro\/zona — confirmar manualmente\?/.test(await caixa.innerText()), "alerta de exclusividade com a loja da mesma zona");
  ok(await caixa.getByRole("button", { name: "Confirmar mesmo assim" }).isVisible() && await caixa.getByRole("button", { name: "Cancelar" }).isVisible(), "botões Confirmar mesmo assim e Cancelar");
  await caixa.getByRole("button", { name: "Confirmar mesmo assim" }).click();
  await page.waitForTimeout(600);
  ok(banco.tabelas.leads.find((l) => l.id === "c").etapa === "Fechou", "confirmar mesmo assim fecha o lead");
  // Mapa do Respondi
  await page.getByText("Formulários do Respondi que viram lead").click();
  ok(await page.getByText("5KUUbsp3").isVisible(), "mapa formulário → funil aparece");
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/leads-crivo.png", fullPage: true });
  await page.close();
}
await browser.close();
console.log("leads-crivo: tudo certo");
