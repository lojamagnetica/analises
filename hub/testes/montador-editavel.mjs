// Teste de tela: Montador editável como no Canva, no celular (caso real: card "Pausa nas Avaliações" com as caixas de
// presente por cima do texto). A loja escolhe a imagem decorativa, arrasta para fora do texto, aumenta pela alça,
// exclui um enfeite, acha o texto escondido pela lista de camadas e traz para a frente, edita o texto e salva.
// Confere: tudo vai só nos valores do card (o modelo não muda) e o PNG salvo sai igual à prévia.
// Rode com o `next dev` ligado: node testes/montador-editavel.mjs [porta]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { URL_SUPABASE, conteudoLiberado, lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const SHOTS = process.env.SHOTS ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const fonte = (f) => `data:font/woff2;base64,${readFileSync(new URL(`../public/fontes/${f}`, import.meta.url)).toString("base64")}`;
const FOTO = `data:image/jpeg;base64,${readFileSync(new URL("../public/modelos/datas/dia-das-maes/canva-p02.jpg", import.meta.url)).toString("base64")}`;

// No jeito do card da loja: logo, bolinha, título, linha de cima, recado, traço, rodapé e a imagem de enfeite no canto.
const MODELO = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Cormorant";src:url(${fonte("cormorant-300.woff2")}) format("woff2");font-weight:300}
@font-face{font-family:"Montserrat";src:url(${fonte("montserrat-400.woff2")}) format("woff2");font-weight:400}
html,body{margin:0}
.card{width:1080px;height:1350px;background:#f6f2ea;position:relative;color:#3b2a22;font-family:Montserrat;text-align:center}
.logo{position:absolute;top:60px;left:440px;width:200px;height:110px;background:#3b2a22;border-radius:8px}
.ponto{position:absolute;top:340px;left:530px;width:20px;height:20px;border-radius:50%;background:#7a1e2a}
.t{position:absolute;top:420px;left:90px;right:90px;font:300 120px/1.05 Cormorant}
.k{position:absolute;top:700px;left:90px;right:90px;font-size:30px;letter-spacing:.12em;text-transform:uppercase}
.x{position:absolute;top:780px;left:160px;right:160px;font-size:32px;line-height:1.5}
.ln{position:absolute;top:1080px;left:440px;width:200px;height:2px;background:#bbb}
.r{position:absolute;top:1120px;left:90px;right:90px;font-size:26px;letter-spacing:.4em}
.dec{position:absolute;left:560px;top:880px;width:620px;height:520px;object-fit:cover}
</style><script type="application/json" id="modelo">{"nome":"Aviso com enfeite"}</script></head>
<body><div class="card"><div class="logo"></div><div class="ponto"></div>
<div class="t" data-campo="tit">x</div><div class="k" data-campo="kic">x</div><div class="x" data-campo="txt">x</div>
<div class="ln"></div><div class="r" data-campo="rod">x</div><img class="dec" src="${FOTO}" alt=""></div></body></html>`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"] });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const l = lojaBase();
const valores = { tit: "Pausa nas Avaliações", kic: "Pausa nas avaliações", txt: "Retornaremos em janeiro.\nAgradecemos a compreensão.", rod: "ENCONTRE NO PERFIL @LOJA" };
const post = { id: "aviso", portal_id: l.portal, data: hoje, hora: "19:00", formato: "Feed", objetivo: "Avisar", tema: "Pausa", gancho: "Pausa nas avaliações", roteiro: "", legenda: "", cta: "", origem: "manual", status: "Roteiro", fazer: "", created_at: "2026-10-01T00:00:00Z",
  imagens: [{ path: `${l.portal}/posts/aviso/card.png`, nome: "card.png", modelo_id: "mod1", valores }] };
const modeloLinha = { id: "mod1", portal_id: l.portal, nome: "Aviso com enfeite", grupo: "Avisos", largura: 1080, altura: 1350, arquivo: `${l.portal}/modelos/aviso.html`, ordem: 1,
  campos: [{ chave: "tit", rotulo: "Título", tipo: "texto", valor: "" }, { chave: "kic", rotulo: "Linha de cima", tipo: "texto", valor: "" }, { chave: "txt", rotulo: "Recado", tipo: "texto", valor: "" }, { chave: "rod", rotulo: "Rodapé", tipo: "texto", valor: "" }] };
const banco = await simular(page, { tabelas: { ...l.tabelas, ...conteudoLiberado(l.portal), loja_posts: [post], loja_modelos: [modeloLinha], datas_comerciais: [], loja_acoes: [], acoes: [] } });
const subidos = [];
await page.route(`${URL_SUPABASE}/storage/**`, async (route) => {
  const req = route.request(); const u = new URL(req.url());
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
  const json = (c) => route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(c) });
  let m = u.pathname.match(/\/object\/sign\/[^/]+\/(.+)$/);
  if (m && req.method() === "POST") return json({ signedURL: `/object/arquivo/${m[1]}?token=t` });
  m = u.pathname.match(/\/object\/arquivo\/(.+)$/);
  if (m) return m[1].endsWith(".html") ? route.fulfill({ status: 200, contentType: "text/html", headers: cors, body: MODELO }) : route.fulfill({ status: 200, contentType: "image/jpeg", headers: cors, body: readFileSync(new URL("../public/modelos/datas/dia-das-maes/canva-p02.jpg", import.meta.url)) });
  m = u.pathname.match(/\/object\/[^/]+\/(.+)$/);
  if (m && (req.method() === "POST" || req.method() === "PUT")) { subidos.push({ path: m[1], corpo: req.postDataBuffer() }); return json({ Key: m[1], Id: "x" }); }
  return json({});
});

await page.goto(`${BASE}/conteudo/post/?id=aviso`);
await page.getByRole("button", { name: "Editar o card" }).click();
const frameEl = page.locator("iframe[title^='Prévia']");
await frameEl.waitFor();
const fr = page.frameLocator("iframe[title^='Prévia']");
await fr.locator("img.dec").waitFor();
await page.waitForTimeout(600);
await frameEl.scrollIntoViewIfNeeded();
await page.screenshot({ path: `${SHOTS}/editavel-1-antes.png` });

// Posição na tela de um elemento dentro da prévia (a prévia é o card em escala).
const naTela = async (sel, onde = "centro") => {
  const caixa = await frameEl.boundingBox();
  const r = await fr.locator(sel).first().evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  const k = caixa.width / 1080;
  const px = onde === "centro" ? r.x + r.w / 2 : r.x + r.w * 0.25, py = onde === "centro" ? r.y + r.h / 2 : r.y + r.h * 0.3;
  return { x: caixa.x + px * k, y: caixa.y + py * k };
};
const arrastarDedo = async (de, para) => {
  // Toque de verdade (pointerType "touch"), passo a passo, como o dedo no celular.
  const cdp = await ctx.newCDPSession(page);
  const t = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
  await t("touchStart", de);
  for (let i = 1; i <= 8; i++) await t("touchMove", { x: de.x + ((para.x - de.x) * i) / 8, y: de.y + ((para.y - de.y) * i) / 8 });
  await t("touchEnd");
  await page.waitForTimeout(250);
};
const tocar = async (p) => { await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(250); };

// 1) Toca na imagem de enfeite: ela fica escolhida, com a barra do elemento.
const dec = await naTela("img.dec", "canto");
await tocar(dec);
ok(await page.getByText("Imagem 1", { exact: true }).count() >= 1, "tocar na imagem decorativa escolhe a imagem");
ok(await fr.locator("img.dec.sel-ativo").count() === 1, "a imagem escolhida fica marcada na prévia");
ok(await fr.locator("img.dec").evaluate((e) => getComputedStyle(e).touchAction) === "none", "no celular, arrastar o elemento não rola a página");

// 2) Arrasta com o dedo para baixo e para a direita, saindo de cima do texto.
await arrastarDedo(dec, { x: dec.x + 60, y: dec.y + 70 });
const transf = await fr.locator("img.dec").evaluate((e) => e.style.transform);
ok(/translate\((\d+)px, (\d+)px\)/.test(transf) && parseInt(transf.match(/translate\((\d+)px/)[1]) > 100, `a imagem foi arrastada com o dedo (${transf})`);

// 3) Diminui pela alça do canto.
const alca = await naTela("#alca-tamanho");
await arrastarDedo(alca, { x: alca.x - 45, y: alca.y - 45 });
const escala = await fr.locator("img.dec").evaluate((e) => Number((e.style.transform.match(/scale\(([\d.]+)\)/) ?? [])[1]));
ok(escala > 0.2 && escala < 0.95, `a alça do canto diminui a imagem (escala ${escala})`);
await page.screenshot({ path: `${SHOTS}/editavel-2-imagem-movida.png` });

// 4) Escolhe a bolinha e exclui; ela vai para "Fora do card" e pode voltar.
await tocar(await naTela(".ponto"));
await page.getByRole("button", { name: "Excluir do card" }).click();
ok(await fr.locator(".ponto").evaluate((e) => getComputedStyle(e).display) === "none", "excluir tira a bolinha do card");
ok(await page.getByText("Fora do card:").count() === 1, "o que saiu fica em 'Fora do card' para voltar");

// 5) Põe a imagem de novo em cima do rodapé e acha o rodapé pela lista de camadas; traz para a frente.
await page.getByText(/Camadas do card/).click();
await page.locator("details .chip", { hasText: "Rodapé" }).click();
ok(await fr.locator("[data-campo=rod].sel-ativo").count() === 1, "a lista de camadas escolhe o texto, mesmo embaixo de outro");
await page.getByRole("button", { name: "Trazer para a frente" }).click();
const z = await fr.locator("[data-campo=rod]").evaluate((e) => Number(getComputedStyle(e).zIndex));
const zImg = await fr.locator("img.dec").evaluate((e) => Number(getComputedStyle(e).zIndex));
ok(z > zImg, `o texto vem para a frente da imagem (z ${z} > ${zImg})`);

// 6) Edita o texto pelo botão do elemento.
await page.getByRole("button", { name: "Editar o texto" }).click();
const campoRod = page.locator("textarea").nth(3);
await campoRod.fill("ENCONTRE NO PERFIL @TRAZ");
await page.waitForTimeout(300);
ok((await fr.locator("[data-campo=rod]").innerText()).includes("@TRAZ"), "o texto muda na prévia");
await frameEl.scrollIntoViewIfNeeded();
await page.screenshot({ path: `${SHOTS}/editavel-3-pronto.png` });

// O que a loja vê: a prévia sem a marcação de escolha, fotografada no tamanho real.
const visto = await fr.locator("html").evaluate((h) => {
  const c = h.cloneNode(true);
  c.querySelectorAll(".sel-ativo").forEach((e) => e.classList.remove("sel-ativo"));
  c.querySelector("#alca-tamanho")?.remove();
  return "<!doctype html>" + c.outerHTML;
});

// 7) Salva: as mudanças vão só nos valores do card; o modelo da biblioteca não muda.
await page.getByRole("button", { name: "Salvar no post" }).click();
await page.waitForFunction(() => document.body.innerText.includes("Pronto para postar") && !document.body.innerText.includes("Editar o card · "), null, { timeout: 20000 });
const salvo = banco.tabelas.loja_posts.find((p) => p.id === "aviso").imagens[0].valores;
ok(salvo["el-4__livre"] && salvo["el-2__fora"] === "1", "o movimento da imagem e a exclusão da bolinha ficam guardados no card");
ok(salvo.__ordem?.split(",").at(-1) === "rod", "a ordem das camadas fica guardada no card");
ok(JSON.stringify(banco.tabelas.loja_modelos[0]) === JSON.stringify(modeloLinha), "o modelo base não mudou");
const subido = subidos.find((s) => s.path.endsWith(".png"));
const png = subido && (() => { const c = subido.corpo; const i = c.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47])); const f = c.indexOf(Buffer.from("IEND")); return i >= 0 && f > i ? c.subarray(i, f + 8) : null; })();
ok(png && png.length > 20000, "o card editado foi gerado e subiu no post");
writeFileSync(`${SHOTS}/editavel-4-baixado.png`, png);

const ref = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
await ref.setContent(visto);
await ref.evaluate(() => document.fonts.ready.then(() => true));
await ref.waitForTimeout(300);
const tela = await ref.screenshot();
writeFileSync(`${SHOTS}/editavel-5-tela.png`, tela);
const dif = await ref.evaluate(async ([a, b]) => {
  const carregar = (s) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("imagem")); i.src = "data:image/png;base64," + s; });
  const [ia, ib] = await Promise.all([carregar(a), carregar(b)]);
  const px = (i) => { const c = document.createElement("canvas"); c.width = 1080; c.height = 1350; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, 1080, 1350).data; };
  const da = px(ia), db = px(ib); let n = 0;
  for (let k = 0; k < da.length; k += 4) if (Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]) > 60) n++;
  return n;
}, [tela.toString("base64"), png.toString("base64")]);
ok(dif < 3000, `o PNG salvo é igual à prévia (${dif} pixels diferentes)`);

// 8) Reabrir o card: volta como ficou.
await page.getByRole("button", { name: "Editar o card" }).click();
await fr.locator("img.dec").waitFor();
await page.waitForTimeout(500);
ok(/translate/.test(await fr.locator("img.dec").evaluate((e) => e.style.transform)), "reabrir o card mantém a imagem onde a loja deixou");
await browser.close();
console.log("montador-editavel: tudo certo");
