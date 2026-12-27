// Teste de tela: o desenho gravado em camadas (sem nenhuma edição) sai igual, pixel a pixel, ao desenho direto.
// Grava a referência e compara: node testes/montador-camadas-igual.mjs <porta> <arquivo.json> [referência.json]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

import { readFileSync, writeFileSync } from "node:fs";
const [pa = 3100, saida = "/tmp/camadas.json", ref] = process.argv.slice(2);
const TIPOS = ["dupla", "look", "capa", "story", "frase", "etiqueta", "foto", "cena", "preco", "numero", "quiz", "manchete", "lista", "comparar", "roteiro", "chamada", "passos", "post", "meme", "tendencia", "destaque", "tweet", "citacao", "live", "celular", "motivo", "abertura", "ficha", "enquete",
  "pk_arroba", "pk_capa", "pk_centro", "pk_combo", "pk_data_palavra", "pk_faixas", "pk_feliz", "pk_feliz_script", "pk_lado", "pk_legenda", "pk_linha", "pk_manuscrito", "pk_notas", "pk_notas_cartao", "pk_oferta", "pk_palavra", "pk_pergunta", "pk_pilula", "pk_pilula_pb", "pk_polaroid", "pk_recorte", "pk_serifa", "pk_titulo_fino", "pk_virgula"];
const l = lojaBase();
const identidade = { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" }, frase: "Para cada encontro", rodape: "RODAPÉ", chamada: "Responde quero", precos_exemplo: "Vestido R$ 100" };
const slides = TIPOS.map((tipo) => ({ tipo, kic: "LINHA DE CIMA · TESTE", tit: "Um título *com destaque* | e outra linha", pre: "Peça um R$ 99 | Peça dois R$ 120 | → Chama no direct" }));
const tabelas = { ...l.tabelas, ...conteudoLiberado(l.portal),
  loja_montadores: [{ id: "m1", portal_id: l.portal, colecao: "TESTE", ativo: true, liberado: true, identidade, created_at: "2026-11-21T00:00:00Z" }],
  modelos_mes: [{ id: "mm1", mes: "2026-11", segmento: "Multimarca feminina", ordem: 1, nome: "Todos", descricao: "d", referencia_url: null, referencia_perfil: null, referencia_data: null, curtidas: null, comentarios: null, slides, liberado: true }] };
const browser = await chromium.launch();
async function fotos(porta) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log(porta, "erro na página:", e.message));
  await simular(page, { tabelas });
  await page.goto(`http://localhost:${porta}/analises/portal/conteudo/montador/`);
  await page.locator("[data-secao=mes]").click({ timeout: 30000 });
  await page.getByRole("button", { name: "Abrir o carrossel" }).click();
  await page.waitForTimeout(1500);
  const out = [];
  for (let n = 1; n <= TIPOS.length; n++) {
    await page.getByRole("button", { name: `Abrir o slide ${n} no editor` }).click();
    await page.waitForTimeout(120);
    out.push(await page.locator('canvas[aria-label="Imagem montada"]').evaluate((c) => ({ w: c.width, h: c.height, d: Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 16 === 0)) })));
  }
  await page.close();
  return out;
}
const A = await fotos(pa);
writeFileSync(saida, JSON.stringify(A));
if (!ref) { console.log("gravado", saida); await browser.close(); process.exit(0); }
const B = JSON.parse(readFileSync(ref, "utf8"));
let ruins = [];
TIPOS.forEach((t, i) => {
  const a = A[i], b = B[i];
  let dif = 0; if (a.w !== b.w || a.h !== b.h) dif = -1; else for (let k = 0; k < a.d.length; k++) if (Math.abs(a.d[k] - b.d[k]) > 8) dif++;
  if (dif) ruins.push(`${t}: ${dif}`);
});
console.log(ruins.length ? "DIFERENTES " + ruins.join(", ") : `✓ os ${TIPOS.length} formatos saem iguais`);
await browser.close();
if (ruins.length) process.exit(1);
