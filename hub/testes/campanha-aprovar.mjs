// Teste de tela: aprovar a campanha no Hub (/campanha/aprovar), antes da liberação. Quem decide lê a campanha inteira e
// responde ponto a ponto; quem gerencia só lê; sem copiar nada; e quem entra pelo link sem sessão volta para ele.
// Rode com o site servido: node testes/campanha-aprovar.mjs [porta] [pasta-para-prints] [json com livro e pontos]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINTS = process.argv[3];
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const real = process.argv[4] ? JSON.parse(readFileSync(process.argv[4], "utf8")) : null;
const livro = real?.livro ?? [
  { id: "1", fundo: "navy capa", capitulo: "", titulo: "Capa", html: '<div class="mid"><div class="big">AURORA</div></div>' },
  { id: "2", fundo: "", capitulo: "01 · A oferta", titulo: "O que a cliente ganha", html: '<div class="in"><div class="ey">01</div><h1>O que a cliente ganha</h1><p onclick="window.furou=1">Kit por <mark>[valor]</mark></p><img src="x" onerror="window.furou=1"><script>window.furou=1</script></div>' },
];
const pontos = real?.pontos ?? [{ n: 1, grupo: "A campanha", titulo: "Nome", proposta: "AURORA", pede: "" }, { n: 2, grupo: "As ofertas", titulo: "Kit", proposta: "Preço único", pede: "Até quantos reais" }];
const browser = await chromium.launch();
const l = lojaBase();

async function abrir({ gerente = false, largura = 390, caminho = "/campanha/aprovar/", equipe = false, guardado = l.portal } = {}) {
  const page = await browser.newPage({ viewport: { width: largura, height: 844 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(20000);
  const erros = []; page.on("pageerror", (e) => erros.push(e.message));
  const a = { campanha: { id: "camp1", portal_id: l.portal, nome: "AURORA", chamada: "", inicio: "2027-01-01", fim: "2027-01-31", status: "rascunho",
    antes: [{ id: "a1", titulo: "Decidir os valores", ate: "29/12", texto: "Falta [valor]." }],
    dias: { "semana-1": { destaque: "**Preparo:** deixar tudo pronto." }, "2027-01-02": { itens: [{ id: "p1", titulo: "Post 1", texto: "Kit por R$ [valor]" }, { id: "p2", titulo: "Post 2", texto: "Oi, [nome]!" }] } } },
    aberta: true, livro, pontos, respostas: {}, enviada_em: null, enviada_por: null, pode_responder: !gerente };
  const rpc = {
    campanha_aprovacao_abrir: (x) => (x.p_portal === l.portal ? a : null),
    campanha_aprovacao_responder: (x) => (a.respostas = { ...a.respostas, [x.p_n]: { r: x.p_r, obs: x.p_obs } }),
    campanha_aprovacao_enviar: () => (a.enviada_em = "2026-12-28T12:00:00Z"),
  };
  const tabelas = structuredClone(l.tabelas);
  if (gerente) Object.assign(tabelas.perfis[0], { so_caixa: true, gerente: true });
  if (equipe) {
    Object.assign(tabelas.perfis[0], { papel: "equipe", portal_id: null, aprova: true, monta: true });
    tabelas.portais.push({ ...tabelas.portais[0], id: "p-outra", loja: "OUTRA" });
    tabelas.campanha_aprovacao = [{ campanha_id: "camp1", portal_id: l.portal, created_at: "2026-12-27T00:00:00Z" }];
  }
  const banco = await simular(page, { tabelas, rpc });
  await page.addInitScript((id) => { try { if (id && !localStorage.getItem("lm_portal")) localStorage.setItem("lm_portal", id); } catch {} }, guardado);
  await page.goto(BASE + caminho);
  return { page, banco, a, erros };
}
const larga = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const foto = async (page, nome) => { if (PRINTS) await page.screenshot({ path: `${PRINTS}/${nome}.png`, fullPage: true }); };

// 1) Quem decide, no celular: lê o livro, o Antes, as Semanas e responde.
{
  const { page, banco, erros } = await abrir();
  await page.locator(".lv-f").first().waitFor();
  ok(await page.locator(".lv-f").count() === livro.length, "todas as folhas do livro aparecem, na ordem");
  ok(!(await page.evaluate(() => window.furou)), "o HTML do livro não executa nada");
  ok(await larga(page) <= 0, "o livro cabe na largura do celular");
  await foto(page, "pedro-livro");
  await page.getByRole("tab", { name: "Antes" }).click();
  ok(/Decidir os valores/.test(await page.locator("main").innerText()), "o Antes mostra os passos");
  await page.getByRole("tab", { name: "Semanas" }).click();
  await page.getByText("Post 1").click();
  const t = await page.locator("main").innerText();
  ok(/falta decidir/.test(t) && /texto pronto/.test(t), "as Semanas separam o que falta decidir do texto pronto");
  ok(await page.getByRole("button", { name: /copiar/i }).count() === 0, "não há botão de copiar antes da liberação");
  await foto(page, "pedro-semanas");
  await page.getByRole("tab", { name: /Aprovar/ }).click();
  const enviar = page.getByRole("button", { name: "Enviar para a Camilla" });
  ok(await enviar.isDisabled(), "só envia com todos os pontos respondidos");
  for (const p of pontos) {
    const cx = page.locator(`[data-ponto="${p.n}"]`);
    await cx.getByRole("button", { name: p.n === 2 ? "Não dá" : "Aprovo" }).click();
    await cx.getByText(/Salvo|Falta preencher/).first().waitFor();
  }
  await page.locator('[data-ponto="2"] textarea').fill("até R$ 99");
  await page.locator('[data-ponto="2"] textarea').blur();
  await page.waitForTimeout(400);
  ok(banco.chamadas.some((c) => c.rpc === "campanha_aprovacao_responder" && c.args.p_n === 2 && c.args.p_r === "nao_da" && c.args.p_obs === "até R$ 99"), "a observação grava junto com a resposta");
  ok(await larga(page) <= 0, "a aprovação cabe na largura do celular");
  await foto(page, "pedro-aprovar");
  await enviar.click();
  await page.getByText(/Respostas enviadas para a Camilla/).waitFor();
  ok(true, "enviar avisa que chegou");
  ok(!erros.length, "nenhum erro na página" + erros.join(" | "));
  await page.close();
}
// 2) Quem gerencia: abre a mesma página, só para ler.
{
  const { page } = await abrir({ gerente: true, caminho: "/campanha/aprovar/?aba=aprovar" });
  await page.getByText("Quem responde é o responsável pela loja", { exact: false }).waitFor();
  ok(await page.getByRole("button", { name: /Aprovo|Não dá|Enviar/ }).count() === 0, "quem gerencia lê e não responde");
  await foto(page, "gerente-aprovar");
  await page.close();
}
// 3) No computador.
{
  const { page } = await abrir({ largura: 1200 });
  await page.locator(".lv-f").first().waitFor();
  ok(await larga(page) <= 0, "o livro cabe no computador");
  await foto(page, "computador-livro");
  await page.close();
}
// 4) Pelo link, sem sessão: guarda o endereço para voltar depois da senha.
{
  const page = await browser.newPage();
  await page.goto(`${BASE}/campanha/aprovar/?aba=aprovar`);
  await page.waitForURL(/\/login/);
  ok((await page.evaluate(() => localStorage.getItem("lm_depois_login"))) === "/campanha/aprovar/?aba=aprovar", "depois da senha, volta para o link da aprovação");
  await page.close();
}
// 5) Equipe pelo link, sem portal aberto ou com outra loja aberta: cai na loja da campanha, nunca na Empresa.
for (const [guardado, caso] of [[null, "sem portal aberto"], ["p-outra", "com outra loja aberta"]]) {
  const { page } = await abrir({ equipe: true, guardado });
  await page.locator(".lv-f").first().waitFor();
  ok(/campanha\/aprovar/.test(page.url()), `a equipe ${caso} abre a campanha pelo link`);
  await page.close();
}
await browser.close();
