// Teste de tela: Diagnóstico de estoque com o estado de cada envio (recebido → em leitura → análise gerada, ou o motivo)
// e o histórico das fotos por data (a nova vira a vigente; a anterior continua acessível). Por loja (trava de loja).
// Rode com o site servido: node testes/estoque-historico.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1800 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const l = lojaBase({ tipo: "Consultoria" });
const P = l.portal;
l.tabelas.portais[0].lojas = ["Morena", "Men"];
const foto = (id, loja, data, custo, arquivo) => ({ id, portal_id: P, loja, data, criado_em: `${data}T12:00:00Z`, valor_custo: custo, valor_venda: null, pecas: 100, produtos: 1, arquivo, completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0 });
const arqNovo = `${P}/gestao/morena/2026-12-14/estoque_linha__1797765589325-Estoque_feminino.pdf`;
const arqRuim = `${P}/gestao/morena/2026-12-14/estoque_linha__1797765500000-foto_cortada.jpg`;
await simular(page, {
  tabelas: { ...l.tabelas,
    loja_estoque_foto: [foto("f1", "Morena", "2026-12-14", 921202.58, "velho"), foto("f2", "Morena", "2026-12-20", 952668.49, arqNovo), foto("f3", "Men", "2026-12-20", 439126.95, "men")],
    loja_relatorios_lidos: [{ arquivo: arqNovo, portal_id: P, legivel: true, motivo: "Lista de produtos legível.", linhas: 1 }, { arquivo: arqRuim, portal_id: P, legivel: false, motivo: "A foto está cortada.", linhas: 0 }],
  },
  rpc: { envios_quem: (a) => (a.p_prefixos.some((p) => p.includes("/gestao/morena/")) ? [{ caminho: arqNovo, em: "2026-12-20T11:19:48Z", por: null }, { caminho: arqRuim, em: "2026-12-20T11:10:00Z", por: null }] : []) },
});
await page.addInitScript((id) => { try { localStorage.setItem(`loja-foco:${id}`, "Morena"); } catch {} }, P);
await page.goto(`${BASE}/estoque/`);
await page.getByText("Histórico por data").first().waitFor({ timeout: 15000 });
let t = await page.locator("main").innerText();
ok(/952\.668/.test(t) && !/439\.126/.test(t), "Morena marcada: o número é o da Morena (sem o da Men)");
ok(/20\/12 · vigente/.test(t) && /14\/12/.test(t), "histórico com a foto vigente (20/12) e a anterior (14/12)");
ok(/análise gerada/.test(t) && /Foto gerada: estoque de 20\/12/.test(t), "o envio de 20/12 mostra a análise gerada, com a data");
ok(/falhou/.test(t) && /A foto está cortada/.test(t), "o envio que falhou mostra o motivo");
await page.getByRole("button", { name: /14\/12/ }).first().click();
await page.waitForTimeout(1500);
t = await page.locator("main").innerText();
ok(/921\.202|921\.203/.test(t) && /Você está vendo a foto de 14\/12/.test(t), "clicar em 14/12 mostra a foto anterior, guardada");
await page.getByText("Voltar para a foto vigente").click();
await page.waitForTimeout(1500);
t = await page.locator("main").innerText();
ok(/952\.668/.test(t) && !/Você está vendo a foto de/.test(t), "e volta para a vigente");
await browser.close();
console.log("estoque-historico: tudo certo");
