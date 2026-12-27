// Teste de tela: carrossel de looks (várias peças na mesma imagem). A peça entra solta, sem fundo; lugar vazio não sai na
// imagem; cada slide pode ter outro modelo; tudo baixa na ordem. Usa os .html de supabase/modelos-looks/.
// Rode com o `next dev` ligado: node testes/carrossel-de-looks.mjs [porta] [pasta-dos-prints] [pasta-com-fotos]
import { createRequire } from "node:module";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { URL_SUPABASE, aceitarNaTela, conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const [PRINTS, FOTOS] = process.argv.slice(3);
const ok = (c, m) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };
const dir = new URL("../supabase/modelos-looks/", import.meta.url);
const modelos = readdirSync(dir).sort().map((f, i) => {
  const html = readFileSync(new URL(f, dir), "utf8"), d = JSON.parse(html.match(/id="modelo">([\s\S]*?)<\/script>/)[1]);
  return { id: `d${i + 1}`, ...d, html, liberado: true, situacao: "aprovado", objetivo: "desejo", categoria: null, segmentos_extra: [], logo_preset: "" };
});
const browser = await chromium.launch();
const pinta = await browser.newPage();
const desenho = (fundo, peca) => pinta.evaluate(([f, p]) => {
  const c = document.createElement("canvas"); c.width = 600; c.height = 750; const t = c.getContext("2d");
  t.fillStyle = f; t.fillRect(0, 0, 600, 750); t.fillStyle = p; t.beginPath(); t.ellipse(300, 375, 150, 280, 0, 0, 7); t.fill();
  return c.toDataURL("image/png").split(",")[1];
}, [fundo, peca]);
const foto = async (n, cor) => { for (const e of ["png", "jpg"]) if (FOTOS && existsSync(`${FOTOS}/${n}.${e}`)) return readFileSync(`${FOTOS}/${n}.${e}`); return Buffer.from(await desenho("#ffffff", cor), "base64"); };
const F = { vestido: await foto("vestido", "#d9b23a"), oculos: await foto("oculos", "#402010"), calcado: await foto("calcado", "#5a2f1c"), bolsa: await foto("bolsa", "#c9a063"), brinco: await foto("brinco", "#d4a017"), camisa: await foto("camisa", "#3a5a90") };
const cheia = Buffer.from(await pinta.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 600; const t = c.getContext("2d"); const g = t.createLinearGradient(0, 0, 600, 600); g.addColorStop(0, "#123456"); g.addColorStop(1, "#e0a060"); t.fillStyle = g; t.fillRect(0, 0, 600, 600); return c.toDataURL("image/png").split(",")[1]; }), "base64");

async function abrir(modelo, viewport) {
  const ctx = await browser.newContext({ ...(viewport ?? { viewport: { width: 1360, height: 1000 } }), acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  // Guarda os avisos da tela antes de o teste fechar cada um.
  await page.addInitScript(() => { window.__avisos = []; new MutationObserver(() => { const c = document.querySelector(".confirmar-caixa"); if (c) window.__avisos.push(c.textContent); }).observe(document, { childList: true, subtree: true }); });
  await aceitarNaTela(page);
  const l = lojaBase();
  const banco = await simular(page, { tabelas: { ...l.tabelas, ...conteudoLiberado(l.portal), modelos_mes: [], modelos_carrossel: [], loja_posts: [], plano_mensal_itens: [], loja_fotos_peca: [], modelos_design: modelos,
    loja_montadores: [], loja_marca_kit: [{ portal_id: l.portal, cores: [], fontes: [], identidade: { cores: { fundo: "#F3F1EC", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#2B2422" }, letra_apoio: "montserrat" } }] } });
  // O tratamento desligado (sem a chave): o carrossel funciona do mesmo jeito com foto de fundo liso.
  await page.route(`${URL_SUPABASE}/functions/v1/foto-manequim`, (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: '{"ligado":false}' }));
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-segmento-aba=todos]").click({ timeout: 20000 });
  await page.locator("[data-secao=looks]").click();
  await page.getByRole("button", { name: `Abrir o modelo ${modelo}`, exact: true }).click();
  const area = page.locator("#biblioteca-editor");
  await area.getByText("+ Próximo slide").waitFor();
  const por = async (rotulo, buffer) => {
    const lugar = area.locator("div", { has: page.locator(`xpath=./b[text()="${rotulo}"]`) }).last();
    await lugar.locator("input[type=file]").setInputFiles({ name: "peca.png", mimeType: "image/png", buffer });
  };
  const quadro = () => area.frameLocator("iframe").first();
  const fundoDe = (campo) => quadro().locator(`[data-campo="${campo}"]`).evaluate((e) => e.style.backgroundImage.slice(0, 26));
  return { ctx, page, banco, area, por, quadro, fundoDe };
}
const alfaEm = (page, b64, x, y) => page.evaluate(async ([s, i, j]) => { const im = new Image(); im.src = s; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const t = c.getContext("2d"); t.drawImage(im, 0, 0); return [...t.getImageData(i * (c.width - 1), j * (c.height - 1), 1, 1).data]; }, [b64, x, y]);

{
  const t = await abrir("Fundo liso com linha guia");
  await t.por("Peça principal", F.vestido); await t.por("Óculos", F.oculos); await t.por("Calçado", F.calcado); await t.por("Bolsa", F.bolsa);
  await t.page.waitForTimeout(800);
  ok((await t.fundoDe("peca1")).includes("image/png"), "a peça entra solta, em PNG");
  if (!FOTOS) {
    const src = await t.quadro().locator('[data-campo="peca1"]').evaluate((e) => e.style.backgroundImage.slice(5, -2));
    ok((await alfaEm(t.page, src, 0, 0))[3] === 0 && (await alfaEm(t.page, src, 0.5, 0.5)).join() === "217,178,58,255", "sem fundo em volta e com a cor da peça igual");
  }
  await t.por("Segunda peça", cheia);
  await t.page.waitForFunction(() => window.__avisos?.some((a) => a.includes("não dá para soltar a peça")));
  ok(!(await t.fundoDe("peca2")), "foto com coisas no fundo: avisa e não entra como um quadrado");
  await t.area.getByText("+ Próximo slide").click();
  await t.area.getByRole("button", { name: "Look com foto de clima", exact: true }).click();
  await t.page.waitForTimeout(600);
  await t.area.getByRole("button", { name: "Baixar os 2 slides" }).click();
  await t.page.getByText("O slide 2 ainda está sem peças").waitFor();
  ok(true, "slide sem peças não é baixado: avisa qual é");
  await t.por("Peça de cima", F.camisa); await t.por("Óculos", F.oculos); await t.por("Brinco", F.brinco); await t.por("Bolsa", F.bolsa); await t.por("Foto do cenário", cheia);
  await t.page.waitForTimeout(800);
  ok((await t.fundoDe("foto")).includes("image/jpeg"), "a foto do cenário entra inteira, sem recorte");
  if (PRINTS) await t.area.screenshot({ path: `${PRINTS}/looks-computador.png` });
  await t.area.getByRole("tab", { name: /^1 ·/ }).click(); await t.page.waitForTimeout(600);
  ok((await t.fundoDe("peca1")).includes("image/png"), "voltar ao slide 1 mantém as peças");
  const baixados = []; t.page.on("download", (d) => baixados.push(d));
  await t.area.getByRole("button", { name: "Baixar os 2 slides" }).click();
  for (let i = 0; i < 60 && baixados.length < 2; i++) await t.page.waitForTimeout(250);
  ok(baixados.map((d) => d.suggestedFilename()).join() === "carrossel-01.png,carrossel-02.png", "baixa o carrossel inteiro, na ordem");
  const arq = []; for (const d of baixados) { const c = await d.path(); arq.push(readFileSync(c)); if (PRINTS) await d.saveAs(`${PRINTS}/${d.suggestedFilename()}`); }
  const um = `data:image/png;base64,${arq[0].toString("base64")}`;
  const vazio = await alfaEm(t.page, um, 675 / 1079, 700 / 1349); // no meio do lugar da "Segunda peça", que ficou vazio
  ok(vazio.slice(0, 3).join() === "243,241,236", `o lugar vazio não sai na imagem (${vazio})`);
  const traco = await alfaEm(t.page, um, 900 / 1079, 723 / 1349);
  ok(traco.slice(0, 3).join() === "243,241,236", "o nome e o traço do lugar vazio também saem");
  await t.area.locator("input[type=date]").fill(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(Date.now() + 86400000)));
  await t.area.getByRole("button", { name: "Salvar o carrossel com data" }).click();
  await t.area.getByText(/já está no Conteúdo da semana/).waitFor({ timeout: 30000 });
  const posts = t.banco.tabelas.loja_posts, p = posts[0];
  ok(posts.length === 1 && p.formato === "Carrossel" && p.status === "Programado" && p.imagens.length === 2, "com data, os 2 slides entram juntos num post Programado");
  ok(p.imagens.every((i) => !i.valores && !i.modelo_id), "as peças soltas não pesam na linha do post");
  await t.area.getByRole("button", { name: "Tirar este slide" }).click(); await t.page.waitForTimeout(400);
  ok(await t.area.getByRole("tab").count() === 1, "tirar um slide");
  await t.page.waitForTimeout(500);
  await t.page.locator("[data-segmento-aba=feminino]").click(); await t.page.waitForTimeout(300);
  ok(await t.page.locator("[data-secao=looks]").count() === 0 && !/linha guia/.test(await t.page.locator("[data-indice-montador]").innerText()), "os looks ficam em Para todos os segmentos, fora do segmento");
  await t.ctx.close();
}
{
  const t = await abrir("Cenário em cima e look embaixo", devices["iPhone 13"]);
  await t.por("Peça de cima", F.camisa); await t.page.waitForTimeout(500);
  ok((await t.fundoDe("peca1")).includes("image/png"), "peça solta por cima do cenário");
  ok(await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "cabe no celular");
  if (PRINTS) await t.area.screenshot({ path: `${PRINTS}/looks-celular.png` });
  await t.ctx.close();
}
await browser.close();
console.log("carrossel de looks: tudo certo");
