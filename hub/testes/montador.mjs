// Teste de tela: Montador de carrossel (formatos e modelos do mês mudam a imagem). Rode com o `next dev` ligado: node testes/montador.mjs [porta]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const l = lojaBase();
const identidade = {
  cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" },
  linha_de_cima: { dupla: "COLEÇÃO · SEPAREI PRA VOCÊ", outros: "COLEÇÃO · O LOOK", capa: "COLEÇÃO · FIM DE ANO" },
  frase: "Para cada encontro, um look", rodape: "RODAPÉ DA COLEÇÃO", chamada: "Responde quero", precos_exemplo: "Vestido R$ 100",
  semanas: [{ rotulo: "Semana 1", titulo: "Para a semana 1" }],
};
const slides = [
  { tipo: "capa", kic: "CAPA", tit: "Título, da capa", pre: "RODAPÉ" },
  { tipo: "frase", kic: "VIRADA", tit: "Um slide só de texto", pre: "Explicação" },
  { tipo: "etiqueta", kic: "NÃO PASSOU NA CURADORIA!", tit: "Um mito", pre: "A resposta" },
  { tipo: "foto", kic: "01 · Para a confra", tit: "", pre: "Vestido R$ 189" },
  { tipo: "cena", kic: "Encontro 1 · A confra", tit: "Com bolsa", pre: "" },
  { tipo: "preco", kic: "Para a amiga", tit: "R$ 88", pre: "Lenço" },
];
const tabelas = {
  ...l.tabelas, ...conteudoLiberado(l.portal),
  loja_montadores: [{ id: "m1", portal_id: l.portal, colecao: "TESTE", ativo: true, liberado: true, identidade, created_at: "2026-11-21T00:00:00Z" }],
  modelos_mes: [{ id: "mm1", mes: "2026-11", segmento: "Multimarca feminina", ordem: 1, nome: "Modelo de teste", descricao: "d", referencia_url: null, referencia_perfil: null, referencia_data: null, curtidas: null, comentarios: null, slides, liberado: true }],
};

const page = await browser.newPage();
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await simular(page, { tabelas });
await page.goto(`${BASE}/conteudo/montador/`);
await page.locator("[data-secao=campanhas]").click({ timeout: 30000 });
await page.getByRole("button", { name: "Abrir Novembro" }).click();
await page.getByRole("button", { name: "Abrir a pasta Carrosséis do mês" }).click();
await page.getByRole("button", { name: "Abrir o carrossel" }).waitFor();
await page.waitForTimeout(800);
const imagem = () => page.locator('canvas[aria-label="Imagem montada"]').evaluate((c) => c.toDataURL());
const tamanho = () => page.locator('canvas[aria-label="Imagem montada"]').evaluate((c) => `${c.width}x${c.height}`);

const vistas = new Set();
for (const f of ["Separei pra você", "Look do encontro", "Capa de carrossel", "Stories"]) {
  await page.getByRole("button", { name: f, exact: true }).click();
  await page.waitForTimeout(250);
  vistas.add(await imagem());
  if (f === "Stories") ok(await tamanho() === "1080x1920", "Stories em 1080x1920");
}
ok(vistas.size === 4, "cada formato desenha uma imagem diferente");
await page.getByRole("button", { name: "Separei pra você", exact: true }).click();
await page.waitForTimeout(250);
ok(await tamanho() === "1080x1350", "volta para 1080x1350");

await page.getByRole("button", { name: "Abrir o carrossel" }).click();
await page.waitForTimeout(300);
ok(await page.locator("#montar [data-slide] canvas").count() === 6, "mostra os 6 slides lado a lado");
const dosSlides = new Set();
for (const n of ["1", "2", "3", "4", "5", "6"]) {
  await page.getByRole("button", { name: `Abrir o slide ${n} no editor` }).click();
  await page.waitForTimeout(250);
  dosSlides.add(await imagem());
}
ok(dosSlides.size === 6, "cada slide do modelo desenha uma imagem diferente");
await page.getByRole("button", { name: "Fechar o carrossel" }).click();
await page.getByRole("button", { name: "Look do encontro", exact: true }).click();
await page.waitForTimeout(250);
ok(!dosSlides.has(await imagem()), "sair do modelo para um formato muda a imagem");
ok(await page.evaluate(() => document.fonts.check("400 20px MontPR") && document.fonts.check("400 20px MontPP") && document.fonts.check("400 20px MontMS")), "carrega as três letras do Kit da marca");
// Tocar numa área da imagem abre as cores da marca; trocar a cor muda a imagem.
const antesCor = await imagem();
const cvs = page.locator('canvas[aria-label="Imagem montada"]');
const caixa = await cvs.boundingBox();
await page.mouse.click(caixa.x + 6, caixa.y + 6);
await page.waitForTimeout(150);
ok(await page.getByText("Cor do fundo").count() === 1, "tocar no fundo abre as cores do fundo");
await page.getByRole("button", { name: "Usar a cor #A8743F" }).click();
await page.waitForTimeout(200);
ok(await imagem() !== antesCor, "trocar a cor do fundo muda a imagem");
// Fundo na cor do texto: o texto passa sozinho para uma cor da marca que aparece (não some).
await page.getByRole("button", { name: "Usar a cor #3A2A20" }).click();
await page.waitForTimeout(200);
ok(await cvs.evaluate((c) => { const d = c.getContext("2d").getImageData(90, 120, 900, 120).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 200) return true; return false; }), "com o fundo escuro, o texto fica claro");
await page.getByRole("button", { name: "Voltar à cor do kit" }).click();
await page.waitForTimeout(200);
ok(await imagem() === antesCor, "voltar à cor do kit desfaz a troca");
await page.getByRole("button", { name: "Frase com a marca" }).click(); await page.waitForTimeout(200);
ok(!dosSlides.has(await imagem()), "frase com a marca desenha");
// Carrossel livre: a partir de um formato, "+ Próximo slide" acrescenta páginas; dá para tirar uma.
await page.getByRole("button", { name: "Ficha do look", exact: true }).click();
await page.waitForTimeout(200);
await page.getByRole("button", { name: "+ Próximo slide" }).click();
await page.getByRole("button", { name: "+ Próximo slide" }).click();
await page.waitForTimeout(300);
ok(await page.locator("#montar [data-slide]").count() === 3, "próximo slide monta um carrossel de 3 páginas");
const s3 = await imagem();
await page.getByRole("button", { name: "Abrir o slide 1 no editor" }).click(); await page.waitForTimeout(200);
ok(await imagem() !== s3, "a ficha 1 e a ficha 3 saem numeradas diferentes");
await page.getByRole("button", { name: "Tirar este slide" }).click();
await page.locator(".confirmar-caixa").getByRole("button", { name: "Sim, tirar" }).click(); await page.waitForTimeout(200);
ok(await page.locator("#montar [data-slide]").count() === 2, "tirar um slide deixa 2 páginas");
await page.screenshot({ path: (process.env.SHOTS ?? "/tmp") + "/montador.png", fullPage: true });
await browser.close();
console.log("montador ok");
