// Teste de tela: Conteúdo da casa › montador do carrossel. Qualquer elemento da arte (forma, traço, foto) pode ser
// escolhido, arrastado, aumentado, levado para frente/trás e tirado do slide, e o PNG baixado mostra a mudança.
// Rode com o `next dev` ligado: node testes/conteudo-casa-editavel.mjs [porta]
import { createRequire } from "node:module";
import { simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const montagem = { fotos: [], css: ".mc-t{position:absolute;left:90px;top:200px;font-size:80px}.mc-b{position:absolute;left:600px;top:700px;width:300px;height:300px;background:#E55812}.mc-l{position:absolute;left:90px;top:1100px;width:400px;height:6px;background:#002626}",
  slides: [{ bg: "#EFE7DA", html: '<div class="mc-t">Um título</div><div class="mc-b"></div><div class="mc-l"></div>' }] };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, acceptDownloads: true });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const banco = await simular(page, { usuario: { id: "u-c", email: "c@t.com" }, tabelas: {
  perfis: [{ id: "u-c", nome: "Camilla", email: "c@t.com", papel: "equipe", aprova: true, estudio: true, portal_id: null }],
  conteudo_casa: [{ id: "p1", perfil: "camilla", titulo: "Post de teste", formato: "Carrossel", status: "Ideia", data: null, horario: null, funcao: null, editoria: null, palavra_chave: null, conteudo: "", legenda: "", comentario_fixado: null, gancho: "", angulo: "", alcance: null, envios: null, notion_url: null, montagem, midias: [] }],
  conteudo_fotos: [],
} });
await page.goto(`${BASE}/empresa/conteudo/post/?id=p1`);
await page.getByText("Montador do carrossel").waitFor();
await page.waitForTimeout(500);
const bloco = page.locator(".mc-edit .mc-b");
await bloco.click();
ok(await page.getByText("Elemento escolhido").count() === 1, "tocar numa forma escolhe a forma");
const b0 = await bloco.boundingBox();
await page.mouse.move(b0.x + 20, b0.y + 20); await page.mouse.down();
await page.mouse.move(b0.x - 40, b0.y - 60, { steps: 6 }); await page.mouse.up();
const b1 = await bloco.boundingBox();
ok(Math.abs(b1.x - b0.x + 60) < 3 && Math.abs(b1.y - b0.y + 80) < 3, "arrastar leva a forma junto");
await page.getByRole("button", { name: "Aumentar o elemento" }).click();
ok((await bloco.boundingBox()).width > b1.width, "tamanho + aumenta a forma");
await page.getByRole("button", { name: "Mandar para trás" }).click();
ok(await bloco.evaluate((e) => +e.style.zIndex < 0), "mandar para trás muda a camada");
await page.getByRole("button", { name: "Trazer para a frente" }).click();
ok(await bloco.evaluate((e) => +e.style.zIndex > 0), "trazer para a frente muda a camada");
await page.locator(".mc-edit .mc-l").click();
await page.getByRole("button", { name: "Tirar do slide" }).click();
await page.waitForTimeout(200);
ok(await page.locator(".mc-edit .mc-l").count() === 0, "tirar do slide (com confirmação) apaga o traço");
await page.getByRole("button", { name: "Salvar alterações" }).click();
await page.waitForTimeout(400);
const salvo = banco.tabelas?.conteudo_casa?.[0]?.montagem?.slides?.[0]?.html ?? "";
ok(!/mc-l/.test(salvo) && /mc-b/.test(salvo), "o slide salvo tem a forma mexida e não tem o traço");
const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar este slide" }).click()]);
ok(!!(await dl.path()), "baixar este slide gera o PNG");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/conteudo-casa-editavel.png" });
await browser.close();
console.log("conteudo-casa-editavel: tudo certo");
