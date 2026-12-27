// Teste de tela: fusões da área da empresa (Envio 4, 23/12/2026).
// Combinados recebe os rascunhos (com o Liberar); cada grupo do menu vira abas no topo; lembretes moram no Meu dia,
// agrupados, e saem de Conversas da equipe; Montador de conteúdo e a gaveta Programas e ferramentas.
// Rode com o site servido: node testes/fusoes-equipe.mjs [porta]
import { createRequire } from "node:module";
import { aceitarNaTela, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 1100 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const lemb = (id, texto, quando) => ({ id, portal_id: null, texto, quando, responsavel: "u-ca", feito: false, conversa_id: null, criado_por: "u-ca", created_at: "2026-12-19T10:00:00Z", link: null, tipo: null, lead_id: null });
const banco = await simular(page, {
  usuario: { id: "u-ca", email: "ca@teste.com" },
  tabelas: {
    perfis: [{ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", aprova: true, monta: true, conversas_equipe: true, foto: null }],
    portais: [{ id: "A", loja: "Loja Alfa", tipo: "Mentoria", ativo: true, menu_oculto: [], cs_acompanha: true }],
    loja_combinados: [
      { id: "c1", portal_id: "A", texto: "Mandar o caixa toda segunda", quem: "loja", prazo: hoje, status: "rascunho", link: null, impacta: true, excecao_camilla: false },
      { id: "c2", portal_id: "A", texto: "Ver a vitrine", quem: "loja", prazo: hoje, status: "rascunho", link: null, impacta: null, excecao_camilla: false },
    ],
    equipe_lembretes: [lemb("l1", "Turma nova: chamar Ana", hoje), lemb("l2", "Turma nova: chamar Bia", hoje), lemb("l3", "Turma nova: chamar Cris", hoje), lemb("l4", "Ligar para o contador", hoje)],
    equipe_conversas: [], demandas: [], reunioes: [], contratos: [], loja_leituras: [], loja_plano_mes: [], loja_caixa: [], liberacoes_registro: [],
  },
});

await aceitarNaTela(page);
// Combinados: os rascunhos ficam aqui, com o Liberar só para o que está pronto.
await page.goto(`${BASE}/empresa/combinados/?quem=rascunho`);
await page.getByText("Mandar o caixa toda segunda").waitFor({ timeout: 15000 });
ok(await page.locator("[data-liberar-combinado]").count() === 1, "Combinados › Rascunhos: Liberar só no que já tem o impacta respondido");
await page.locator("[data-liberar-combinado]").click();
await page.waitForTimeout(800);
ok(banco.tabelas.loja_combinados.find((c) => c.id === "c1").status === "aberto", "Liberar muda o rascunho para aberto no banco");

// Abas no topo, lidas do menu: Liberações tem uma porta só para liberar (Revisar e liberar), as Leituras e o Histórico.
await page.goto(`${BASE}/equipe/liberado/`);
const abas = page.locator("nav.abas-area");
await abas.waitFor({ timeout: 15000 });
const t = await abas.innerText();
ok(/Revisar e liberar/.test(t) && /Leituras da semana/.test(t) && /Histórico/.test(t), "Liberações: as telas viram abas no topo");

// Meu dia: lembretes agrupados (3 da Turma nova viram 1); Conversas da equipe não lista mais lembretes.
await page.goto(`${BASE}/empresa/cs/`);
await page.locator("[data-lembrete-grupo]").first().waitFor({ timeout: 15000 });
ok(/Turma nova: 3/.test(await page.locator("[data-lembrete-grupo]").first().innerText()), "Meu dia: os 3 lembretes da Turma nova viram um item com a contagem");
ok(/Ligar para o contador/.test(await page.locator("main").innerText()), "Meu dia: o lembrete sozinho continua sozinho");
await page.goto(`${BASE}/equipe/conversas/`);
await page.waitForTimeout(2500);
ok(!/Turma nova: chamar Ana/.test(await page.locator("main").innerText()), "Conversas da equipe: os lembretes saíram (ficam no Meu dia)");

// Menu: Montador de conteúdo e a gaveta Programas e ferramentas.
for (const b of await page.locator("aside button").all()) if ((await b.getAttribute("aria-expanded")) === "false") await b.click().catch(() => {});
const menu = (await page.locator("aside a").allInnerTexts()).map((x) => x.trim());
ok(["Montador", "Fila (subir e revisar)", "Coleções e categorias"].every((x) => menu.includes(x)), "Montador de conteúdo: Montador, Fila e Coleções");
ok(["Selos de atualização", "Programa Brasil", "Ações do Mês"].every((x) => menu.includes(x)), "Programas e ferramentas: nada sumiu do sistema");

await browser.close();
console.log("fusoes-equipe: tudo certo");
