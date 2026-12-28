// Teste de tela: guia em cada tela, Dados da loja uma pergunta por vez com voz, e ideia da análise que vira post.
// Rode com o site servido: node testes/guia-voz-ideia.mjs [porta]   (PRINTS=pasta salva as telas)
import { createRequire } from "node:module";
import { simular, lojaBase, conteudoLiberado } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const TELAS = [["computador", { width: 1280, height: 860 }], ["celular", { width: 390, height: 844 }]];
const print = async (page, nome) => { if (process.env.PRINTS) await page.screenshot({ path: `${process.env.PRINTS}/${nome}.png` }); };
/** Microfone de mentira: ao começar, "ouve" uma frase. */
const microfone = (page) => page.addInitScript(() => {
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    start() { window.__ouvindo = true; setTimeout(() => this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "vender mais para quem já é cliente" } }] }), 50); }
    stop() { window.__ouvindo = false; this.onend?.(); }
  };
});

for (const [nome, viewport] of TELAS) {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e) => { throw new Error("erro na página: " + e.message); });
  await microfone(page);
  const l = lojaBase({ diagnostico: false });
  l.tabelas.personalizacao = l.tabelas.personalizacao.filter((p) => p.etapa !== 1);
  const banco = await simular(page, { tabelas: { ...l.tabelas, ...conteudoLiberado(l.portal) } });

  // 1) Guia
  await page.goto(`${BASE}/personalizacao/`);
  await page.getByRole("button", { name: "Guia desta tela" }).click();
  const guia = page.getByRole("dialog", { name: "Guia desta tela" });
  ok(/Preencher os Dados da loja/.test(await guia.innerText()) && /Falta 1 etapa/.test(await guia.innerText()), `${nome}: o guia mostra o próximo passo da loja`);
  ok(/É daqui que sai o seu Diagnóstico/.test(await guia.innerText()), `${nome}: o guia explica a tela aberta`);
  ok(await guia.getByText("Você já está aqui").count() === 1, `${nome}: já na tela do passo, não manda para o mesmo lugar`);
  await print(page, `guia-${nome}`);
  const topo = await page.locator(".ferramentas .redondo:visible").evaluateAll((bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size);
  ok(topo === 1, `${nome}: os botões do topo ficam numa linha só`);
  await page.keyboard.press("Escape");
  ok(await guia.count() === 0, `${nome}: Esc fecha o guia`);

  // 2) Dados da loja
  await page.goto(`${BASE}/personalizacao/etapa/?n=1`);
  await page.getByText(/Pergunta 1 de \d+/).waitFor();
  ok(await page.locator("form label.rotulo:visible").count() === 1, `${nome}: uma pergunta por vez`);
  const ate = async (id) => { for (let k = 0; k < 20 && !(await page.locator(`#${id}`).isVisible()); k++) await page.getByRole("button", { name: "Próxima" }).click(); };
  await page.locator("form input:visible, form select:visible").first().waitFor();
  await ate("maior_desafio");
  await page.getByRole("button", { name: "Responder falando" }).click();
  await page.waitForFunction(() => document.getElementById("maior_desafio").value.includes("quem já é cliente"));
  ok(true, `${nome}: a fala vira texto no campo`);
  const cor = await page.getByRole("button", { name: /Ouvindo/ }).evaluate((b) => { const c = getComputedStyle(b); return [c.color, c.backgroundColor]; });
  ok(cor[0] !== cor[1], `${nome}: dá para ler o botão enquanto ouve`);
  await page.locator("form").last().scrollIntoViewIfNeeded(); await page.getByRole("button", { name: "Próxima" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300); await print(page, `voz-${nome}`);
  await page.getByRole("button", { name: "Próxima" }).click();
  ok(await page.evaluate(() => window.__ouvindo) === false, `${nome}: passar de pergunta desliga o microfone`);
  await page.reload();
  await page.getByText("As respostas que você já tinha começado voltaram").waitFor();
  ok(await page.locator("#maior_desafio").inputValue() === "vender mais para quem já é cliente", `${nome}: fechou no meio, a resposta volta`);
  ok(!banco.chamadas.some((c) => c.tabela === "personalizacao"), `${nome}: nada vai para a equipe antes de salvar`);
  await page.getByRole("button", { name: "Ver todas as perguntas" }).click();
  ok(await page.locator("form label.rotulo:visible").count() > 5, `${nome}: dá para ver todas`);
  await page.getByRole("button", { name: "Responder uma por vez" }).click();
  while (await page.getByRole("button", { name: "Próxima" }).count()) await page.getByRole("button", { name: "Próxima" }).click();
  await page.getByRole("button", { name: "Salvar etapa" }).click();
  await page.waitForURL(/salvo=/);
  const salvo = banco.chamadas.find((c) => c.tabela === "personalizacao" && c.metodo === "POST")?.corpo;
  ok(salvo?.etapa === 1 && salvo.respostas.maior_desafio === "vender mais para quem já é cliente", `${nome}: salvar manda todas as respostas, mesmo as escondidas`);
  ok(await page.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith("lm_rascunho_etapa"))), `${nome}: o rascunho some depois de salvar`);
  await page.close();

  // 3) Ideia vira post
  const p2 = await browser.newPage({ viewport });
  p2.on("pageerror", (e) => { throw new Error("erro na página: " + e.message); });
  const l2 = lojaBase(), c = conteudoLiberado(l2.portal);
  c.metodo[0].dados.ideias = [["Reels", "3 looks com a mesma calça", "Mostre a peça em três ocasiões: trabalho, almoço e noite."], ["Stories", "Chegou hoje", "Abra a caixa junto com quem segue a loja e pergunte qual peça vestir primeiro."], ["Carrossel", "Como usar linho no dia a dia", "Uma dica por página, sempre com peça da loja."]].map(([formato, titulo, texto]) => ({ formato, titulo, texto }));
  const b2 = await simular(p2, { tabelas: { ...l2.tabelas, ...c } });
  await p2.goto(`${BASE}/conteudo/`);
  const cartao = p2.locator(".card", { has: p2.getByText("3 looks com a mesma calça", { exact: true }) }).last();
  await cartao.getByRole("button", { name: "Virar post" }).click();
  await cartao.getByRole("button", { name: "Criar o post" }).waitFor();
  await cartao.scrollIntoViewIfNeeded(); await print(p2, `ideia-${nome}`);
  await cartao.getByRole("button", { name: "Criar o post" }).click();
  await cartao.getByText("Na programação").waitFor();
  const post = b2.chamadas.find((x) => x.tabela === "loja_posts" && x.metodo === "POST")?.corpo;
  ok(post?.tema === "3 looks com a mesma calça" && post.origem === "ideia" && post.status === "Ideia" && post.formato === "Reels", `${nome}: a ideia entra na programação`);
  ok(b2.chamadas.filter((x) => x.tabela === "loja_posts" && x.metodo === "POST").length === 1, `${nome}: um post só`);
  await cartao.getByRole("link", { name: "Abrir o post" }).click();
  await p2.waitForURL(new RegExp(post.id));
  await p2.getByText("3 looks com a mesma calça").or(p2.locator('input[value="3 looks com a mesma calça"]')).first().waitFor();
  ok(true, `${nome}: abre o post criado`);
  await p2.close();
}
await browser.close();
console.log("guia, voz e ideia: tudo certo");
