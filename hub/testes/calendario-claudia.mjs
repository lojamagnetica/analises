// Teste de tela: Calendário de conteúdos da Claudia (só ela e a Camilla). Rode com o `next dev` ligado: node testes/calendario-claudia.mjs [porta]
import { createRequire } from "node:module";
import { simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const browser = await chromium.launch();
const post = (id, perfil, titulo) => ({ id, perfil, titulo, gancho: "", angulo: "", conteudo: "", legenda: "", formato: "Reel 35s", status: "Planejado", data: hoje, horario: "08h" });
const posts = () => [post("p1", "claudia", "Post da Claudia"), post("p2", "camilla", "Post da Camilla"), post("p3", "magnetica", "Post da empresa")];

{
  // Claudia: vê só o calendário dela, pelo menu, e cria ideia no perfil dela
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await aceitarNaTela(page);
  const banco = await simular(page, { usuario: { id: "u-cl", email: "cl@teste.com" }, tabelas: {
    perfis: [{ id: "u-cl", nome: "Claudia CS", email: "cl@teste.com", papel: "equipe", portal_id: null, monta: true, aprova: false, perfil_conteudo: "claudia" }],
    conteudo_casa: posts(),
  } });
  await page.goto(`${BASE}/empresa/cs/`);
  await page.getByRole("link", { name: "Meu calendário de conteúdos" }).first().click();
  await page.getByRole("heading", { name: "Meu calendário de conteúdos" }).waitFor();
  await page.getByText("Post da Claudia").waitFor();
  ok(await page.getByText("Post da Camilla").count() === 0 && await page.getByText("Post da empresa").count() === 0, "Claudia vê só os posts dela");
  ok(await page.getByText("Pautas quentes das lojas").count() === 0, "sem as pautas e sem os outros perfis");
  await page.getByRole("button", { name: "Banco de ideias" }).click();
  await page.locator("form").getByRole("textbox").first().fill("Ideia nova");
  await page.getByRole("button", { name: "Guardar ideia" }).click();
  await page.getByText("Ideia nova").waitFor();
  ok(banco.tabelas.conteudo_casa.find((p) => p.titulo === "Ideia nova")?.perfil === "claudia", "ideia nova entra no perfil da Claudia");
  await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/calendario-claudia.png", fullPage: true });
  await page.close();
}
{
  // Yan (equipe sem perfil próprio): não abre
  const page = await browser.newPage();
  await simular(page, { usuario: { id: "u-y", email: "y@teste.com" }, tabelas: {
    perfis: [{ id: "u-y", nome: "Yan", email: "y@teste.com", papel: "equipe", portal_id: null }], conteudo_casa: posts(),
  } });
  await page.goto(`${BASE}/empresa/conteudo/`);
  await page.waitForURL(/equipe\/central/);
  ok(true, "quem não é a Claudia nem a Camilla não abre");
  await page.close();
}
{
  // Camilla: vê os três perfis, inclusive o da Claudia
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
    perfis: [{ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true }], conteudo_casa: posts(),
  } });
  await page.goto(`${BASE}/empresa/conteudo/?perfil=claudia`);
  await page.getByText("Post da Claudia").waitFor();
  ok(await page.getByRole("button", { name: /Calendário da Claudia/ }).count() === 1, "Camilla tem o cartão do calendário da Claudia");
  await page.close();
}
await browser.close();
console.log("calendario-claudia: tudo certo");
