// Teste de tela (plano aprovado pela Camilla em 23/12/2026): o Montador no formato Canva.
// Loja: Campanhas por mês (os 12 meses; dentro, campanhas, datas comemorativas e carrosséis do mês), atalhos por segmento
// e Avisos; primeiro o segmento; dentro dele, só as pastas dele: Campanhas por mês, Carrosséis e Imagem única (sem as peças de carrossel aprovado). O carrossel abre
// como unidade (telas em ordem, baixar e salvar com data juntas). Carrossel em revisão não aparece para a loja.
// Equipe: a fila de carrosséis recompostos com a sequência e o Aprovar.
// Rode com o site servido: node testes/montador-indice.mjs [porta]
import { createRequire } from "node:module";
import { conteudoLiberado, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const fuso = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(t));
const amanha = fuso(Date.now() + 86400000);
const browser = await chromium.launch();

const html = (cor) => `<div style="width:1080px;height:1350px;background:${cor}"><h1 data-campo="t1">Título</h1></div>`;
const design = (id, nome, colecao, segmento, ordem, extra = {}) => ({
  id, segmento, colecao, nome, grupo: colecao, ordem, largura: 1080, altura: 1350,
  campos: [{ chave: "t1", rotulo: "Título", tipo: "texto", valor: "Título" }], liberado: true, categoria: null, objetivo: "desejo",
  capa: null, origem: "canva", situacao: "aprovado", motivo: null, original: null, html: html("#fca"), ...extra,
});
const slide = (tit) => ({ tipo: "capa", kic: "", tit, pre: "", dica: tit });
const data = (id, nome, ordem) => ({ id, data_comemorativa: "Dia das Mães", segmento: "Todos", ordem, nome, descricao: nome, referencia_url: "https://exemplo/ref", referencia_perfil: "perfil", curtidas: null, comentarios: null, slides: [slide(nome)], liberado: true });
const car = (id, nome, colecao, pecas, situacao = "aprovado", fonte = "design") => ({ id, nome, colecao, fonte, pecas, situacao, motivo: null, ordem: 1, revisado_por: null, revisado_em: null });
function tabelas() {
  const l = lojaBase();
  const P = l.portal;
  Object.assign(l.tabelas.portais[0], { segmentos: ["feminino"], segmento_capa: "feminino" });
  Object.assign(l.tabelas.portal_entrada[0], { concluida_em: "2026-12-23T12:00:00Z", historico: [] });
  return { P, t: { ...l.tabelas, ...conteudoLiberado(P),
    loja_marca_kit: [{ portal_id: P, identidade: { cores: { fundo: "#F7F2EA", apoio: "#E8DCCB", destaque: "#A8743F", texto: "#3A2A20" } } }],
    loja_montadores: [], loja_posts: [], plano_mensal_itens: [], datas_comerciais: [], loja_acoes: [],
    modelos_design: [
      design("c1", "Capa da coleção", "Coleção Teste", "Multimarca feminina", 1), design("c2", "Look do dia", "Coleção Teste", "Multimarca feminina", 2),
      design("c3", "Depoimento", "Coleção Teste", "Multimarca feminina", 3), design("c4", "Frase solta", "Coleção Teste", "Multimarca feminina", 4),
      design("c5", "Peça com preço", "Coleção Teste", "Multimarca feminina", 5), design("c6", "Peça nova", "Coleção Teste", "Multimarca feminina", 6),
      design("n1", "Feliz Natal teste", "Fim de ano", "Todos os nichos", 1),
      design("j1", "Carrossel · 1 Capa", "Janeiro · Summer Collection", "Todos os nichos", 1), design("j2", "Carrossel · 2 Proposta", "Janeiro · Summer Collection", "Todos os nichos", 2),
      design("j3", "Story · É amanhã", "Janeiro · Summer Collection", "Todos os nichos", 3), design("j4", "Feed · Capa", "Janeiro · Summer Sale", "Todos os nichos", 1),
      design("j5", "Story · Campanha no ar", "Janeiro · Moda masculina", "Masculino", 1),
    ],
    modelos_carrossel: [{ ...car("k1", "Carrossel aprovado", "Coleção Teste", ["c1", "c2", "c3"]), textos: { c1: { t1: "Texto do carrossel" } } }, car("k2", "Carrossel em revisão", "Coleção Teste", ["c5", "c6"], "revisar"),
      car("k3", "Homenagem teste", "Dia das Mães", ["m1", "m2"], "aprovado", "data"),
      car("k4", "Carrossel da coleção", "Janeiro · Summer Collection", ["j1", "j2"]), car("k5", "Carrossel da Sale", "Janeiro · Summer Sale", ["j1", "j2"])],
    modelos_datas: [data("m1", "Capa lisa", 1), data("m2", "Notas do celular", 2), data("m3", "Oferta com botão", 3)],
    cal_modulos: [{ id: 12, titulo: "Dezembro", capa: "capas/12-dezembro.png" }, { id: 1, titulo: "Janeiro", capa: null }],
    modelos_mes: [{ id: "mm0", mes: "2026-11", segmento: "Multimarca feminina", ordem: 1, nome: "Lote antigo", descricao: null, referencia_url: null, slides: [slide("Capa")], liberado: true }, { id: "mm1", mes: "2026-12", segmento: "Multimarca feminina", ordem: 1, nome: "Coleção nova em poucas fotos", descricao: null, referencia_url: "https://exemplo/ref", referencia_perfil: "perfil", referencia_data: null, curtidas: null, comentarios: null, slides: [slide("Capa"), slide("Look 1"), slide("Look 2")], liberado: true }],
  } };
}
const rpc = { meu_contrato: () => [], contrato_foco: () => [] };

// Loja
{
  const { t } = tabelas();
  const page = await browser.newPage({ viewport: { width: 1300, height: 2600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc });
  // As capas do Calendário vêm do bucket privado, com link que vence (argv[5] = pasta com as capas, só para o print).
  await page.route("**/storage/v1/object/**calendario**", async (route) => {
    const cab = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: cab });
    if (req.method() === "POST") return route.fulfill({ status: 200, headers: cab, contentType: "application/json", body: JSON.stringify((JSON.parse(req.postData() ?? "{}").paths ?? []).map((path) => ({ path, error: null, signedURL: `/object/sign/calendario/${path}?token=x` }))) });
    const arquivo = req.url().match(/capas\/([\w-]+\.png)/)?.[1];
    if (process.argv[5] && arquivo) return route.fulfill({ status: 200, headers: cab, contentType: "image/png", path: `${process.argv[5]}/${arquivo}` });
    return route.fulfill({ status: 200, headers: cab, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/>' });
  });
  await page.goto(`${BASE}/conteudo/montador/`);
  const indice = page.locator("[data-indice-montador]");
  await indice.waitFor({ timeout: 20000 });
  await page.locator("[data-secao=unica]").waitFor({ timeout: 20000 });
  const abas = await indice.getByRole("tab").allInnerTexts();
  ok(JSON.stringify(abas.map((a) => a.trim())) === JSON.stringify(["Feminino", "Para todos os segmentos", "Campanhas por mês", "Carrosséis · 1", "Imagem única · 3"]), `primeiro o segmento da loja e, dentro dele, só as pastas dele (${abas.join(" · ")})`);
  ok(await page.locator("[data-indice-fechado]").count() === 1 && await page.locator("[data-meses], [data-segmento]").count() === 0, "nada abre sozinho: só o índice");
  await page.locator("[data-segmento-aba=todos]").click();
  ok(await indice.getByRole("link", { name: /Avisos da loja/ }).count() === 1, "Avisos da loja fica em Para todos os segmentos");
  await page.locator("[data-segmento-aba=feminino]").click();
  ok(await indice.getByRole("link", { name: /Avisos da loja/ }).count() === 0, "dentro do segmento, só o que é dele");
  await page.locator("[data-secao=unica]").click();
  const txt = await indice.innerText();
  ok(!/Referência/.test(await page.locator("main").innerText()), "a loja não vê a referência ao post original");
  // Imagem única: sem as peças do carrossel aprovado; as do carrossel em revisão continuam soltas.
  const unicas = await indice.locator("[data-segmento] .capa-nome").allInnerTexts();
  ok(unicas.includes("Frase solta") && !unicas.includes("Look do dia") && !unicas.includes("Capa da coleção"), `Imagem única sem as telas do carrossel aprovado (${unicas.join(", ")})`);
  ok(!/Carrossel em revisão/.test(txt), "carrossel em revisão não aparece para a loja");
  ok(!/É amanhã|Proposta/.test(txt), "as artes da campanha do mês ficam na pasta dela, não na Imagem única");
  ok(!/Feliz Natal teste/.test(txt), "o modelo de Natal fica na pasta da data, não no segmento");
  // O carrossel abre como unidade.
  await page.locator("[data-secao=carrosseis]").click();
  await page.waitForTimeout(1500);
  const capaTxt = await page.frameLocator("[data-carrossel-capa=k1] iframe").locator("body").innerText().catch(() => "");
  ok(/Texto do carrossel/.test(capaTxt), "a capa do carrossel mostra o texto reescrito do carrossel (a peça não muda)");
  await indice.getByRole("button", { name: "Abrir o carrossel Carrossel aprovado" }).click();
  const unidade = page.locator("[data-carrossel-unidade]");
  await unidade.waitFor({ timeout: 20000 });
  const telas = await unidade.locator("[data-slide] b").allInnerTexts();
  ok(telas.length === 3 && /Capa/.test(telas[0]), `o carrossel abre inteiro, com as telas em ordem (${telas.join(" · ")})`);
  ok(await unidade.getByRole("button", { name: "Baixar o carrossel (3 imagens)" }).count() === 1, "baixar o carrossel inteiro");
  await unidade.locator("input[type=date]").fill(amanha);
  await unidade.getByRole("button", { name: "Salvar o carrossel com data" }).click();
  await unidade.getByText(/já está no Conteúdo da semana/).waitFor({ timeout: 30000 }).catch(() => null);
  const post = banco.tabelas.loja_posts[0];
  ok(post && post.formato === "Carrossel" && (post.imagens ?? []).length === 3 && post.status === "Programado", `com data, as 3 telas entram juntas num post Programado (${post ? `${post.formato}, ${(post.imagens ?? []).length} imagens` : "sem post"})`);
  // Campanhas por mês: uma pasta por mês e, dentro, uma por campanha; dentro, carrosséis e artes por tipo.
  await indice.getByRole("tab", { name: "Campanhas por mês" }).click();
  const meses = await page.locator("[data-meses] .capa-nome").allInnerTexts();
  ok(JSON.stringify(meses) === JSON.stringify(["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"]), `os 12 meses, na ordem do ano (${meses.join(", ")})`);
  // A capa de cada mês é a do Calendário; mês sem capa (ou que falha) mostra a pasta e continua abrindo.
  await page.locator("[data-meses] img[data-capa-calendario]").first().waitFor({ timeout: 10000 }).catch(() => null);
  const capaDe = (m) => page.locator(`[data-secao="campanha:${m}"] img[data-capa-calendario]`);
  ok(/capas\/12-dezembro/.test(await capaDe("dezembro").getAttribute("src").catch(() => "") ?? ""), "Dezembro mostra a capa de dezembro do Calendário");
  ok(await capaDe("janeiro").count() === 0 && await page.locator('[data-secao="campanha:janeiro"] .quadrado-vazio').count() === 1, "mês sem capa cai na pasta simples");
  ok(await page.locator("[data-meses] .selo").count() === 1 && /Modelos em breve/.test(await page.locator('[data-secao="campanha:abril"]').innerText()), "um selo Este mês, e mês sem conteúdo diz Modelos em breve");
  if (process.argv[4]) await page.locator("[data-meses]").screenshot({ path: process.argv[4] });
  await page.getByRole("button", { name: "Abrir Dezembro" }).click();
  const dez = page.locator("[data-campanhas=dezembro]");
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], clip: { x: 200, y: 0, width: 1100, height: 1000 } });
  ok(JSON.stringify(await dez.locator(".capa-nome").allInnerTexts()) === JSON.stringify(["Natal e Ano Novo", "Carrosséis do mês"]), "Dezembro tem o Natal e os carrosséis do mês");
  await dez.getByRole("button", { name: "Abrir a pasta Natal e Ano Novo" }).click();
  ok(/Feliz Natal teste/.test(await dez.innerText()), "o Natal traz as artes de fim de ano");
  await dez.getByRole("button", { name: "← Dezembro" }).click();
  await dez.getByRole("button", { name: "Abrir a pasta Carrosséis do mês" }).click();
  ok(/Coleção nova em poucas fotos/.test(await dez.innerText()) && !/Lote antigo/.test(await dez.innerText()), "os carrosséis de dezembro, sem os de novembro");
  await dez.getByRole("button", { name: "← Dezembro" }).click();
  await dez.getByRole("button", { name: "← Todos os meses" }).click();
  await page.getByRole("button", { name: "Abrir Janeiro" }).click();
  const camp = page.locator("[data-campanhas=janeiro]");
  const pc = await camp.locator(".capa-nome").allInnerTexts();
  ok(JSON.stringify(pc) === JSON.stringify(["Summer Collection", "Summer Sale"]), `uma pasta por campanha, sem a masculina para loja só feminina (${pc.join(", ")})`);
  await camp.getByRole("button", { name: "Abrir a pasta Summer Collection" }).click();
  const ct = await camp.innerText();
  ok(/Carrosséis/i.test(ct) && /Carrossel da coleção/.test(ct) && /Stories/i.test(ct) && /É amanhã/.test(ct) && !/Proposta/.test(ct) && !/Carrossel da Sale/.test(ct), "dentro: o carrossel inteiro e as artes por tipo, sem as telas soltas");
  await camp.getByRole("button", { name: "Abrir o carrossel Carrossel da coleção" }).click();
  await page.locator("[data-carrossel-unidade=k4]").waitFor({ timeout: 20000 });
  ok(true, "o carrossel da campanha abre inteiro");
  await camp.getByRole("button", { name: "← Janeiro" }).click();
  await camp.getByRole("button", { name: "Abrir a pasta Summer Sale" }).click();
  ok(/Carrossel da Sale/.test(await camp.innerText()) && await camp.locator("[data-tipo=Feed]").count() === 1, "a Summer Sale tem o carrossel e o Feed dela");
  // Novembro tem os carrosséis de novembro; abril ainda não tem nada e diz isso.
  await camp.getByRole("button", { name: "← Janeiro" }).click();
  await camp.getByRole("button", { name: "← Todos os meses" }).click();
  await page.getByRole("button", { name: "Abrir Novembro" }).click();
  await page.getByRole("button", { name: "Abrir a pasta Carrosséis do mês" }).click();
  ok(/Lote antigo/.test(await page.locator("[data-campanhas=novembro]").innerText()), "os carrosséis de novembro ficam em Novembro");
  await page.getByRole("button", { name: "← Novembro" }).click();
  await page.getByRole("button", { name: "← Todos os meses" }).click();
  await page.getByRole("button", { name: "Abrir Abril" }).click();
  ok(await page.locator("[data-mes-vazio]").count() === 1, "mês sem conteúdo abre e avisa que os modelos entram ali");
  await page.getByRole("button", { name: "← Todos os meses" }).click();
  // Data comemorativa: a pasta dela dentro do mês; a de Mães com o carrossel e as soltas.
  await page.getByRole("button", { name: "Abrir Maio" }).click();
  const mai = page.locator("[data-campanhas=maio]");
  ok(JSON.stringify(await mai.locator(".capa-nome").allInnerTexts()) === JSON.stringify(["Dia das Mães"]), "o Dia das Mães fica dentro de Maio");
  await page.getByRole("button", { name: "Abrir a pasta Dia das Mães" }).click();
  const dt = await mai.innerText();
  ok(/Homenagem teste/.test(dt) && /Oferta com botão/.test(dt) && !/Notas do celular\n/.test(dt.split("Imagem única")[1] ?? ""), "na pasta da data: o carrossel e, à parte, as soltas que não estão nele");
  await page.close();
}

// Equipe: a fila de carrosséis recompostos, com a sequência e o Aprovar.
{
  const { t } = tabelas();
  t.perfis.push({ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null });
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { tabelas: t, rpc, usuario: { id: "u-eq", email: "e@e.com" } });
  await page.goto(`${BASE}/equipe/modelos/`);
  await page.getByRole("button", { name: /Carrosséis recompostos para revisar · 1/ }).click({ timeout: 20000 });
  const cartao = page.locator("[data-carrossel=k2]");
  await cartao.waitFor({ timeout: 10000 });
  ok(await cartao.locator("[data-tela]").count() === 2 && /1 · Capa/.test(await cartao.innerText()), "a sequência proposta aparece tela por tela");
  await cartao.getByRole("button", { name: "Tela 1 para depois" }).click();
  await page.waitForTimeout(500);
  ok(JSON.stringify(banco.tabelas.modelos_carrossel.find((c) => c.id === "k2").pecas) === JSON.stringify(["c6", "c5"]), "reordenar grava a sequência");
  await cartao.getByRole("button", { name: "Editar o texto" }).first().click();
  await cartao.locator("[data-editar-texto] textarea").first().fill("Capa nova do carrossel");
  await cartao.getByRole("button", { name: "Salvar o texto" }).click();
  await page.waitForTimeout(500);
  const k2 = banco.tabelas.modelos_carrossel.find((c) => c.id === "k2");
  ok(k2.textos?.c6?.t1 === "Capa nova do carrossel" && banco.tabelas.modelos_design.find((d) => d.id === "c6").campos[0].valor === "Título", "editar o texto grava no carrossel, sem mudar a peça");
  await cartao.getByRole("button", { name: "Aprovar o carrossel" }).click();
  await page.waitForTimeout(500);
  ok(banco.tabelas.modelos_carrossel.find((c) => c.id === "k2").situacao === "aprovado", "Aprovar libera o carrossel para as lojas");
  ok(await page.locator("[data-carrossel=k2]").count() === 0 && await page.locator("[data-carrossel-feito]").count() === 1, "aprovado sai da fila \"Para revisar\" na hora, com o aviso");
  ok(/Para revisar · 0/.test(await page.locator("[data-carrosseis-revisar]").innerText()), "o contador da fila baixa");
  await page.close();
}

// Loja com moda masculina: a pasta masculina aparece dentro do segmento Masculino.
{
  const { t } = tabelas();
  Object.assign(t.portais[0], { segmentos: ["feminino", "masculino"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 1400 } });
  await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-segmento-aba=masculino]").click({ timeout: 20000 });
  await page.locator("[data-secao=campanhas]").click();
  await page.locator('[data-secao="campanha:janeiro"]').click();
  const pc = await page.locator("[data-campanhas] .capa-nome").allInnerTexts();
  ok(pc[0] === "Moda masculina" && pc.length === 3, `no Masculino, a campanha dele vem primeiro e depois as de todos (${pc.join(", ")})`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no celular, sem sobra lateral");
  await page.close();
}

// Loja só de utilidades e livraria: a campanha de moda de janeiro não aparece.
{
  const { P, t } = tabelas();
  Object.assign(t.portais[0], { segmentos: ["feminino"], segmento_capa: null, segmento: null });
  t.personalizacao = [...(t.personalizacao ?? []).filter((x) => x.etapa !== 1), { portal_id: P, etapa: 1, respostas: { segmento: "Utilidades e papelaria" }, concluida: true }];
  const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
  await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/conteudo/montador/`);
  await page.locator("[data-secao=campanhas]").click({ timeout: 20000 });
  await page.locator('[data-secao="campanha:janeiro"]').click({ timeout: 20000 });
  ok(await page.locator("[data-mes-vazio]").count() === 1 && await page.locator("[data-campanhas=janeiro] .capa-modelo").count() === 0, "loja de utilidades e livraria não recebe a campanha de moda de janeiro");
  await page.close();
}

await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("montador-indice: tudo certo");
