// Teste de tela: Meu conteúdo e marca (área particular da Camilla). Rode com o `next dev` ligado: node testes/minha-area.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const SHOTS = process.env.SHOTS ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const browser = await chromium.launch();
const post = (id, perfil, titulo) => ({ id, perfil, titulo, gancho: "", angulo: "", conteudo: "", legenda: "", formato: "Reel 35s", status: "Planejado", data: hoje, horario: "08h" });
const posts = () => [post("p1", "claudia", "Post da Claudia"), post("p2", "camilla", "Post da Camilla"), post("p3", "magnetica", "Post da empresa")];

{
  // Camilla: a área particular junta o conteúdo dela, a marca e o estúdio
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { usuario: { id: "u-ca", email: "ca@teste.com" }, tabelas: {
    perfis: [{ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true, estudio: true }],
    conteudo_casa: posts(), estudio_docs: [],
  } });
  await page.goto(`${BASE}/empresa/conteudo/`);
  await page.getByText("Post da empresa").waitFor();
  ok(await page.getByText("Post da Camilla").count() === 0, "Conteúdo da casa abre na empresa, sem o perfil da Camilla");
  ok(await page.getByRole("button", { name: /camillaribeiromentora/ }).count() === 0, "sem o cartão do perfil da Camilla no Conteúdo da casa");
  await page.getByRole("button", { name: /Minha área/ }).first().click();
  await page.getByRole("link", { name: "Meu conteúdo e marca" }).first().click();
  await page.getByRole("heading", { name: "Meu conteúdo e marca" }).waitFor();
  ok(await page.getByText("Só você vê o que está aqui").count() === 1, "estúdio dentro da área particular");
  await page.screenshot({ path: `${SHOTS}/minha-area-estudio.png`, fullPage: true });
  await page.getByRole("link", { name: "Meu conteúdo", exact: true }).click();
  await page.getByText("Post da Camilla").waitFor();
  ok(await page.getByText("Post da Claudia").count() === 0 && await page.getByText("Post da empresa").count() === 0, "Meu conteúdo mostra só os posts da Camilla");
  ok(await page.getByRole("heading", { name: "Meu conteúdo e marca" }).count() === 1, "título da área particular no conteúdo");
  await page.screenshot({ path: `${SHOTS}/minha-area-conteudo.png`, fullPage: true });
  await page.getByRole("link", { name: "Minha marca" }).click();
  await page.waitForURL(/aba=marca/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/minha-area-marca.png`, fullPage: true });
  ok(true, "Minha marca abre o kit da Camilla");
  await page.close();
}
{
  // Claudia: não vê a área particular
  const page = await browser.newPage();
  await simular(page, { usuario: { id: "u-cl", email: "cl@teste.com" }, tabelas: {
    perfis: [{ id: "u-cl", nome: "Claudia CS", email: "cl@teste.com", papel: "equipe", portal_id: null, monta: true, aprova: false, perfil_conteudo: "claudia" }],
    conteudo_casa: posts(),
  } });
  await page.goto(`${BASE}/empresa/cs/`);
  await page.getByRole("button", { name: /Nosso conteúdo/ }).first().waitFor();
  ok(await page.getByRole("button", { name: /Minha área/ }).count() === 0 && await page.getByRole("link", { name: "Meu conteúdo e marca" }).count() === 0, "Claudia não vê Meu conteúdo e marca");
  await page.goto(`${BASE}/empresa/estudio/`);
  await page.waitForURL(/equipe\/central/);
  ok(true, "Claudia não abre o estúdio");
  await page.close();
}
await browser.close();
console.log("minha-area: tudo certo");
