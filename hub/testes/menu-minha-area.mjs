// Teste de tela: os posts da Camilla (perfil dela) acendem "Minha área" no menu; os da casa seguem em "Conteúdo da casa" (28/12/2026).
// Rode com o site servido: node testes/menu-minha-area.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const post = (id, perfil, titulo) => ({ id, perfil, titulo, gancho: "", data: hoje, horario: "18h · feed", formato: "Reel", funcao: "", editoria: "", status: "Gravado ou arte pronta", conteudo: "### Fala\n\n> Teste", legenda: "Legenda", midias: [], artes: [], palavra_chave: null });
const posts = [post("p-meu", "camilla", "Post meu"), post("p-casa", "magnetica", "Post da casa"), post("p-cla", "claudia", "Post da Claudia")];

const browser = await chromium.launch();
async function abrir(perfil) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { usuario: { id: "u-1", email: "e@teste.com" }, tabelas: { perfis: [{ id: "u-1", nome: "Equipe", email: "e@teste.com", papel: "equipe", foto: null, ...perfil }], portais: [], conteudo_casa: posts } });
  return page;
}
const aceso = async (page) => (await page.locator("aside a.ativo, aside a.on, aside a[aria-current=page]").allInnerTexts()).map((x) => x.trim()).join("|");
const abaAcesa = async (page) => (await page.locator("nav.abas-area a[aria-current=page]").allInnerTexts()).join("|");

const page = await abrir({ aprova: true, monta: true, estudio: true });
for (const [url, espera, nome] of [
  ["/empresa/conteudo/?perfil=camilla", "Post meu", "lista dela"],
  ["/empresa/conteudo/post/?id=p-meu&perfil=camilla", "Post meu", "post dela"],
  ["/empresa/conteudo/post/?id=p-meu", "Post meu", "post dela, link sem o perfil"],
]) {
  await page.goto(BASE + url);
  await page.locator("main").getByText(espera).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(300);
  ok(await aceso(page) === "Meu conteúdo e marca", `${nome}: o menu acende Minha área (${await aceso(page)})`);
  ok(!/Conteúdo da casa/.test(await abaAcesa(page)), `${nome}: a aba Conteúdo da casa não acende`);
}
for (const url of ["/empresa/conteudo/?perfil=magnetica", "/empresa/conteudo/post/?id=p-casa"]) {
  await page.goto(BASE + url);
  await page.locator("main").getByText("Post da casa").first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(300);
  ok(await aceso(page) === "Conteúdo da casa" && await abaAcesa(page) === "Conteúdo da casa", `${url}: segue em Conteúdo da casa`);
}
// Sem recarregar: do post dela para o Conteúdo da casa pelo menu.
await page.goto(`${BASE}/empresa/conteudo/post/?id=p-meu`);
await page.locator("main").getByText("Post meu").first().waitFor();
await page.waitForTimeout(500);
const daCasa = page.locator("aside a", { hasText: "Conteúdo da casa" });
if (!(await daCasa.count())) await page.locator("aside button", { hasText: "Empresa" }).click();
await daCasa.click();
await page.waitForTimeout(1500);
ok(await aceso(page) === "Conteúdo da casa", "do post dela para o Conteúdo da casa: o menu muda junto");

const cla = await abrir({ aprova: false, monta: true, estudio: false, perfil_conteudo: "claudia" });
await cla.goto(`${BASE}/empresa/conteudo/`);
await cla.locator("main").getByText("Post da Claudia").first().waitFor({ timeout: 15000 });
ok(await aceso(cla) === "Meu calendário de conteúdos", "Claudia: segue em Meu calendário de conteúdos");
await browser.close();
console.log("menu-minha-area: tudo certo");
