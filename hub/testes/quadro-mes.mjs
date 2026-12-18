// Teste de tela: quadro do mês no Início da consultoria ("Tudo de <mês> está aqui") e o atalho.
// Rode com o site servido: node testes/quadro-mes.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const mes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date()).slice(0, 7);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1400 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("erro na página:", e.message, (e.stack||"").split("\n").slice(0,4).join(" | ")));
const l = lojaBase({ tipo: "Consultoria" });
await simular(page, { tabelas: { ...l.tabelas, loja_equipe: [{ id: "e1", portal_id: l.portal, nome: "Bia Teste", funcao: "Vendedora", ativo: true, loja: "" }],
  consultoria: [{ portal_id: l.portal, dados: { duracao: 6, inicio: "2026-09-18", fim: "2027-03-18", meses: [], frentes: [], como: [],
    quadro_mes: { mes, feito: ["A lista de clientes foi dividida entre a equipe."], acelerar: [{ texto: "Fechar o caixa todo dia.", link: "/gestao/caixa" }], plano: [{ texto: "A campanha do mês.", link: "/campanha" }] } } }],
  consultoria_acoes: [], consultoria_entregas: [], consultoria_materiais: [],
  loja_combinados: [
    { id: "c1", portal_id: l.portal, texto: "Combinado novo do mês", quem: "loja", prazo: null, status: "aberto", origem: "plano" },
    { id: "c2", portal_id: l.portal, texto: "Combinado antigo substituído", quem: "loja", prazo: null, status: "substituido", origem: "entrega" },
  ],
} });
await page.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, l.portal);
await page.goto(`${BASE}/inicio/`);
await page.getByText(/está aqui/).first().waitFor({ timeout: 15000 });
// Nasce fechado: só o título com o triângulo.
await page.waitForTimeout(800);
ok(!/O que já foi feito/.test(await page.locator("main").innerText()), "o quadro nasce fechado");
await page.screenshot({ path: process.env.PRINT_FECHADO ?? "/tmp/quadro-mes-fechado.png", fullPage: false });
await page.locator("#mes button[aria-expanded]").click();
// O Início agora carrega a direção do dia junto: espera os combinados do quadro chegarem.
await page.locator("#mes").getByText("Combinado novo do mês").first().waitFor({ timeout: 10000 }).catch(() => undefined);
const t = await page.locator("main").innerText();
ok(/O que já foi feito/.test(t) && /O que acelerar/.test(t), "o quadro mostra o feito e o que acelerar");
ok(!/Seus combinados com a Camilla/.test(t), "o bloco separado dos combinados sai do Início");
ok(/Tudo de /.test(t), "o atalho do mês aparece");
ok(/Combinado novo do mês/.test(t) && !/substituído/.test(t), "o combinado entra no quadro e o substituído não aparece");
ok(await page.locator("#mes input[type=checkbox]").count() === 1, "o combinado tem o quadradinho de feito dentro do quadro");
await page.screenshot({ path: process.env.PRINT ?? "/tmp/quadro-mes.png", fullPage: false });
// Ao voltar, nasce fechado de novo; pelo atalho (#mes) abre sozinho.
await page.goto(`${BASE}/inicio/`);
await page.getByText(/está aqui/).first().waitFor({ timeout: 15000 });
await page.waitForTimeout(800);
ok(await page.locator("#mes input[type=checkbox]").count() === 0, "ao voltar ao Início, o quadro está fechado de novo");
await page.goto(`${BASE}/inicio/#mes`);
await page.getByText(/O que já foi feito/).first().waitFor({ timeout: 15000 });
ok(true, "pelo atalho (#mes) o quadro abre sozinho");
await browser.close();
