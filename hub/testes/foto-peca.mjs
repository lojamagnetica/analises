// Teste de tela: foto da peça no card (manequim invisível). Ao subir uma foto comum, o Hub mostra a tratada ao lado da
// original; nada entra no card antes da escolha. Confere aprovar, refazer, manter a original, cancelar, foto recusada,
// peça já tratada, fundo da marca e o Hub com o tratamento desligado (a foto entra como sempre entrou).
// Cota do mês: mostra quantas faltam e, quando acaba, segue pelo ChatGPT da lojista.
// Rode com o `next dev` ligado: node testes/foto-peca.mjs [porta] [pasta-dos-prints] [foto-original] [foto-tratada]
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { URL_SUPABASE, aceitarNaTela, conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const [PRINTS, ANTES, DEPOIS] = process.argv.slice(3);
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();

// Fotos de mentira: a original (parede cinza) e a "tratada" que o serviço devolve (fundo num tom puxado, peça fora do centro).
const pinta = await browser.newPage();
const desenho = (fundo, peca, x) => pinta.evaluate(([f, p, px]) => {
  const c = document.createElement("canvas"); c.width = 800; c.height = 1000; const t = c.getContext("2d");
  t.fillStyle = f; t.fillRect(0, 0, 800, 1000); t.fillStyle = p; t.fillRect(px, 200, 300, 500);
  return c.toDataURL("image/jpeg", 0.95).split(",")[1];
}, [fundo, peca, x]);
const original = ANTES ? readFileSync(ANTES) : Buffer.from(await desenho("#8a8f94", "#7a1e2a", 250), "base64");
const tratadaB64 = DEPOIS ? readFileSync(DEPOIS).toString("base64") : await desenho("#f1ead8", "#7a1e2a", 60);
await pinta.close();

async function abrir({ ligado = true, restam = 5, viewport } = {}) {
  const ctx = await browser.newContext(viewport ?? { viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await aceitarNaTela(page);
  const l = lojaBase();
  const banco = await simular(page, { tabelas: { ...l.tabelas, ...conteudoLiberado(l.portal), modelos_mes: [], loja_fotos_peca: [],
    loja_montadores: [{ id: "m1", portal_id: l.portal, colecao: "TESTE", ativo: true, liberado: true, identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } }, created_at: "2026-11-21T00:00:00Z" }],
    loja_marca_kit: [{ portal_id: l.portal, cores: [], fontes: [], identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" }, fundo_produto: "#FEFAF1" } }] } });
  const pedidos = [], subidos = new Map(), removidos = [];
  const servico = { proxima: null };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  await page.route(`${URL_SUPABASE}/functions/v1/foto-manequim`, async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(c) });
    const c = JSON.parse(r.request().postData());
    if (c.consulta) return json({ ligado, restam });
    pedidos.push(c);
    const p = servico.proxima; servico.proxima = null;
    if (p) return json(p.corpo, p.status ?? 200);
    return json({ ok: true, imagem: tratadaB64, tipo: "image/jpeg", fundo: "#FEFAF1", diferencas: [], conferida: true, restam: Math.max(0, restam - pedidos.length) });
  });
  await page.route(`${URL_SUPABASE}/storage/v1/object/**`, async (r) => {
    const req = r.request(), json = (c) => r.fulfill({ contentType: "application/json", headers: cors, body: JSON.stringify(c) });
    if (req.method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    const caminho = decodeURIComponent(new URL(req.url()).pathname.replace(/^\/storage\/v1\/object\/(sign\/|authenticated\/)?relatorios\/?/, ""));
    if (req.method() === "DELETE") { removidos.push(...JSON.parse(req.postData()).prefixes); return json([]); }
    if (req.method() === "POST" && req.url().includes("/object/sign/")) return json(JSON.parse(req.postData()).paths.map((p) => ({ path: p, signedURL: `/object/sign/relatorios/${p}?token=x`, error: null })));
    if (req.method() === "POST") { subidos.set(caminho, req.postDataBuffer()); return json({ Key: caminho, Id: "x" }); }
    return r.fulfill({ contentType: "image/jpeg", headers: cors, body: Buffer.from(tratadaB64, "base64") });
  });
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.getByRole("button", { name: "Separei pra você", exact: true }).click();
  await page.waitForTimeout(600);
  const imagem = () => page.locator('canvas[aria-label="Imagem montada"]').evaluate((c) => c.toDataURL());
  const subir = (rotulo = "Foto 2 · a peça") => page.locator("label", { hasText: rotulo }).locator("input[type=file]").setInputFiles({ name: "vestido_flores.jpg", mimeType: "image/jpeg", buffer: original });
  const caixa = page.getByRole("dialog", { name: "Foto da peça" });
  const botao = (n) => caixa.getByRole("button", { name: n, exact: true });
  return { ctx, page, banco, pedidos, subidos, removidos, servico, imagem, subir, caixa, botao, fotos: () => banco.tabelas.loja_fotos_peca };
}

{
  const t = await abrir();
  const vazio = await t.imagem();
  await t.subir();
  await t.botao("Aprovar a tratada").waitFor();
  ok(await t.caixa.locator("img").count() === 2, "a prévia mostra a original e a tratada lado a lado");
  ok([...t.subidos.keys()].length === 1 && t.fotos()[0].original.includes("/pecas/"), "a original fica guardada no cadastro da peça");
  ok(t.fotos()[0].escolha === "pendente" && !t.fotos()[0].tratada, "sem o ok da loja, a tratada não é salva");
  ok(await t.imagem() === vazio, "sem o ok da loja, o card não muda");
  ok(await t.caixa.getByText("Você ainda tem 4 fotos automáticas este mês.").count() === 1, "a loja vê quantas fotos automáticas ainda tem");
  if (PRINTS) await t.page.screenshot({ path: `${PRINTS}/previa-computador.png` });
  const acabada = await t.caixa.getByAltText("Foto tratada").evaluate(async (im) => {
    const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, x1 = 0;
    for (let j = 0; j < c.height; j += 4) for (let i = 0; i < c.width; i++) { const k = (j * c.width + i) * 4; if (Math.abs(d[k] - 254) + Math.abs(d[k + 1] - 250) + Math.abs(d[k + 2] - 241) > 60) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); } }
    return { canto: [...d.slice(0, 3)], esquerda: x0, direita: c.width - x1, proporcao: c.width / c.height };
  });
  ok(acabada.canto.every((v, i) => Math.abs(v - [254, 250, 241][i]) <= 2), `o fundo sai na cor da marca (${acabada.canto})`);
  if (!DEPOIS) ok(Math.abs(acabada.esquerda - acabada.direita) < 12, "a peça fica no centro");
  ok(Math.abs(acabada.proporcao - 0.8) < 0.001, "todas as fotos no mesmo tamanho (4:5)");

  t.servico.proxima = { corpo: { ok: true, imagem: tratadaB64, tipo: "image/jpeg", fundo: "#FEFAF1", diferencas: ["O decote era redondo e ficou em V"], conferida: true, restam: 3 } };
  await t.botao("Refazer").click();
  await t.caixa.getByText("O decote era redondo e ficou em V").waitFor();
  ok(t.pedidos.length === 2, "refazer gera outra foto e mostra o que pode ter mudado na peça");
  if (PRINTS) await t.page.screenshot({ path: `${PRINTS}/previa-aviso.png` });
  await t.botao("Refazer").click();
  await t.botao("Aprovar a tratada").waitFor();
  ok(t.pedidos[2].corrigir[0] === "O decote era redondo e ficou em V", "o próximo refazer pede para corrigir a diferença");
  await t.botao("Aprovar a tratada").click();
  await t.caixa.waitFor({ state: "detached" });
  await t.page.waitForTimeout(400);
  ok(t.fotos()[0].escolha === "tratada" && t.subidos.has(t.fotos()[0].tratada), "aprovada, a tratada é salva");
  const comTratada = await t.imagem();
  ok(comTratada !== vazio, "a tratada entra no card");
  if (PRINTS) await t.page.locator('canvas[aria-label="Imagem montada"]').screenshot({ path: `${PRINTS}/card.png` });

  await t.subir(); await t.botao("Aprovar a tratada").waitFor();
  await t.botao("Cancelar").click(); await t.page.waitForTimeout(300);
  ok(await t.imagem() === comTratada, "cancelar não mexe no card");
  await t.subir(); await t.botao("Aprovar a tratada").waitFor();
  await t.botao("Manter a original").click(); await t.caixa.waitFor({ state: "detached" }); await t.page.waitForTimeout(400);
  ok(t.fotos()[2].escolha === "original" && await t.imagem() !== comTratada, "manter a original põe a original no card");

  t.servico.proxima = { corpo: { ok: false, recusa: "A barra do vestido está cortada. Tire a foto com a peça inteira." } };
  await t.subir(); await t.caixa.getByText("A barra do vestido está cortada").waitFor();
  ok(await t.botao("Aprovar a tratada").count() === 0 && await t.botao("Manter a original").count() === 1, "peça cortada: explica e não inventa");
  await t.botao("Escolher outra foto").click();
  t.servico.proxima = { status: 502, corpo: { erro: "O serviço de imagem não respondeu." } };
  await t.subir(); await t.caixa.getByText("O serviço de imagem não respondeu.").waitFor();
  ok(await t.botao("Refazer").count() === 1 && await t.botao("Manter a original").count() === 1, "serviço fora do ar: a loja não fica travada");
  await t.botao("Cancelar").click();

  const antesDoCorpo = t.pedidos.length;
  await t.subir("Foto 1 · o look no corpo"); await t.page.waitForTimeout(600);
  ok(t.pedidos.length === antesDoCorpo && await t.caixa.count() === 0, "a foto do look no corpo entra como veio");

  await t.page.getByRole("button", { name: "Usar uma peça já tratada" }).first().click();
  const pecas = t.page.getByRole("dialog", { name: "Suas peças" });
  await pecas.getByRole("button", { name: "Usar vestido flores" }).waitFor();
  ok(await pecas.getByRole("button", { name: "Editar" }).count() === 1, "suas peças mostra só as aprovadas");
  await pecas.getByRole("button", { name: "Usar vestido flores" }).click(); await pecas.waitFor({ state: "detached" });
  ok(t.pedidos.length === antesDoCorpo, "usar uma peça já tratada não gera (nem cobra) outra foto");
  await t.ctx.close();
}
{
  const t = await abrir({ viewport: devices["iPhone 13"] });
  await t.subir(); await t.botao("Aprovar a tratada").waitFor();
  const cabe = await t.caixa.evaluate((e) => e.scrollWidth <= window.innerWidth + 1);
  ok(cabe, "no celular, as duas fotos cabem na largura");
  if (PRINTS) await t.page.screenshot({ path: `${PRINTS}/previa-celular.png` });
  await t.ctx.close();
}
{
  const t = await abrir({ restam: 0, viewport: devices["iPhone 13"] });
  const vazio = await t.imagem();
  await t.subir(); await t.caixa.getByText("As fotos automáticas deste mês acabaram.").waitFor();
  ok(t.pedidos.length === 0 && await t.botao("Refazer").count() === 0, "cota acabou: não gera (nem cobra) mais nenhuma foto");
  await t.botao("Copiar o pedido").waitFor();
  if (PRINTS) await t.page.screenshot({ path: `${PRINTS}/cota-celular.png` });
  await t.caixa.getByLabel("Foto pronta do ChatGPT").setInputFiles({ name: "chatgpt.jpg", mimeType: "image/jpeg", buffer: Buffer.from(tratadaB64, "base64") });
  await t.botao("Aprovar a tratada").waitFor();
  ok(await t.caixa.getByText("Compare as duas fotos").count() === 1 || await t.caixa.getByText("Confira antes de aprovar").count() === 1, "a foto do ChatGPT passa pela mesma prévia");
  await t.botao("Aprovar a tratada").click(); await t.caixa.waitFor({ state: "detached" }); await t.page.waitForTimeout(400);
  ok(t.fotos()[0].escolha === "tratada" && await t.imagem() !== vazio, "aprovada, a foto do ChatGPT entra no card");
  await t.ctx.close();
}
{
  // A cota acaba entre abrir e gerar (outra pessoa da loja usou a última).
  const t = await abrir({ restam: 1 });
  t.servico.proxima = { status: 429, corpo: { erro: "As fotos automáticas deste mês acabaram.", sem_cota: true } };
  await t.subir(); await t.caixa.getByText("As fotos automáticas deste mês acabaram.").waitFor();
  ok(true, "cota acabou no meio: segue pelo ChatGPT");
  await t.ctx.close();
}
{
  // Foto de fornecedor, já com fundo liso: acertar o fundo é de graça; o manequim é escolha da loja.
  const t = await abrir(), vazio = await t.imagem();
  await t.page.locator("label", { hasText: "Foto 2 · a peça" }).locator("input[type=file]").setInputFiles({ name: "fornecedor.png", mimeType: "image/png", buffer: Buffer.from(await t.page.evaluate(() => { const c = document.createElement("canvas"); c.width = 600; c.height = 750; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 600, 750); x.fillStyle = "#7a1e2a"; x.fillRect(200, 200, 200, 350); return c.toDataURL("image/png").split(",")[1]; }), "base64") });
  await t.botao("Só acertar o fundo (grátis)").click();
  await t.botao("Aprovar a tratada").waitFor();
  ok(t.pedidos.length === 0, "foto que já tem fundo liso não gasta a cota");
  await t.botao("Aprovar a tratada").click(); await t.caixa.waitFor({ state: "detached" }); await t.page.waitForTimeout(400);
  ok(await t.imagem() !== vazio && t.fotos()[0].escolha === "tratada", "e entra no card do mesmo jeito");
  await t.ctx.close();
}
{
  const t = await abrir({ ligado: false });
  const vazio = await t.imagem();
  await t.subir(); await t.page.waitForTimeout(800);
  ok(await t.caixa.count() === 0 && await t.imagem() !== vazio, "com o tratamento desligado, a foto entra direto como antes");
  ok(t.subidos.size === 0 && await t.page.getByRole("button", { name: "Usar uma peça já tratada" }).count() === 0, "desligado, nada novo aparece para a loja");
  await t.ctx.close();
}
await browser.close();
console.log("foto da peça: tudo certo");
