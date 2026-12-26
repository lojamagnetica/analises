// Teste de tela: Revisar e liberar, a lista única por loja (Editar, Aprovar, Excluir em cada item). Dados de mentira.
// Rode com o site servido: node testes/revisar-liberar.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const SHOTS = process.env.SHOTS ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const A = "aaaaaaaa-2222-3333-4444-555555555555", B = "bbbbbbbb-2222-3333-4444-555555555555", C = "cccccccc-2222-3333-4444-555555555555";
const camilla = { id: "u-ca", nome: "Camilla Teste", email: "ca@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true };
const claudia = { id: "u-cl", nome: "Claudia Teste", email: "cl@teste.com", papel: "equipe", portal_id: null, aprova: false, monta: true, conversas_equipe: true };
const plano = { resumo: "", pedidos: [], fora: [], meses: [
  { mes: 1, tema: "Estoque que gira", porque: "", tarefas: ["Separar as peças paradas em 3 grupos", "Montar a arara de giro na entrada da loja"] },
  { mes: 2, tema: "Clientes de volta", porque: "", tarefas: ["Chamar as clientes sem compra há 90 dias"] }] };
const preparo = (id, x) => ({ portal_id: id, transcricoes: {}, escolha: { gargalo: "Estoque", alavanca: "Base de clientes", obs: "" }, perguntas: [], ajustes: {}, fila: [], fila_atual: null, notas_conferir: [], conferencia: {}, plano: null, guia: null, updated_at: "2026-12-21T10:00:00Z", ...x });
const tabelas = () => ({
  portais: [[A, "Loja Alfa"], [B, "Loja Beta"], [C, "Loja Gama"]].map(([id, loja]) => ({ id, loja, tipo: "Mentoria", ativo: true, menu_oculto: [], menu_trancado: [], cs_acompanha: true })),
  hub_config: [{ chave: "plano_mensal", valor: { ligado: true } }],
  diagnostico_preparo: [
    // A: plano pronto (o agente já está em outra parada) e guia já no ar. B: guia com 2 pontos. C: plano já aplicado.
    preparo(A, { plano, guia: { resumo: { frase: "Frase A" } }, guia_frase: "Frase A", agente: { estado: "pronto", parada: "plano", fim: "2026-12-14T10:00:00Z" } }),
    preparo(B, { guia: { resumo: { frase: "Frase B" } }, guia_frase: "Frase B", g_sem: [{ valor: "10" }, { valor: "20" }], agente: { estado: "pronto", parada: "guia", fim: "2026-12-19T10:00:00Z", segurada: 2 } }),
    preparo(C, { plano: { ...plano, aplicado_em: "2026-12-20T10:00:00Z", aplicado_mes: "2027-01" }, agente: { estado: "aplicado", parada: "plano" } }),
  ],
  loja_diagnostico: [{ portal_id: A, loja: "", status: "liberada", liberada_em: "2026-12-10T10:00:00Z", updated_at: "2026-12-10T10:00:00Z", guia_frase: "Frase A", dados: {} }],
  loja_campanhas: [
    { id: "c1", portal_id: A, nome: "Festa de Janeiro", inicio: "2027-01-10", planejada: false, status: "rascunho", updated_at: "2026-12-23T10:00:00Z" },
    { id: "c2", portal_id: B, nome: "Volta às aulas", inicio: "2027-01-20", planejada: false, status: "rascunho", updated_at: "2026-12-23T10:00:00Z" }],
  loja_combinados: [
    { id: "k1", portal_id: B, texto: "Mandar o caixa toda segunda", quem: "loja", prazo: "2027-01-04", status: "rascunho", impacta: null, excecao_camilla: false, created_at: "2026-12-22T10:00:00Z" },
    { id: "k2", portal_id: B, texto: "Gravar o provador da semana", quem: "loja", prazo: "2027-01-05", status: "rascunho", impacta: true, excecao_camilla: false, created_at: "2026-12-22T10:00:00Z" }],
  plano_itens: [{ id: "pi1", portal_id: A, mes: 1, ordem: 1, texto: "Separar as peças paradas em 3 grupos", feito: false }],
  plano_mensal_itens: [], loja_plano_mes: [], loja_area_estado: [], loja_gestao: [], loja_analise_perfil: [], loja_analise_extra: [], loja_ciclo: [], loja_reunioes: [], loja_leituras: [], loja_historia: [],
  acoes: [], pautas: [], modelos_design: [], reunioes_gravadas: [], equipe_lembretes: [], demandas: [], liberacoes_registro: [], liberacoes_excluidas: [], equipe_conversas: [], reunioes: [], contratos: [], fichas: [],
});
const browser = await chromium.launch();
async function abrir(perfil, viewport = { width: 1240, height: 1200 }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1.5 });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await page.clock.setFixedTime(new Date("2026-12-26T19:00:00-03:00"));
  const banco = await simular(page, { usuario: { id: perfil.id, email: perfil.email }, tabelas: { ...tabelas(), perfis: [camilla, claudia] }, rpc: {
    checklist_operacional: (a) => (a.p_id === "c2" ? ["Datas de início e fim.", "O foco de cada semana (semana 1 em diante)."] : []),
    liberar_operacional: (a, b) => { b.tabelas.loja_campanhas.find((x) => x.id === a.p_id).status = "liberada"; return "r1"; },
    combinado_corrigir: (a, b) => { b.tabelas.loja_combinados.find((x) => x.id === a.p_id).status = "excluido"; return {}; },
    plano_mensal_frente: (a) => (/pe[cç]as|estoque/i.test(a.t) ? "estoque" : null),
    plano_mensal_checklist: () => [{ chave: "donos", ok: false }],
  } });
  await page.goto(`${BASE}/equipe/aprovar/`);
  await page.getByText("Festa de Janeiro").waitFor({ timeout: 20000 });
  return { page, banco };
}
const item = (page, texto) => page.locator(".revisar-item", { hasText: texto }).first();
{
  const { page, banco } = await abrir(camilla);
  await page.screenshot({ path: `${SHOTS}/revisar-computador.png`, fullPage: true });
  const t = await page.locator("main").innerText();
  ok(/loja alfa/i.test(t) && /loja beta/i.test(t) && !/loja gama/i.test(t), "agrupa por loja; plano já aplicado não volta");
  ok(!/Guia da reunião/.test(await page.locator(`[data-loja="${A}"]`).innerText()), "guia que já está no ar não aparece");
  for (const l of await page.locator("[data-loja] .revisar-item").all()) for (const b of ["Editar", "Aprovar", "Excluir"]) if (!(await l.getByText(b, { exact: true }).count())) throw new Error(`FALHOU: item sem ${b}: ${await l.innerText()}`);
  ok(true, "todo item tem Editar, Aprovar e Excluir");
  ok(await item(page, "Volta às aulas").getByRole("button", { name: "Aprovar" }).isDisabled() && /Falta: Datas/.test(await item(page, "Volta às aulas").innerText()), "o que está incompleto diz o que falta e não aprova");
  ok(/decidir 2 pontos/.test(await item(page, "Guia da reunião").innerText()), "guia segurado diz quantos pontos faltam");

  // Aprovar pede confirmação: cancelar não muda nada.
  await item(page, "Festa de Janeiro").getByRole("button", { name: "Aprovar" }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  ok(banco.tabelas.loja_campanhas[0].status === "rascunho", "cancelar a confirmação não libera");
  await page.evaluate(() => { setInterval(() => document.querySelector(".confirmar-caixa .btn.p")?.click(), 50); });
  await item(page, "Festa de Janeiro").getByRole("button", { name: "Aprovar" }).click();
  await page.getByText("Aprovado ✓ Festa de Janeiro").waitFor({ timeout: 8000 });
  ok(banco.tabelas.loja_campanhas[0].status === "liberada" && !(await page.locator(".revisar-item", { hasText: "Festa de Janeiro" }).count()), "campanha aprovada sai da lista");

  // Combinado: editar na linha, depois aprovar.
  await item(page, "Mandar o caixa").getByRole("button", { name: "Editar" }).click();
  await page.locator("[data-editar-combinado] select").nth(1).selectOption("sim");
  await page.locator("[data-editar-combinado]").getByRole("button", { name: "Salvar" }).click();
  await page.getByText("Combinado salvo ✓").waitFor({ timeout: 8000 });
  await page.waitForTimeout(400);
  await item(page, "Mandar o caixa").getByRole("button", { name: "Aprovar" }).click();
  await page.getByText("Aprovado ✓ Mandar o caixa").waitFor({ timeout: 8000 });
  ok(banco.tabelas.loja_combinados[0].status === "aberto" && banco.tabelas.loja_combinados[0].impacta === true, "combinado editado na linha e aprovado");

  // Excluir e desfazer: combinado (status próprio) e campanha (só sai da lista, nada apagado).
  await item(page, "Gravar o provador").getByRole("button", { name: "Excluir" }).click();
  await page.getByText("Excluído: Gravar o provador").waitFor({ timeout: 8000 });
  ok(banco.tabelas.loja_combinados[1].status === "excluido", "combinado excluído");
  await page.getByRole("button", { name: "Desfazer" }).click();
  await page.getByText("Voltou para a lista").waitFor({ timeout: 8000 });
  ok(banco.tabelas.loja_combinados[1].status === "rascunho", "desfazer devolve o combinado para rascunho");
  await item(page, "Volta às aulas").getByRole("button", { name: "Excluir" }).click();
  await page.getByText("Excluído: Volta às aulas").waitFor({ timeout: 8000 });
  await page.waitForTimeout(500);
  ok(banco.tabelas.loja_campanhas[1].status === "rascunho" && !(await page.locator("[data-loja] .revisar-item", { hasText: "Volta às aulas" }).count()), "campanha excluída sai da lista e o texto fica guardado");
  await page.locator("[data-excluidos] summary").click();
  await page.locator("[data-excluidos]").getByRole("button", { name: "Trazer de volta" }).click();
  await page.locator("[data-loja] .revisar-item", { hasText: "Volta às aulas" }).waitFor({ timeout: 8000 });
  ok(true, "Trazer de volta devolve a campanha à lista");

  // Plano de Ação: lê, edita, escolhe o mês e aprova; chega ao Plano Mensal.
  await item(page, "Plano de Ação").getByRole("button", { name: "Aprovar" }).click();
  await page.locator("[data-plano-aprovar] textarea").first().waitFor({ timeout: 8000 });
  await page.screenshot({ path: `${SHOTS}/revisar-plano.png`, fullPage: true });
  await page.locator("[data-plano-aprovar] textarea").first().fill("Separar as peças paradas em 3 grupos\nMontar a arara de giro na vitrine");
  await page.getByRole("button", { name: "Aprovar plano" }).click();
  await page.getByText(/3 tarefas entraram no Plano Mensal/).waitFor({ timeout: 8000 });
  const pm = banco.tabelas.plano_mensal_itens;
  ok(pm.filter((i) => i.mes === "2027-01" && i.tipo === "tarefa").length === 2 && pm.filter((i) => i.mes === "2027-02" && i.tipo === "tarefa").length === 1 && pm.filter((i) => i.tipo === "marco").length === 2, "plano: mês 1 em janeiro, mês 2 em fevereiro, tema vira marco");
  ok(pm.some((i) => i.texto.includes("na vitrine")) && pm[1].ref_plano_item === "pi1" && pm[1].frente === "estoque" && pm.every((i) => i.origem === "diagnostico"), "plano: leva a edição, liga à tarefa antiga e classifica a frente");
  await page.waitForTimeout(500);
  ok(!(await page.locator("[data-loja] .revisar-item", { hasText: "Plano de Ação" }).count()), "plano aprovado sai da lista");
  await page.close();
}
{
  // A Claudia vê a lista, sem aprovar nem excluir.
  const { page } = await abrir(claudia);
  ok(!(await page.getByRole("button", { name: "Aprovar", exact: true }).count()) && !(await page.getByRole("button", { name: "Excluir", exact: true }).count()) && (await page.getByText("Abrir", { exact: true }).count()) > 0, "Claudia vê e abre, sem Aprovar nem Excluir");
  await page.close();
}
{
  const { page } = await abrir(camilla, { width: 390, height: 844 });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "no celular nada passa da largura da tela");
  await page.screenshot({ path: `${SHOTS}/revisar-celular.png`, fullPage: true });
  await page.close();
}
{
  // A preparação abre direto no Plano (#plano) e mostra o mesmo Aprovar.
  const { page } = await abrir(camilla);
  await page.route("**/storage/v1/object/list/**", (r) => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, contentType: "application/json", body: "[]" }));
  await page.route("**/functions/v1/diagnostico-base", (r) => r.abort());
  await page.goto(`${BASE}/empresa/minha-central/diagnostico/?p=${A}#plano`);
  await page.getByRole("button", { name: "Aprovar plano" }).waitFor({ timeout: 12000 }).catch(async (e) => { await page.screenshot({ path: `${SHOTS}/preparo.png` }); throw e; });
  ok(await page.getByRole("button", { name: "Ir para Plano de Ação" }).count() === 1, "a preparação leva direto à parada pronta");
  const y = await page.locator("#plano").evaluate((e) => e.getBoundingClientRect().top);
  ok(y > -5 && y < 1200, "abre já rolada no Plano de Ação");
  await page.close();
}
await browser.close();
