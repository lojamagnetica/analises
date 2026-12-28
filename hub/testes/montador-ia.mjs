// Teste de tela (28/12/2026): o Montador com IA só aparece para quem está na configuração; manda as fotos, monta, ajusta por
// texto, tira slide e coloca no post do calendário com as imagens na ordem. A IA é simulada: nenhum custo.
// Rode com o site servido: node testes/montador-ia.mjs [porta]
import { createRequire } from "node:module";
import { aceitarNaTela, conteudoLiberado, lojaBase, simular, URL_SUPABASE } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
// Fotos de cores diferentes (SVG): a tela reconhece cada uma pelo conteúdo.
const fotos = (n) => Array.from({ length: n }, (_, i) => ({ name: `f${i + 1}.svg`, mimeType: "image/svg+xml", buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="hsl(${i * 40},40%,60%)"/></svg>`) }));
const l = lojaBase(), P = l.portal, t = { ...l.tabelas, ...conteudoLiberado(P) };
Object.assign(t.portais[0], { segmentos: ["feminino"], segmento_capa: "feminino", lojas: ["Loja A", "Loja B"] });
const campo = (chave, tipo, valor = "") => ({ chave, rotulo: chave, tipo, valor });
const html = (c) => `<!DOCTYPE html><html><head><style>.f{position:absolute;left:100px;top:100px;width:600px;height:800px;background-size:cover}p{position:absolute;left:100px;top:950px}</style></head><body><div class="card" data-travado style="position:relative;width:1080px;height:1350px;background:#fff">${c.map((x) => (x.tipo === "foto" ? `<div class="f" data-campo="${x.chave}"></div>` : `<p data-campo="${x.chave}">${x.valor}</p>`)).join("")}</div></body></html>`;
const M = [["m1", "Leve · capa"], ["m2", "Leve · foto"], ["m3", "Leve · final"]].map(([id, nome], i) => ({ id, nome, campos: [campo("foto", "foto"), campo("titulo", "texto", "exemplo")], ordem: i + 1 }));
Object.assign(t, {
  loja_marca_kit: [{ portal_id: P, cores: [], identidade: { cores: { fundo: "#F7F2EA", apoio: "#D7BFA7", destaque: "#A8743F", texto: "#3A2A20" } } }],
  loja_montadores: [], plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [], modelos_datas: [], modelos_mes: [], modelos_carrossel: [],
  modelos_design: M.map((m) => ({ ...m, segmento: "x", colecao: "Leve", grupo: "Leve", largura: 1080, altura: 1350, html: html(m.campos), situacao: "aprovado", liberado: true, fotos_modelo: {}, ajustes: {} })),
  loja_modelos: M.map((m) => ({ ...m, portal_id: P, grupo: "Leve", largura: 1080, altura: 1350, arquivo: `design:${m.id}` })),
  loja_posts: [{ id: "post1", portal_id: P, loja: "Loja A", data: "2099-01-07", hora: "12:00", formato: "Carrossel", objetivo: "Atrair", tema: "Um look, três jeitos", roteiro: "SLIDE 1", legenda: "Legenda do post", imagens: [], status: "Roteiro", plano_item_id: null }],
  hub_config: [{ chave: "montador_ia", valor: { pessoas: ["u-eq"], teto_mes: 10, lojas: { [P]: { grupo: "Leve", jeito: "discreto" } } } }],
});
t.perfis.push({ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }, { id: "u-ou", nome: "Outra", email: "o@e.com", papel: "equipe", portal_id: null, aprova: false, monta: true, foto: null });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const abrir = async (id, email) => {
  const page = await browser.newPage({ viewport: { width: 1300, height: 1500 } });
  page.on("pageerror", (e) => ok(false, `erro na página: ${e.message}`));
  await simular(page, { tabelas: t, rpc: { meu_contrato: () => [], contrato_foco: () => [] }, usuario: { id, email } });
  await aceitarNaTela(page);
  await page.goto(`${BASE}/equipe/montador/?loja=${P}`);
  await page.locator("[data-indice-montador]").waitFor({ timeout: 40000 });
  await page.waitForTimeout(800);
  return page;
};
{
  const page = await abrir("u-ou", "o@e.com");
  ok(await page.locator("[data-montador-ia]").count() === 0, "quem não está na configuração não vê o Montador com IA");
  await page.close();
}
const page = await abrir("u-eq", "e@e.com");
const pedidos = [];
let falhar = true;
const slide = (modelo, foto, titulo) => ({ modelo, fotos: [{ foto, x: 40, y: 20 }], textos: [{ chave: "titulo", valor: titulo }] });
await page.route(`${URL_SUPABASE}/functions/v1/montador-ia`, async (r) => {
  const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cab });
  const b = r.request().postDataJSON(); pedidos.push(b);
  if (falhar) { falhar = false; return r.fulfill({ status: 502, headers: cab, contentType: "application/json", body: JSON.stringify({ erro: "A IA não conseguiu montar agora." }) }); }
  const slides = b.atual ? [slide("Leve · capa", 3, "outra capa"), slide("Leve · foto", 1, "praia"), slide("Leve · foto", 2, "almoço"), slide("Leve · final", 4, "fim")] : [slide("Leve · capa", 1, "um look"), slide("Inventado", 1, "x"), slide("Leve · foto", 2, "praia"), slide("Leve · foto", 3, "almoço"), slide("Leve · final", 4, "fim")];
  return r.fulfill({ status: 200, headers: cab, contentType: "application/json", body: JSON.stringify({ ok: true, slides, legenda: b.legenda || "Legenda da IA", aviso: "A foto 2 está escura." }) });
});
const mesa = page.locator("[data-montador-ia=mesa]");
ok(await mesa.getByRole("button", { name: "Criar com IA" }).isDisabled(), "sem foto, não dá para criar");
await mesa.getByLabel("Fotos para a IA montar").setInputFiles(fotos(4));
await mesa.locator("[data-fotos-ia] img").nth(3).waitFor();
await mesa.locator("select").first().selectOption("post1");
ok(await mesa.locator("textarea").first().inputValue() === "Um look, três jeitos", "escolher o post traz o assunto dele");
await mesa.getByRole("button", { name: "Criar com IA" }).click();
await mesa.getByText("A IA não conseguiu montar agora.").waitFor();
await page.waitForTimeout(500);
ok(pedidos.length === 1 && await mesa.locator("[data-fotos-ia] img").count() === 4, "falhou: avisa, não tenta sozinha e as fotos continuam");
await mesa.getByRole("button", { name: "Criar com IA" }).click();
await mesa.locator("[data-slide='4']").waitFor();
ok(await mesa.locator("[data-slide]").count() === 4, "modelo inventado pela IA não vira slide");
ok(pedidos[1].fotos.length === 4 && pedidos[1].roteiro === "SLIDE 1" && pedidos[1].legenda === "Legenda do post", "a IA recebe as fotos, o roteiro e a legenda do post");
ok(await mesa.getByText("A foto 2 está escura.").count() === 1, "mostra o aviso sobre as fotos");
await page.waitForTimeout(600);
ok(await page.frameLocator("[data-slide='1'] iframe").locator("[data-campo=titulo]").innerText() === "um look", "o texto da IA aparece na arte");
await mesa.getByLabel("Editar o slide 2").click();
const ed = mesa.locator("[data-editor-do-slide='2']");
await ed.locator("textarea").first().waitFor(); await page.waitForTimeout(600);
ok(await ed.getByText("Letra", { exact: true }).count() === 0 && await ed.getByText("Cores", { exact: true }).count() === 0, "modelo travado: sem mexer em letra nem cor");
await ed.locator("textarea").first().fill("na praia"); await page.waitForTimeout(300);
ok(await page.frameLocator("[data-slide='2'] iframe").first().locator("[data-campo=titulo]").innerText() === "na praia", "mudar o texto muda o slide");
await mesa.getByPlaceholder(/troca a capa/).fill("troca a capa pela foto 3");
await mesa.getByRole("button", { name: "Pedir o ajuste" }).click();
await mesa.locator("[data-slide='1'] iframe").waitFor(); await page.waitForTimeout(1200);
ok(pedidos[2]?.pedido === "troca a capa pela foto 3" && pedidos[2].atual[1].textos.titulo === "na praia" && pedidos[2].atual[1].fotos[0] === 2, "o ajuste leva a montagem como está na tela");
ok(await page.frameLocator("[data-slide='1'] iframe").locator("[data-campo=titulo]").innerText() === "outra capa", "a capa mudou como pedido");
await mesa.getByLabel("Tirar o slide 3").click(); await page.waitForTimeout(600);
ok(await mesa.locator("[data-slide]").count() === 3, "dá para tirar um slide");
await page.reload(); await mesa.locator("[data-slide='3']").waitFor({ timeout: 40000 });
ok(await mesa.locator("[data-fotos-ia] img").count() === 4, "fechou no meio: volta de onde parou");
ok(t.loja_posts[0].imagens.length === 0, "nada é gravado antes de colocar no calendário");
await page.waitForTimeout(800);
await mesa.getByRole("button", { name: "Colocar no calendário da loja" }).click();
await mesa.getByText("o carrossel está no Conteúdo da semana").waitFor({ timeout: 60000 });
const p = t.loja_posts[0];
ok(t.loja_posts.length === 1 && p.imagens.length === 3 && p.imagens.map((i) => i.valores.__slide).join() === "1,2,3" && p.imagens[0].modelo_id === "m1", "as imagens entram no post certo, na ordem");
ok(p.status === "Programado" && p.data === "2099-01-07" && p.legenda === "Legenda do post", "a data e a legenda do post ficam");
await page.screenshot({ path: "/tmp/montador-ia.png", fullPage: true });
await browser.close();
console.log(falhas.length ? `\n${falhas.length} falha(s)` : "\nTudo certo.");
process.exit(falhas.length ? 1 : 0);
