// Teste de tela: a ficha da loja e o bloco Pendências não dizem "tudo em dia" quando há plano, combinados ou reuniões vencidos,
// e o termômetro pela regra (rpc termometro_regra, o mesmo do alerta da loja vermelha) mostra cor, motivos e a divergência
// com o Verde marcado à mão; o link do alerta (#termometro-motivos) abre a ficha já nos motivos.
// Rode com o site servido: node testes/ficha-vencidos.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const dias = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const browser = await chromium.launch();

const tabelas = (comVencidos) => ({
  perfis: [{ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }],
  // Plano começou há 45 dias: o mês 1 (30 dias) já terminou.
  portais: [{ id: "A", loja: "Loja Exemplo", tipo: "Mentoria", whatsapp: null, responsavel: "Ana", ativo: true, menu_oculto: [], cs_acompanha: false, inicio: dias(-45), plano_inicio: null, lojas: null, entrega: null }],
  fichas: [{ portal_id: "A", termometro: "Verde", termometro_em: dias(-40), foco_curto: null, resultado_n1: null, indicador: null, etapa: 3, situacao: "Em andamento", data_diagnostico: null, fundamentos: [], fundamentos_trabalhando: [] }],
  plano_itens: comVencidos ? [
    { id: "p1", portal_id: "A", mes: 1, ordem: 1, texto: "Escrever a regra do crediário", feito: false },
    { id: "p2", portal_id: "A", mes: 1, ordem: 2, texto: "Diagnóstico", feito: true },
    { id: "p3", portal_id: "A", mes: 2, ordem: 1, texto: "Campanha de Natal", feito: false },
  ] : [],
  loja_combinados: comVencidos ? [
    { id: "c1", portal_id: "A", texto: "Lançar o caixa todos os dias", quem: "loja", prazo: dias(-10), status: "aberto", impacta: null },
    { id: "c2", portal_id: "A", texto: "Marcar as reuniões quinzenais", quem: "camilla", prazo: dias(-20), status: "aberto", impacta: null },
    { id: "c3", portal_id: "A", texto: "Sem prazo", quem: "loja", prazo: null, status: "aberto", impacta: null },
  ] : [],
  reunioes: [
    { id: "r1", portal_id: "A", titulo: "Reunião individual", data: `${dias(-5)}T17:00:00Z`, selecionar: comVencidos ? "Pendente" : "Realizado", status: "Não iniciada", ata: comVencidos ? null : "Resumo liberado" },
  ],
  reunioes_rascunho: [], equipe_lembretes: [], loja_leituras: [], loja_caixa: [], loja_plano_mes: [], portal_pendencias: [],
  personalizacao: [], loja_equipe: [], loja_clientes: [], loja_analise_perfil: [], loja_diagnostico: [], loja_relatorios_drive: [], cs_contatos: [], contratos: [],
});

// 1) Ficha da loja com itens vencidos.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message, (e.stack ?? "").split("\n").slice(1, 3).join(" | ")));
  const regra = { cor: "Vermelho", desde: dias(-3), manual: "Verde", divergente: true, motivos: [
    { tipo: "combinado", texto: "Lançar o caixa todos os dias", desde: dias(-10) },
    { tipo: "combinado", texto: "Mandar o estoque", desde: dias(-4) },
    { tipo: "caixa", texto: "Caixa sem lançar em 3 dias de loja da última semana" },
  ] };
  await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: tabelas(true), rpc: { termometro_regra: () => regra } });
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto(`${BASE}/equipe/loja/?id=A&aba=resumo#termometro-motivos`);
  await page.getByText("itens vencidos").first().waitFor({ timeout: 15000 });
  const bloco = page.locator("#termometro-motivos");
  await bloco.waitFor({ timeout: 10000 });
  await page.waitForTimeout(1200);
  const caixa = await bloco.boundingBox();
  ok(caixa && caixa.y < 700 && caixa.y + 40 > 0, "o link do alerta abre a ficha já nos motivos");
  const tb = await bloco.innerText();
  ok(/Pela regra, a loja está Vermelho desde/.test(tb), "mostra a cor pela regra e desde quando");
  ok(/Mandar o estoque/.test(tb) && /Caixa sem lançar em 3 dias/.test(tb), "lista os motivos");
  ok(/Divergência/.test(tb) && /marcado à mão como Verde/.test(tb), "avisa a divergência com o Verde manual");
  const t = await page.locator("main").innerText();
  ok(!/Nada pendente com esta loja/.test(t), "a ficha não diz mais 'nada pendente'");
  ok(/4 itens vencidos/.test(t) && /1 tarefa do plano, 2 combinados e 1 reunião sem resumo/.test(t), "mostra o total e o resumo dos vencidos");
  ok(/Lançar o caixa todos os dias/.test(t) && /Marcar as reuniões quinzenais/.test(t) && /Reunião individual/.test(t), "lista os combinados e a reunião vencidos");
  ok(!/Campanha de Natal/.test(t.split("itens vencidos")[1].split("Combinados abertos")[0]), "tarefa do mês que ainda não acabou não entra");
  ok(/termômetro marcado à mão/.test(t), "deixa claro que o termômetro é manual");
  await page.screenshot({ path: "/tmp/ficha-vencidos.png", fullPage: true });
  await page.close();
}

// 2) Bloco Pendências do portal (Editar o portal).
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message, (e.stack ?? "").split("\n").slice(1, 3).join(" | ")));
  await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: tabelas(true) });
  await page.goto(`${BASE}/equipe/portal/?id=A`);
  const bloco = page.locator("#pendencias");
  await bloco.getByText("itens vencidos").first().waitFor({ timeout: 20000 });
  const t = await bloco.innerText();
  ok(!/tudo em dia/.test(t), "o bloco Pendências não diz 'tudo em dia'");
  ok(/4 itens vencidos/.test(t), "o bloco conta os vencidos");
  await bloco.screenshot({ path: "/tmp/pendencias-vencidos.png" });
  await page.close();
}

// 3) Sem nada vencido, a ficha continua dizendo que está tudo certo e sem aviso do termômetro.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message, (e.stack ?? "").split("\n").slice(1, 3).join(" | ")));
  await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: tabelas(false), rpc: { termometro_regra: () => ({ cor: null, desde: null, motivos: [], manual: "Verde", divergente: false }) } });
  await page.goto(`${BASE}/equipe/loja/?id=A`);
  await page.getByText("Nada pendente com esta loja").first().waitFor({ timeout: 15000 });
  const t = await page.locator("main").innerText();
  ok(!/itens vencidos/.test(t) && !/pela regra/i.test(t), "sem vencidos, sem lista e sem aviso");
  ok(await page.locator("#termometro-motivos").count() === 0, "sem cor pela regra, sem bloco de motivos");
  await page.close();
}

await browser.close();
