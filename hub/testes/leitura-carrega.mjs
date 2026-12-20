// Teste de tela: a Leitura da loja carrega sempre. Se a carga falhar, aparece um erro claro com "Tentar de novo"
// e a página NUNCA redireciona sozinha (portal que não carregou não é "sem portal"). Na equipe, a Leitura publicada
// sobe para o topo do Resumo, em verde, com os botões de gestão (Editar e Recolher).
// Rode com o site servido: node testes/leitura-carrega.mjs [porta] [pasta-dos-prints]
import { createRequire } from "node:module";
import { lojaBase, simular, aceitarNaTela, URL_SUPABASE } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINTS = process.argv[3] ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const seg = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
// A semana que a equipe revisa (no domingo, já a da segunda seguinte), como semanaDaLeitura.
const semEquipe = (() => { const d = new Date(); if (d.getDay() === 0) d.setDate(d.getDate() + 1); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
const browser = await chromium.launch();
const l = lojaBase();
const leitura = { id: "lt1", portal_id: l.portal, semana: seg, texto: "Semana boa: o sábado puxou a venda.", acoes: [{ t: "Mandar o pós-venda", feita: false }], autor_nome: "Camilla", publicada: true, rascunho: null, updated_at: seg, tipo: "leitura" };

// 1) Falha ao carregar o portal: erro claro, sem redirecionar; "Tentar de novo" carrega.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  await simular(page, { tabelas: { ...structuredClone(l.tabelas), loja_leituras: [leitura] } });
  let falhar = true;
  await page.route(`${URL_SUPABASE}/rest/v1/portais*`, (route) => (falhar ? route.fulfill({ status: 503, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ message: "serviço indisponível" }) }) : route.fallback()));
  await page.goto(`${BASE}/leitura/`);
  await page.getByText("Não deu para abrir o Hub agora").waitFor({ timeout: 15000 });
  await page.waitForTimeout(2500);
  ok(page.url().includes("/leitura"), "carga falhou: a página não redirecionou");
  ok(await page.getByRole("button", { name: "Tentar de novo" }).count() === 1, "erro claro com Tentar de novo");
  falhar = false;
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await page.getByText("Semana boa: o sábado puxou a venda.").first().waitFor({ timeout: 15000 });
  ok(page.url().includes("/leitura"), "Tentar de novo carrega a Leitura publicada na mesma página");
  await page.screenshot({ path: `${PRINTS}/leitura-loja.png`, fullPage: true });
  await page.close();
}
// 2) Falha numa consulta da página: tela de erro da página com Tentar de novo (nunca Carregando sem fim).
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  await simular(page, { tabelas: { ...structuredClone(l.tabelas), loja_leituras: [leitura] } });
  let falhar = true;
  await page.route(`${URL_SUPABASE}/rest/v1/loja_leituras*`, (route) => (falhar ? route.fulfill({ status: 500, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ message: "tempo esgotado" }) }) : route.fallback()));
  await page.goto(`${BASE}/leitura/`);
  await page.getByText(/não abriu|Não deu para abrir/).first().waitFor({ timeout: 20000 }).catch(() => undefined);
  const t = await page.locator("body").innerText();
  ok(page.url().includes("/leitura"), "consulta falhou: continua na Leitura");
  ok(/Tentar de novo/.test(t), "mostra o erro com Tentar de novo (nunca a página vazia)");
  await page.close();
}
// 3) Equipe: a publicada sobe para o topo, em verde, com Editar e Recolher.
{
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
    perfis: [{ id: "u-ca", nome: "Camilla Ribeiro", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true }],
    portais: [
      { id: "p1", loja: "Loja Azul", tipo: "Mentoria", ativo: true, cs_acompanha: true },
      { id: "p2", loja: "Loja Verde", tipo: "Mentoria", ativo: true, cs_acompanha: true },
    ],
    loja_leituras: [
      { id: "l1", portal_id: "p1", semana: semEquipe, texto: "Rascunho da Azul.", acoes: [], autor_nome: "Hub", publicada: false, rascunho: { texto: "Rascunho da Azul.", acoes: [] }, updated_at: seg },
      { id: "l2", portal_id: "p2", semana: semEquipe, texto: "Leitura publicada da Verde.", acoes: [], autor_nome: "Camilla", publicada: true, rascunho: null, updated_at: seg },
    ],
    loja_caixa: [], leitura_exemplos: [], loja_numeros_semana: [], loja_combinados: [],
  } });
  await aceitarNaTela(page);
  await page.goto(`${BASE}/equipe/leituras/`);
  await page.locator('[data-loja="p2"]').waitFor({ timeout: 15000 });
  const linhas = page.locator("[data-loja]");
  ok(await linhas.first().getAttribute("data-loja") === "p2", "a liberada está no topo do Resumo");
  ok(/leitura-liberada/.test(await linhas.first().getAttribute("class")), "em verde");
  const verde = linhas.first();
  ok(await verde.getByRole("button", { name: "Editar" }).count() === 1 && await verde.getByRole("button", { name: "Recolher" }).count() === 1, "a publicada mantém Editar e Recolher");
  await page.screenshot({ path: `${PRINTS}/leituras-resumo.png`, fullPage: true });
  await verde.getByRole("button", { name: "Recolher" }).click();
  await page.waitForTimeout(800);
  const l2 = banco.tabelas.loja_leituras.find((x) => x.id === "l2");
  ok(l2.publicada === false && l2.texto === "Leitura publicada da Verde.", "recolher volta para rascunho e guarda o texto");
  ok(await page.locator('[data-loja="p2"]').getByRole("button", { name: "Liberar" }).count() === 1, "recolhida pode ser liberada de novo");
  await page.getByRole("button", { name: "Loja por loja" }).click();
  await page.close();
}
await browser.close();
console.log("leitura-carrega: tudo certo");
