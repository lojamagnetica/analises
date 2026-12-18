// Teste de tela: "Para postar hoje" na Programação da semana e o PNG do card editado sair igual à prévia
// (espaço entre as palavras, entrelinha e espaçamento das letras). Rode com o `next dev` ligado:
// node testes/montador-download.mjs [porta]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { URL_SUPABASE, conteudoLiberado, lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const SHOTS = process.env.SHOTS ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const fonte = (f) => `data:font/woff2;base64,${readFileSync(new URL(`../public/fontes/${f}`, import.meta.url)).toString("base64")}`;

// Card no jeito dos cards das lives: letras da marca, kicker em caixa alta espaçada, título com itálico.
const MODELO = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Playfair";src:url(${fonte("playfair-400.woff2")}) format("woff2");font-weight:400}
@font-face{font-family:"Montserrat";src:url(${fonte("montserrat-600.woff2")}) format("woff2");font-weight:600}
html,body{margin:0}
.card{width:1080px;height:1350px;background:#efe6d8;position:relative;color:#3b2a22}
.k{position:absolute;left:96px;top:140px;font:600 30px Montserrat;letter-spacing:.32em;text-transform:uppercase}
.t{position:absolute;left:96px;top:300px;width:880px;font:400 104px/1.06 Playfair;letter-spacing:-.01em}
.t i{color:#9b3b2b}
.s{position:absolute;left:96px;bottom:160px;width:860px;font:600 38px/1.4 Montserrat;letter-spacing:.02em}
</style><script type="application/json" id="modelo">{"nome":"Live · card 1 · gancho"}</script></head>
<body><div class="card"><div class="k" data-campo="kicker">x</div><div class="t" data-campo="titulo">x</div><div class="s" data-campo="subtitulo">x</div></div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const l = lojaBase();
const post = (id, extra) => ({ id, portal_id: l.portal, data: hoje, hora: "19:00", formato: "Carrossel", objetivo: "Vender", tema: "Tema " + id, gancho: "Gancho " + id, roteiro: "", legenda: "", cta: "", origem: "manual", status: "Roteiro", fazer: "", created_at: "2026-10-01T00:00:00Z", ...extra });
const valores = { kicker: "Live · quarta · 09.12 · às 19h", titulo: "Presente de brechó?\n*Com etiqueta, sim.*", subtitulo: "A arara com etiqueta, ao vivo." };
const banco = await simular(page, { tabelas: {
  ...l.tabelas, ...conteudoLiberado(l.portal),
  loja_posts: [
    post("pronto", { imagens: [{ path: `${l.portal}/posts/pronto/card.png`, nome: "card.png", modelo_id: "mod1", valores }] }),
    post("ideia", { status: "Ideia", formato: "Reels", hora: "12:00", roteiro: "TÍTULO NA TELA: POV: você veio só dar uma olhadinha e saiu com [o que levou].\n   (Escrito grande no primeiro frame.)" }),
  ],
  loja_modelos: [{ id: "mod1", portal_id: l.portal, nome: "Live · card 1 · gancho", grupo: "Cards das lives", largura: 1080, altura: 1350, arquivo: `${l.portal}/modelos/card1.html`, ordem: 1,
    campos: [{ chave: "kicker", rotulo: "Kicker", tipo: "texto", valor: "" }, { chave: "titulo", rotulo: "Título", tipo: "texto", valor: "" }, { chave: "subtitulo", rotulo: "Subtítulo", tipo: "texto", valor: "" }] }],
  datas_comerciais: [], loja_acoes: [], acoes: [],
} });
// Storage: link assinado, o HTML do modelo, a imagem do card e o upload do card novo.
const subidos = [];
const PNG1 = readFileSync(new URL("../public/modelos/datas/dia-das-maes/canva-p02.jpg", import.meta.url));
await page.route(`${URL_SUPABASE}/storage/**`, async (route) => {
  const req = route.request(); const u = new URL(req.url());
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
  const json = (c) => route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(c) });
  let m = u.pathname.match(/\/object\/sign\/[^/]+\/(.+)$/);
  if (m && req.method() === "POST") return json({ signedURL: `/object/arquivo/${m[1]}?token=t` });
  m = u.pathname.match(/\/object\/arquivo\/(.+)$/);
  if (m) return m[1].endsWith(".html") ? route.fulfill({ status: 200, contentType: "text/html", headers: cors, body: MODELO }) : route.fulfill({ status: 200, contentType: "image/png", headers: cors, body: PNG1 });
  m = u.pathname.match(/\/object\/[^/]+\/(.+)$/);
  if (m && (req.method() === "POST" || req.method() === "PUT")) { subidos.push({ path: m[1], corpo: req.postDataBuffer() }); return json({ Key: m[1], Id: "x" }); }
  return json({});
});

// 1) Programação da semana: o post de hoje logo no topo, com o selo explicado.
await page.goto(`${BASE}/conteudo/semana/`);
const hojeBox = page.locator(".card", { hasText: "Para postar hoje" }).first();
await hojeBox.waitFor();
ok(await hojeBox.getByText("Gancho pronto").count() === 1 && await hojeBox.getByText("Gancho ideia").count() === 1, "os posts de hoje aparecem no topo");
ok(await hojeBox.getByText("A arte já está pronta").count() === 1, "post pronto diz que é só salvar e postar");
ok(await hojeBox.getByText("troque o que está entre [ ]").count() === 1, "ideia diz o que fazer");
const ordem = await hojeBox.locator("a").allInnerTexts();
ok(ordem[0].includes("Gancho ideia"), "posts de hoje na ordem do horário");
await page.screenshot({ path: `${SHOTS}/semana-hoje.png` });

// 2) Post com molde: a ajuda explica os colchetes e os parênteses.
await hojeBox.getByText("Gancho ideia").click();
await page.getByText("Este roteiro é um molde").waitFor();
ok(true, "roteiro-molde explica [ ] e ( )");

// 3) Editar o card e salvar: o PNG sai pelo próprio navegador, igual à prévia.
await page.goto(`${BASE}/conteudo/post/?id=pronto`);
const previa = page.locator(".card", { hasText: "Veja como vai ficar" });
await previa.waitFor();
ok(await previa.getByText("Assim o post aparece no feed").count() === 1 && await previa.locator("img").count() === 1, "post pronto mostra o reflexo das artes no feed, não um exemplo");
await page.screenshot({ path: `${SHOTS}/post-como-vai-ficar.png`, fullPage: true });
await page.getByRole("button", { name: "Editar o card" }).click();
const titulo = page.locator("textarea").nth(1);
await titulo.waitFor();
await titulo.fill("Só nesta quarta,\n*com etiqueta, sim.*");
await page.getByRole("button", { name: "Salvar no post" }).click();
await page.waitForFunction(() => document.body.innerText.includes("Pronto para postar") && !document.body.innerText.includes("Editar o card · "), null, { timeout: 20000 });
const subido = subidos.find((s) => s.path.endsWith(".png"));
// O upload vem em multipart: o PNG vai da assinatura até o fim do bloco IEND.
const png = subido && (() => { const c = subido.corpo; const i = c.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47])); const f = c.indexOf(Buffer.from("IEND")); return i >= 0 && f > i ? { corpo: c.subarray(i, f + 8) } : null; })();
ok(png && png.corpo.length > 20000, "card editado foi gerado e subiu no post");
writeFileSync(`${SHOTS}/card-baixado.png`, png.corpo);
const salvo = banco.tabelas.loja_posts.find((p) => p.id === "pronto").imagens[0];
ok(salvo.valores.titulo.startsWith("Só nesta quarta"), "o texto novo fica guardado para editar de novo");

// O mesmo card fotografado pela tela (o que a loja vê) e o PNG baixado: precisam ser iguais.
const ref = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
await ref.setContent(MODELO.replace('data-campo="kicker">x', `data-campo="kicker">${valores.kicker}`)
  .replace('data-campo="titulo">x', 'data-campo="titulo">Só nesta quarta,<br><i>com etiqueta, sim.</i>')
  .replace('data-campo="subtitulo">x', `data-campo="subtitulo">${valores.subtitulo}`));
await ref.evaluate(() => document.fonts.ready.then(() => true));
const tela = await ref.screenshot();
const dif = await ref.evaluate(async ([a, b]) => {
  const carregar = (s) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("imagem")); i.src = "data:image/png;base64," + s; });
  const [ia, ib] = await Promise.all([carregar(a), carregar(b)]);
  const px = (i) => { const c = document.createElement("canvas"); c.width = 1080; c.height = 1350; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, 1080, 1350).data; };
  const da = px(ia), db = px(ib); let n = 0;
  for (let k = 0; k < da.length; k += 4) if (Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]) > 60) n++;
  return n;
}, [tela.toString("base64"), png.corpo.toString("base64")]);
ok(dif < 1500, `PNG baixado igual ao card da tela (${dif} pixels diferentes)`);
await browser.close();
console.log("montador-download: tudo certo");
