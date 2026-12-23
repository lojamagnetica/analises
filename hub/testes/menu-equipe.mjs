// Teste de tela: menu da equipe de duas (Camilla e Claudia), sem itens repetidos. Rode com o `next dev` ligado: node testes/menu-equipe.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const SHOTS = process.env.SHOTS ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();

async function abrir(perfil) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1400 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { usuario: { id: perfil.id, email: perfil.email }, tabelas: { perfis: [perfil] } });
  await page.goto(`${BASE}/empresa/cs/`);
  await page.getByRole("heading", { name: /Meu dia/ }).waitFor();
  // Abre todos os grupos do menu para a foto.
  for (const b of await page.locator("nav button, aside button").all()) {
    if ((await b.getAttribute("aria-expanded")) === "false") await b.click().catch(() => {});
  }
  return page;
}
const rotulos = async (page) => (await page.locator("aside a, nav:not(.abas-area) a").allInnerTexts()).map((t) => t.trim()).filter(Boolean);

{
  const page = await abrir({ id: "u-ca", nome: "Camilla", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true });
  const r = await rotulos(page);
  for (const t of ["Meu dia", "Assinatura da Camilla", "Montagem da Claudia", "Histórico", "Agenda", "Lojas", "Ações do Mês", "Leituras da semana", "Conteúdo da casa", "Leads e funil", "Produtos e planos", "Agentes", "Entregas", "Fila (subir e revisar)", "Biblioteca"]) ok(r.some((x) => x.includes(t)), `Camilla vê ${t}`);
  // Fusões de 23/12/2026: estas telas entraram em outras e saíram do menu.
  for (const t of ["Painel da empresa", "Minhas lojas", "Conversas e contatos", "Novo portal", "Modelos de carrossel", "Modelos para revisar", "Designs do Canva", "Plano de acompanhamento 2026"]) ok(!r.some((x) => x === t), `${t} saiu do menu (fusão)`);
  for (const t of ["Ficha da loja", "Importar dados", "Ver como a Claudia", "Painel comercial", "Minha central"]) ok(!r.some((x) => x === t), `${t} saiu do menu`);
  ok(r.filter((x) => x === "Agenda").length === 1, "Agenda aparece uma vez só");
  ok(await page.getByRole("link", { name: "Minha central" }).count() === 1, "Minha central abre pelo Meu dia");
  await page.screenshot({ path: `${SHOTS}/menu-camilla.png`, clip: { x: 0, y: 0, width: 300, height: 1400 } });
  await page.close();
}
{
  const page = await abrir({ id: "u-cl", nome: "Claudia CS", email: "cl@teste.com", papel: "equipe", portal_id: null, monta: true, aprova: false, perfil_conteudo: "claudia" });
  const r = await rotulos(page);
  for (const t of ["Meu dia", "Preparar diagnóstico", "Meu calendário de conteúdos", "Gincanas", "Agentes"]) ok(r.some((x) => x.includes(t)), `Claudia vê ${t}`);
  for (const t of ["Assinatura da Camilla", "Histórico", "Conteúdo da casa", "Meu estúdio"]) ok(!r.some((x) => x === t), `Claudia não vê ${t}`);
  await page.screenshot({ path: `${SHOTS}/menu-claudia.png`, clip: { x: 0, y: 0, width: 300, height: 1400 } });
  await page.close();
}
await browser.close();
console.log("menu-equipe: tudo certo");
