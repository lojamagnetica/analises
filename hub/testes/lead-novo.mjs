// Teste de tela: aviso de lead novo no Meu dia (contador no menu até o primeiro contato). Rode com o `next dev` ligado: node testes/lead-novo.mjs [porta]
import { createRequire } from "node:module";
import { simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, m) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const lead = { id: "l1", nome: "Ana Teste", loja: "Loja Teste", whatsapp: "81999990000", funil: "consultoria", origem: "Aplicação da Consultoria", temperatura: "quente", etapa: "Novo", crivo: "Aprovada" };
const lead2 = { id: "l2", nome: "Bia Crivo", loja: "Loja Bia", whatsapp: "81988880000", funil: "presencial", origem: "Respondi", temperatura: null, etapa: "Novo", crivo: "A validar" };
const banco = await simular(page, { usuario: { id: "u-cl", email: "cl@t.com" }, tabelas: {
  perfis: [{ id: "u-cl", nome: "Claudia", email: "cl@t.com", papel: "equipe", aprova: false, portal_id: null }],
  leads: [lead, lead2],
  equipe_lembretes: [
    { id: "e1", portal_id: null, texto: "🔥 Consultoria QUENTE: chamar Ana Teste", quando: "2026-12-18", responsavel: "u-cl", feito: false, criado_por: "Respondi", created_at: "2026-12-18T12:00:00Z", link: "/equipe/comercial/leads?lead=l1", tipo: "lead_novo", lead_id: "l1", lead },
    { id: "e3", portal_id: null, texto: "Lead novo para o crivo · Formação: Bia Crivo (Loja Bia)", quando: "2026-12-18", responsavel: "u-cl", feito: false, criado_por: "Respondi", created_at: "2026-12-18T11:00:00Z", link: "/equipe/comercial/leads?lead=l2", tipo: "lead_novo", lead_id: "l2", lead: lead2 },
    { id: "e2", portal_id: null, texto: "Lembrete comum", quando: "2026-12-18", responsavel: "u-cl", feito: false, criado_por: "Claudia", created_at: "2026-12-18T12:00:00Z", link: null, tipo: null, lead_id: null },
  ],
} });
await page.goto(`${BASE}/empresa/cs/`);
await page.getByRole("heading", { name: /Lead novo/ }).waitFor();
ok(await page.getByText("Ana Teste").first().isVisible(), "lead novo em destaque no Meu dia");
ok(await page.locator(".contador-nav").first().textContent() === "2", "contador mostra 2");
ok(await page.getByRole("link", { name: "Bia Crivo" }).getAttribute("href").then((h) => h.includes("lead=l2")), "nome do lead abre o cartão do lead");
await page.getByRole("button", { name: "Visto" }).click();
await page.waitForTimeout(600);
ok(banco.tabelas.equipe_lembretes.find((l) => l.id === "e3").feito === true, "lead A validar: Visto fecha o aviso");
ok(banco.tabelas.leads[1].etapa === "Novo", "Visto não move o lead do crivo");
ok(await page.getByText("🔥 Consultoria QUENTE: chamar Ana Teste").count() === 1, "não repete o lead nos lembretes comuns");
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/lead-novo.png" });
await page.getByRole("button", { name: "Primeiro contato feito" }).click();
await page.waitForTimeout(600);
ok(banco.tabelas.leads[0].etapa === "Conversando", "lead vai para Conversando");
ok(banco.tabelas.equipe_lembretes.find((l) => l.id === "e1").feito === true, "aviso fica feito");
await browser.close();
console.log("lead-novo: tudo certo");
