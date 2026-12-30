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
    conteudo_casa: posts(),
    curso_modulos: [{ id: "m01", ordem: 1, titulo: "Módulo 01 · Gestão Analítica" }],
    curso_fundamentos: [],
    curso_aulas: [{ id: "a1", codigo: "2", modulo_id: "m01", fundamento: "01.2", ordem: 1, titulo: "Curva ABC", duracao: 14, topicos: [], video_url: null },
      { id: "a2", codigo: "4", modulo_id: "m01", fundamento: "01.4", ordem: 2, titulo: "Metas", duracao: 14, topicos: [], video_url: null }],
    curso_ferramentas: [{ id: "f1", modulo_id: "m01", fundamento: "01.2", ordem: 1, nome: "Curva ABC automática", formato: "Planilha", url: null }],
    estudio_docs: [{ id: "d1", projeto: "Método Loja Magnética", tipo: "Roteiro de aula", titulo: "Curva ABC", ref: "2", ordem: 7, status: "Rascunho", conteudo: "> Fala da aula", atualizado_em: hoje }],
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
  await page.getByRole("link", { name: "Roteiros do curso" }).click();
  await page.getByRole("heading", { name: "Módulo 01 · Gestão Analítica" }).waitFor();
  ok(await page.getByText("1 de 2", { exact: true }).count() === 1 && await page.getByText("Sem roteiro").count() === 1, "roteiros do curso: conta as aulas com roteiro e aponta a que não tem");
  await page.getByText("Ferramentas do módulo (0 de 1 prontas)").click();
  ok(await page.getByText("Em produção").isVisible(), "ferramenta sem arquivo aparece em produção");
  await page.screenshot({ path: `${SHOTS}/minha-area-curso.png`, fullPage: true });
  await page.getByRole("link", { name: /Curva ABC/ }).click();
  await page.getByText("Fala da aula").waitFor();
  await page.getByRole("link", { name: /Roteiros do curso/ }).click();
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
  await page.getByRole("button", { name: /Empresa/ }).first().waitFor();
  ok(await page.getByRole("button", { name: /Minha área/ }).count() === 0 && await page.getByRole("link", { name: "Meu conteúdo e marca" }).count() === 0, "Claudia não vê Meu conteúdo e marca");
  await page.goto(`${BASE}/empresa/estudio/`);
  await page.waitForURL(/equipe\/central/);
  ok(true, "Claudia não abre o estúdio");
  await page.goto(`${BASE}/empresa/estudio/curso/`);
  await page.waitForURL(/equipe\/central/);
  ok(true, "Claudia não abre os roteiros do curso");
  await page.close();
}
await browser.close();
console.log("minha-area: tudo certo");
