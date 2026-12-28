// Teste de tela: CALENDÁRIO ESTRATÉGICO 2027, o fundamento 04.2 do Club (/cursos/calendario). O conteúdo daqui é inventado: o real mora só no banco.
// O bloqueio de verdade é do banco (migrações 0371 e 0372); aqui se confere o que a tela faz com cada resposta dele.
// 1) Mentorado: entra pelo Club (sem item próprio no menu), com o curso fechado ou não; mês com cadeado não abre; mês liberado abre e guarda a resposta.
// 2) Compradora do Calendário: sem o menu da loja, vê o mapa inteiro do Club e só o 04.2 abre; link de outra área volta para o mapa.
// 3) Sem compra: só a página do programa, sem conteúdo.
// 4) Programa em rascunho e Club fechado: a loja vê o aviso, sem mapa.
// 6) Rascunho (migração 0373): a loja continua com o que está no ar; quem o banco deixa ver o rascunho recebe as aulas novas, com ação da semana e anexos.
// 7) "Ver 100% como a loja" na conta de teste da Compradora (portais.so_calendario, migração 0374): a equipe vê o mesmo que ela.
// Rode com o site servido: node testes/calendario-2027.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();

const MAPA = [
  { id: "m01", titulo: "Módulo 01 · Teste um", promessa: "p", bonus: [], fundamentos: [{ codigo: "01.1", titulo: "Fechado um", promessa: "descrição" }] },
  { id: "m04", titulo: "Módulo 04 · Teste quatro", promessa: "p", bonus: [], fundamentos: [{ codigo: "04.1", titulo: "Fechado dois", promessa: null }, { codigo: "04.2", titulo: "Calendário estratégico", promessa: "p" }] },
];
const opcao = (letra, nome) => ({ modulo_id: 1, letra, nome, dados: { titulo: `Título ${letra}`, problema: "p", saida: "s", tarefa_estrategia: "t", para: ["x"], preparacao: [["01/12", "antes", `prepara ${letra}`]], dias: [{ data: "2027-01-02", canal: "Stories", fase: "no_ar", texto: `dia ${letra}` }], tarefa_dias: "t", erro: ["e", "e"] } });
async function abrir(acesso, { comprador = false, contaDeTeste = false } = {}) {
  const l = lojaBase();
  if (comprador) { Object.assign(l.tabelas.perfis[0], { papel: "comprador", portal_id: null }); l.tabelas.portais = []; }
  if (contaDeTeste) {
    Object.assign(l.tabelas.perfis[0], { papel: "equipe", portal_id: null, aprova: true });
    Object.assign(l.tabelas.portais[0], { so_calendario: true });
  }
  const programa = { nome: "Programa teste", preco_centavos: 14700, link_compra: null, publicado_mentorados: acesso === "mentorado", publicado_venda: false };
  const page = await browser.newPage({ viewport: { width: 1300, height: 1600 } });
  page.on("pageerror", (e) => ok(false, `erro na página: ${e.message}`));
  const banco = await simular(page, {
    ...(contaDeTeste ? { local: { lm_portal: l.tabelas.portais[0].id, lm_como_loja: "1" } } : {}),
    tabelas: { ...l.tabelas,
      cal_modulos: [{ id: 0, ciclo: null, titulo: "Introdução", situacao: "liberado" }, { id: 1, ciclo: 1, titulo: "Janeiro", situacao: "liberado" }, { id: 2, ciclo: 1, titulo: "Fevereiro", situacao: "cadeado", abre_em: "Abre em janeiro" }],
      cal_conteudo: [{ modulo_id: 0, dados: {} }, { modulo_id: 1, dados: { exemplos: {}, tarefas: {}, datas: [], medir: [], escolha: { titulo: "Escolha", texto: "t" } } }],
      hub_config: [{ chave: "curso", valor: { aberto: false } }],
      cal_opcoes: [opcao("A", "Primeira"), opcao("B", "Segunda")], cal_aulas: [], cal_respostas: [], cal_progresso: [] },
    rpc: { cal_acesso: () => acesso, cal_abertos: () => (acesso === "comprador" ? [0, 1, 2] : [0, 1]), club_mapa: () => (acesso === "nenhum" ? null : MAPA), cal_entrar: () => ({ acesso, participante: acesso === "nenhum" ? null : "c1", programa }) },
  });
  return { page, banco };
}
const caminho = (page) => new URL(page.url()).pathname;

async function mentorado() {
  const { page, banco } = await abrir("mentorado");
  await page.goto(`${BASE}/inicio/`);
  await page.locator('aside.side a[href*="/cursos"]').first().waitFor({ timeout: 20000 });
  ok(await page.locator('aside.side a[href*="calendario-2027"], aside.side a[href*="/cursos/calendario"]').count() === 0, "mentorado: sem entrada separada no menu, só o Club");
  await page.goto(`${BASE}/cursos/`);
  await page.locator(".mapa-club [data-vitrine]").first().waitFor({ timeout: 20000 });
  ok(await page.locator(".mapa-club a[data-aberto]").count() === 1 && await page.locator(".cv-complemento .c27-modulo").count() === 3 && await page.getByText("Abre com o Club").count() === 0 && await page.getByText("Conhecer o Club").count() === 0, "mentorado: com o curso fechado, o Club abre só o 04.2, com o programa como complemento e sem oferta");
  await page.goto(`${BASE}/calendario-2027/modulo/?n=1`);
  await page.waitForURL(/cursos\/calendario\/modulo\/?\?n=1/, { timeout: 15000 }).catch(() => null);
  ok(page.url().includes("/cursos/calendario/modulo") && page.url().includes("n=1"), "endereço antigo abre o mesmo mês dentro do 04.2");
  await page.goto(`${BASE}/cursos/calendario/`);
  await page.locator(".c27-modulo").first().waitFor({ timeout: 20000 });
  ok(await page.locator(".c27-modulo.fechado").count() === 1, "mentorado: o mês com cadeado não abre");
  await page.goto(`${BASE}/cursos/calendario/modulo/?n=1`);
  await page.locator(".c27-etapas button").nth(2).click();
  await page.locator(".c27-escolha.op-B button").click();
  await page.locator(".c27-etapas button").nth(3).click();
  const t = await page.locator(".c27-etapa").innerText();
  ok(t.includes("prepara B") && !t.includes("prepara A"), "mentorado: a preparação mostra só a opção escolhida");
  await page.locator(".c27-etapas button").nth(6).click();
  await page.locator(".c27-campo", { hasText: "Meta em R$" }).locator("input").fill("50.000");
  await page.locator(".c27-campo", { hasText: "Ticket médio" }).locator("input").fill("230");
  await page.waitForTimeout(2000);
  ok(await page.locator(".c27-conta strong").innerText() === "218", "mentorado: meta ÷ ticket arredonda para cima (218)");
  ok(banco.tabelas.cal_respostas.some((r) => r.valor === "50.000"), "mentorado: a resposta foi guardada sozinha");
  await page.close();
}
// 6) Rascunho ao lado do publicado
async function rascunhoAoLado() {
  const { page, banco } = await abrir("mentorado");
  banco.tabelas.cal_aulas.push({ id: "velha", modulo_id: 0, ordem: 1, titulo: "Aula no ar", ativa: true, video_url: null, dados: {} }, { id: "guardada", modulo_id: 0, ordem: 2, titulo: "Aula guardada", ativa: false, video_url: null, dados: {} });
  banco.tabelas.cal_rascunho = [];
  await page.goto(`${BASE}/cursos/calendario/modulo/?n=0`);
  await page.locator(".c27-aula-topo").first().waitFor({ timeout: 20000 });
  const antes = await page.locator(".c27").innerText();
  ok(antes.includes("Aula no ar") && !antes.includes("Aula guardada"), "sem rascunho liberado, a loja vê a versão no ar e nunca a aula guardada");
  banco.tabelas.cal_anexos = [{ id: "a1", nome: "Material um", modulo_id: 0, arquivo: null }, { id: "a2", nome: "Material dois", modulo_id: 0, arquivo: "modulos/00/x.pdf" }];
  banco.tabelas.cal_rascunho = [{ modulo_id: 0, liberado_em: null, dados: { modulo: { titulo: "Comece" }, conteudo: {}, aulas: [{ id: "0.0", ordem: 0, titulo: "Aula nova", video_url: null, dados: { ref: "0.0", descricao: "d", acao: "Faça a conta", anexos: ["a1", "a2"], metodo: { pilar: "Pilar um", texto: "Conversa com outra aula." } } }] } }];
  await page.reload();
  await page.locator(".c27-acao").first().waitFor({ timeout: 20000 });
  const depois = await page.locator(".c27").innerText();
  ok(depois.includes("Aula nova") && !depois.includes("Aula no ar") && depois.includes("Faça a conta") && depois.includes("Ligação com o Método"), "no rascunho: aula nova com ação da semana e ligação com o Método");
  ok(depois.includes("PDF em breve") && await page.locator(".c27-anexo button").count() === 1, "anexo sem PDF mostra o espaço; com PDF, baixa; a loja não sobe nada");
  ok(await page.getByText("Liberar", { exact: false }).count() === 0, "a loja não vê a barra do rascunho");
  await page.close();
}
// 5) Campanha contada da abertura: sem data, o exemplo; com a data da loja, a preparação e os dias acompanham. Três opções.
async function contadaDaAbertura() {
  const { page, banco } = await abrir("mentorado");
  Object.assign(banco.tabelas.cal_modulos[2], { situacao: "liberado" });
  banco.tabelas.cal_conteudo.push({ modulo_id: 2, dados: { exemplos: {}, tarefas: {}, datas: [], medir: [], escolha: { titulo: "Escolha", texto: "t" } } });
  for (const letra of ["A", "B", "C"]) {
    const o = opcao(letra, `Opção ${letra}`);
    Object.assign(o, { modulo_id: 2 }); Object.assign(o.dados, { abertura: "2027-02-18", preparacao: [["04/02", "2 semanas antes", "prepara"], ["18/02", "abre", "abriu"]], preparacao_dias: [-14, 0],
      dias: [{ quando: "Véspera", salto: -1, canal: "Stories", fase: "pronta", texto: "amanhã" }, { quando: "Dia 9", canal: "Stories", fase: "fim", texto: "obrigada" }] });
    banco.tabelas.cal_opcoes.push(o);
  }
  await page.goto(`${BASE}/cursos/calendario/modulo/?n=2`);
  await page.locator(".c27-etapas button").nth(2).click();
  ok(await page.locator(".c27-escolha").count() === 3, "abertura: as três opções aparecem");
  await page.locator(".c27-escolha.op-C button").click();
  await page.locator(".c27-etapas button").nth(3).click();
  ok((await page.locator(".c27-prep").innerText()).includes("04/02") && (await page.locator(".c27-abertura").innerText()).includes("Exemplo de datas"), "abertura: sem a data da loja, mostra o exemplo avisando que é exemplo");
  await page.locator(".c27-abertura input").fill("2027-03-01");
  await page.waitForTimeout(1500);
  ok((await page.locator(".c27-prep").innerText()).includes("15/02"), "abertura: a preparação anda com a data da loja");
  await page.locator(".c27-etapas button").nth(4).click();
  const t = await page.locator(".c27-dias").innerText();
  ok(t.includes("28/02, dom") && t.includes("Dia 9"), "abertura: o calendário mostra a data de cada dia, e o dia sem conta fica só com o nome");
  await page.close();
}
async function comprador() {
  const { page } = await abrir("comprador", { comprador: true });
  for (const r of ["inicio", "clientes", "equipe/lojas", "cursos/fundamento", "cursos/raio-x"]) {
    await page.goto(`${BASE}/${r}/`);
    await page.waitForURL(/\/cursos\/$/, { timeout: 15000 }).catch(() => null);
    ok(/\/cursos\/$/.test(caminho(page)), `compradora: /${r} volta para o mapa`);
  }
  await page.locator(".mapa-club [data-vitrine]").first().waitFor({ timeout: 20000 });
  ok(await page.locator(".mapa-club [data-vitrine]").count() === 2 && await page.locator(".mapa-club a[data-aberto]").count() === 1, "compradora: vê todos os fundamentos e só o 04.2 é link");
  ok(await page.locator(".mapa-club [data-vitrine]", { hasText: "Abre com o Club" }).count() === 2, "compradora: o resto marcado com o cadeado do Club");
  ok((await page.locator(".cv-heroi h1").innerText()).includes("Calendário Estratégico") && await page.locator(".cv-inicio .c27-modulo a").count() === 1, "compradora: o programa vem primeiro, aberto");
  await page.locator(".mapa-club [data-vitrine]").first().click();
  ok((await page.locator(".cv-detalhe").innerText()).includes("Parte do Club Lojas Magnéticas") && /\/cursos\/$/.test(caminho(page)), "compradora: tocar na área fechada explica o que ela é, sem sair da tela");
  await page.locator(".mapa-club a[data-aberto]").click();
  await page.locator(".c27-modulo").first().waitFor({ timeout: 20000 });
  ok(await page.locator("aside.side").count() === 0, "compradora: sem o menu da loja");
  await page.close();
}
async function contaDeTeste() {
  const { page } = await abrir("equipe", { contaDeTeste: true });
  for (const r of ["inicio", "gestao/caixa", "plano-mensal", "leitura", "conteudo/montador", "cursos/raio-x"]) {
    await page.goto(`${BASE}/${r}/`);
    await page.waitForURL(/\/cursos\/$/, { timeout: 15000 }).catch(() => null);
    ok(/\/cursos\/$/.test(caminho(page)), `conta de teste, como a loja: /${r} volta para o mapa`);
  }
  await page.locator(".mapa-club [data-vitrine]").first().waitFor({ timeout: 20000 });
  ok(await page.locator("aside.side").count() === 0 && await page.locator(".mapa-club a[data-aberto]").count() === 1, "conta de teste: sem menu da mentoria e só o 04.2 abre");
  ok(await page.locator(".mapa-club [data-vitrine]", { hasText: "Abre com o Club" }).count() === 2 && await page.getByText("Abre em breve").count() === 0, "conta de teste: módulos fechados com o selo, sem promessa de abertura");
  await page.goto(`${BASE}/cursos/calendario/`);
  await page.locator(".c27-modulo").first().waitFor({ timeout: 20000 });
  ok(await page.locator(".c27-equipe, .c27-equipe-link").count() === 0, "conta de teste: sem os botões da equipe");
  await page.getByRole("button", { name: "Voltar para a visão da equipe" }).click();
  await page.waitForURL(/equipe\/portal/, { timeout: 15000 }).catch(() => null);
  ok(/equipe\/portal/.test(caminho(page)), "conta de teste: a equipe volta para a visão dela");
  await page.close();
}
// 8) Data de abrir igual para todo mundo (abre_dia, migração 0383): antes dela, fechado com a data; a mentorada e a compradora veem o mesmo.
async function dataIgualParaTodos() {
  for (const quem of ["mentorado", "comprador"]) {
    const { page, banco } = await abrir(quem, { comprador: quem === "comprador" });
    Object.assign(banco.tabelas.cal_modulos[2], { abre_dia: "2099-01-10", prepara_em: "2026-01-01" });
    banco.tabelas.cal_conteudo.push({ modulo_id: 2, dados: {} });
    await page.route("**/rpc/cal_abertos*", (r) => r.fulfill({ json: [0, 1] }));
    await page.goto(`${BASE}/cursos/calendario/`);
    await page.locator(".c27-modulo.fechado").first().waitFor({ timeout: 20000 });
    ok((await page.locator(".c27-modulo.fechado").innerText()).includes("Abre em 10/01"), `${quem}: o mês com data marcada mostra a mesma data`);
    await page.close();
  }
}
async function semCompra() {
  const { page } = await abrir("nenhum", { comprador: true });
  await page.goto(`${BASE}/cursos/calendario/modulo/?n=1`);
  await page.locator(".c27").waitFor({ timeout: 20000 });
  const t = await page.locator(".c27").innerText();
  ok(!t.includes("Preparação") && t.includes("As vendas abrem em breve"), "sem compra: só a página do programa");
  await page.close();
}
async function rascunho() {
  const { page } = await abrir("nenhum");
  await page.goto(`${BASE}/inicio/`);
  await page.locator("aside.side .nav-area").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(2000);
  await page.goto(`${BASE}/cursos/`);
  await page.getByText("O curso abre em breve").waitFor({ timeout: 20000 }).catch(() => null);
  ok(await page.getByText("O curso abre em breve").count() === 1 && await page.locator(".mapa-club").count() === 0, "rascunho: a loja vê o aviso, sem mapa");
  await page.close();
}
await Promise.all([mentorado(), contadaDaAbertura(), rascunhoAoLado(), comprador(), contaDeTeste(), dataIgualParaTodos(), semCompra(), rascunho()]);
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("\nTudo certo.");
