// Teste de tela: Plano de acompanhamento 2026 (Empresa). Lojas por data de fim, marcos com situação, valores escondidos, editar.
// Rode com o `next dev` ligado: node testes/plano-2026.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const hojeIso = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const mais = (n) => new Date(Date.parse(hojeIso) + n * 86_400_000).toISOString().slice(0, 10);
const portal = (id, loja, fim) => ({ id, loja, responsavel: "", whatsapp: "", email: "", tipo: "Mentoria", inicio: null, ativo: true,
  fichas: { situacao: "Em andamento", plano_id: "p1" }, contratos: [{ id: "c" + id, portal_id: id, plano_id: "p1", inicio: mais(-90), fim, valor: 3000, status: "Ativo" }] });
const banco = await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
  perfis: [{ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true }],
  portais: [portal("A", "Loja Um", mais(20)), portal("B", "Loja Dois", mais(120))],
  planos: [{ id: "p1", nome: "Start", tipo: "Mentoria", meses: 4, ordem: 1 }],
  acompanhamento_lojas: [
    { portal_id: "A", dor: "Estoque parado de R$ 50 mil", desejo: "Vender mais", entrega: "Liquidação", obs: null, marcos: [
      { id: "m1", data: mais(-3), quando: "x", texto: "Marco que passou", feito: false },
      { id: "m2", data: mais(3), quando: "y", texto: "Marco da semana", feito: false }] },
  ],
  acompanhamento_geral: [{ id: "2026", conteudo: { resumo: ["Resumo de teste"], dores: [{ dor: "Carteira parada", lojas: "2", exemplos: "ex" }], desejos: [], rotina: ["Toda segunda"], decisoes: [{ id: "d1", texto: "Decidir X", feito: false }] } }],
  fichas: [], contratos: [], solicitacoes: [], fin_config: [], fin_lancamentos: [], fin_fixas: [],
} });
await page.goto(`${BASE}/empresa/plano-2026/`);
await page.getByText("Loja Um").first().waitFor();
const texto = () => page.locator("main").innerText();
ok((await texto()).toLowerCase().indexOf("loja um") < (await texto()).toLowerCase().indexOf("loja dois"), "quem acaba primeiro vem primeiro");
ok((await texto()).includes("conversa de renovação"), "contrato a 20 dias pede a conversa de renovação");
ok((await texto()).includes("atrasado") && (await texto()).includes("esta semana"), "marcos com situação (atrasado, esta semana)");
ok(!(await texto()).includes("50 mil"), "valores em R$ escondidos ao abrir");
await page.getByRole("button", { name: "Mostrar os valores" }).click();
ok((await texto()).includes("R$ 50 mil"), "um clique mostra os valores");
await page.getByText("y: Marco da semana").click();
await page.waitForTimeout(300);
ok(banco.tabelas.acompanhamento_lojas[0].marcos.find((m) => m.id === "m2").feito === true, "marcar o marco salva no banco");
await page.getByRole("button", { name: "Montar o plano" }).click();
await page.locator("textarea").first().fill("Dor nova");
await page.getByRole("button", { name: "+ Marco" }).click();
await page.locator("input[type=text]").last().fill("Primeiro marco");
await page.getByRole("button", { name: "Salvar" }).click();
await page.getByText("Dor nova").waitFor();
ok(banco.tabelas.acompanhamento_lojas.some((l) => l.portal_id === "B" && l.marcos.length === 1), "montar o plano de uma loja sem plano");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/plano-2026.png", fullPage: true });
await page.getByRole("button", { name: "Rotina e decisões" }).click();
await page.getByText("Decidir X").click();
await page.waitForTimeout(300);
ok(banco.tabelas.acompanhamento_geral[0].conteudo.decisoes[0].feito === true, "decisão marcada fica salva");
await page.goto(`${BASE}/empresa/`);
await page.getByText("Baixar planilha").waitFor();
ok((await page.locator(".plano-tabela tbody tr").count()) === 2, "o Painel mostra a planilha do plano, uma linha por loja");
ok((await texto()).includes("Marco que passou"), "o marco atrasado aparece na planilha");
await page.locator(".plano-marco", { hasText: "Marco que passou" }).locator("input").click();
await page.waitForTimeout(300);
ok(banco.tabelas.acompanhamento_lojas[0].marcos.find((m) => m.id === "m1").feito === true, "marcar na planilha salva no banco");
await page.locator(".plano-cel").first().click();
await page.locator(".plano-tabela textarea").fill("Dor editada na planilha");
await page.getByText("Baixar planilha").click();
await page.waitForTimeout(300);
ok(banco.tabelas.acompanhamento_lojas[0].dor === "Dor editada na planilha", "editar a dor direto na planilha salva");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/painel-com-plano.png", fullPage: true });
await browser.close();
console.log("plano-2026: tudo certo");
