// Teste de tela: área interna da Formação Gerencial Presencial. Rode com o `next dev` ligado: node testes/formacao-presencial.mjs [porta]
import { createRequire } from "node:module";
import { simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, m) => { if (!c) throw new Error("FALHOU: " + m); console.log("✓", m); };
const EV = "Formação Gerencial Presencial · Recife";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const banco = await simular(page, { usuario: { id: "u-cl", email: "cl@t.com" }, tabelas: {
  perfis: [{ id: "u-cl", nome: "Claudia", email: "cl@t.com", papel: "equipe", aprova: false, portal_id: null }],
  formacao_eventos: [{ evento: EV, data: "2027-01-26", cidade: "Recife, PE", local: "a definir", vagas: 20, lote1_nome: "Lote de lançamento", lote1_preco: null, lote2_nome: "Segundo lote", lote2_preco: null, estado: "Planejamento", prova_feedbacks: null, prova_videos: null, prova_obs: null }],
  formacao_tarefas: [
    { id: "t1", evento: EV, frente: "Produção", texto: "Fechar o local", dono: "Claudia", prazo: "2026-12-30", feito: false, ordem: 1 },
    { id: "t2", evento: EV, frente: "Programa do dia", texto: "Fechar o programa", dono: "Camilla", prazo: "2027-01-05", feito: false, ordem: 1 },
  ],
  formacao_inscritos: [
    { id: "i1", evento: EV, lead_id: null, nome: "Ana Teste", whatsapp: "81999990000", loja: "Loja Teste", cidade: "Recife", pessoas: 2, status: "Aguardando contato", obs: null, created_at: "2026-12-18T12:00:00Z" },
  ],
  respondi_funis: [{ funil: "presencial", rotulo: "Formação Gerencial Presencial (Recife)", dono: "Claudia", revisa: null, ativo: false, form_nome: null, ultima_em: null, recebidas: 0 }],
  respondi_chave: [{ id: 1, chave: "x" }],
} });
await page.goto(`${BASE}/empresa/formacao/`);
await page.getByText("1 · Visão geral do evento").waitFor();
ok(await page.getByText("26/01/2027").first().isVisible(), "mostra a data 26/01/2027");
ok(await page.getByText("0/20", { exact: true }).isVisible(), "vagas 0/20");
ok(await page.getByText("está desligado").isVisible() || await page.getByText("desligado").first().isVisible(), "avisa que o recebimento está desligado");
// Visão geral: editar local e preço
await page.getByRole("button", { name: "Editar" }).first().click();
await page.getByLabel("Local", { exact: true }).fill("Hotel Teste");
await page.getByLabel("Preço do 1º lote (R$)").fill("1497");
await page.getByLabel("Estado do evento").selectOption("Inscrições abertas");
await page.getByRole("button", { name: "Salvar" }).first().click();
await page.getByText("Evento salvo ✓").waitFor();
const ev = banco.tabelas.formacao_eventos[0];
ok(ev.local === "Hotel Teste" && Number(ev.lote1_preco) === 1497 && ev.estado === "Inscrições abertas", "edita local, preço e estado");
// Planejamento: marcar, criar, excluir
await page.getByLabel("Marcar Fechar o local").click();
await page.waitForTimeout(400);
ok(banco.tabelas.formacao_tarefas.find((t) => t.id === "t1").feito === true, "marca item como feito");
await page.getByRole("button", { name: "+ Novo item" }).nth(3).click();
await page.getByLabel("O que precisa ser feito").fill("Abrir as inscrições no WhatsApp");
await page.getByLabel("Prazo", { exact: true }).fill("2027-01-10");
await page.getByRole("button", { name: "Salvar" }).first().click();
await page.waitForTimeout(500);
const nova = banco.tabelas.formacao_tarefas.find((t) => t.texto === "Abrir as inscrições no WhatsApp");
ok(nova && nova.frente === "Comercial" && nova.dono === "Claudia" && nova.prazo === "2027-01-10", "cria item com dona e prazo");
// Inscritas: mudar situação
await page.getByLabel("Pagamento de Ana Teste").selectOption("Pago");
await page.waitForTimeout(500);
ok(banco.tabelas.formacao_inscritos[0].status === "Pago", "muda a situação para Pago");
ok(await page.getByText("2/20", { exact: true }).isVisible(), "vagas contam as 2 pessoas pagas");
ok(await page.locator('a[href*="wa.me/5581999990000"]').count() === 1, "botão WhatsApp com a mensagem pronta");
// Prova
await page.getByRole("button", { name: "Editar" }).last().click();
await page.getByLabel("Link da pasta de vídeos (Drive)").fill("https://drive.google.com/teste");
await page.getByRole("button", { name: "Salvar" }).last().click();
await page.getByText("Links salvos ✓").waitFor();
ok(banco.tabelas.formacao_eventos[0].prova_videos === "https://drive.google.com/teste", "salva o link da pasta de vídeos");
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/formacao.png", fullPage: true });
// Excluir item
await page.getByRole("button", { name: "Excluir" }).first().click();
await page.waitForTimeout(600);
ok(banco.tabelas.formacao_tarefas.length === 2, "exclui item com confirmação");
await browser.close();
console.log("formacao-presencial: tudo certo");
