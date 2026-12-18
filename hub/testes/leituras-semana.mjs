// Teste de tela: Leituras da semana (a Camilla passa loja por loja e publica a visão dela). Rode com o `next dev` ligado: node testes/leituras-semana.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const seg = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
const menos = (n) => { const d = new Date(`${seg}T12:00:00`); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const banco = await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
  perfis: [{ id: "u-ca", nome: "Camilla Ribeiro", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true }],
  portais: [
    { id: "p1", loja: "Loja Azul", tipo: "Mentoria", ativo: true, cs_acompanha: true, whatsapp: "81999990000", responsavel: "Ana" },
    { id: "p2", loja: "Loja Verde", tipo: "Mentoria", ativo: true, cs_acompanha: true, whatsapp: null, responsavel: "Bia" },
    { id: "p3", loja: "Loja Fora", tipo: "Mentoria", ativo: true, cs_acompanha: false },
  ],
  loja_leituras: [{ id: "l1", portal_id: "p1", semana: seg, texto: "Semana boa, o sábado puxou.", acoes: [{ t: "Mandar o pós-venda", feita: false }, { t: "Equipe: Até quarta (16/12), converse com a vendedora nesta ordem:\n- O número: o P.A. caiu de 3,39 para 2,16.\n- A força dela: é quem mais atende.\n- O combinado sai dela: o P.A. que ela faz até sábado.", feita: false }], autor_nome: "Hub", publicada: false, rascunho: { texto: "Semana boa, o sábado puxou.", acoes: ["Mandar o pós-venda"], para_camilla: "Sábado foi 40% da semana." }, updated_at: seg }],
  loja_caixa: [1, 2, 3, 4, 5, 6].map((i) => ({ portal_id: "p1", dia: menos(7 - i + 1), faturamento: 1000 })),
  leitura_exemplos: [], loja_numeros_semana: [],
} });
await page.goto(`${BASE}/equipe/leituras/`);
await page.getByRole("heading", { name: "Leituras da semana" }).waitFor();
await page.getByText("Sábado foi 40% da semana.").waitFor();
ok(await page.getByText("Loja Fora").count() === 0, "só as lojas do acompanhamento");
ok(await page.getByRole("button", { name: /Revisar|Marcar reunião/ }).count() === 0, "sem Revisar e sem Marcar reunião");
ok((await page.locator("textarea").first().inputValue()).includes("sábado puxou"), "a visão começa do rascunho do Hub");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/leituras-semana.png", fullPage: true });
await page.locator("textarea").first().fill("Minha visão: o sábado puxou, agora a semana toda.");
await page.getByRole("button", { name: "Publicar e ir para a próxima loja" }).click();
await page.getByRole("heading", { name: "Loja Verde" }).waitFor();
const l = banco.tabelas.loja_leituras.find((x) => x.portal_id === "p1");
ok(l.publicada && l.texto.startsWith("Minha visão") && l.autor_nome === "Camilla", "publica com a visão da Camilla e vai para a próxima loja");
ok(await page.locator("aside a", { hasText: "Leituras da semana" }).count() === 1, "está no menu");
await browser.close();
console.log("leituras-semana: tudo certo");
