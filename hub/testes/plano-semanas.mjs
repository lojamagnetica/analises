// Teste de tela: as semanas do mês (método da Camilla). O sistema prepara o rascunho a partir dos 3 blocos, a equipe
// edita e libera; só liberado a loja vê e cada semana vira item do Plano Mensal (que alimenta a Sua semana).
// Rode com o site servido: node testes/plano-semanas.mjs [porta]
import { createRequire } from "node:module";
import { aceitarNaTela, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const d = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(Date.now() + n * 86400000));
const mes = d(0).slice(0, 7);
const browser = await chromium.launch();

function tabelas(semanas) {
  const l = lojaBase({ tipo: "Consultoria" });
  const P = l.portal;
  return { P, t: { ...l.tabelas,
    perfis: [...l.tabelas.perfis, { id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }],
    loja_plano_mes: [{ id: "pl", portal_id: P, mes, status: "enviado", plano_liberado_em: new Date().toISOString(),
      dados: { base: null, crescimento: 20, canais: [{ canal: "Loja", faixas: [{ valor: 100000 }] }], metas: {}, acoes: [], datas: [], semanas: [], acoes_passadas: [], ...(semanas ? { semanas_metodo: { "": semanas } } : {}) } }],
    loja_campanhas: [{ id: "c1", portal_id: P, nome: "Verão", inicio: `${mes}-16`, fim: `${mes}-20`, loja: null, status: "liberada" }],
    plano_mensal_itens: [],
  } };
}
const rpc = { meu_contrato: () => [], contrato_foco: () => [], venda_do_mes: () => null, campeoes_por_categoria: () => ({ categorias: [{ categoria: "Vestidos", pecas: 9, valor: 900 }], sem_categoria: { pecas: 0, valor: 0 }, pecas_total: 9 }), checklist_plano_mes: () => [] };

// 1) Equipe: prepara, edita e libera.
{
  const { P, t } = tabelas(null);
  const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas: t, rpc, local: { lm_portal: P } });
  await aceitarNaTela(page);
  await page.goto(`${BASE}/plano-mensal/`);
  await page.getByRole("button", { name: "Preparar as semanas" }).click();
  await page.getByText("rascunho · a loja ainda não vê").waitFor({ timeout: 15000 });
  const rasc = banco.tabelas.loja_plano_mes[0].dados.semanas_metodo[""].semanas;
  ok(rasc.length === 4, "o sistema prepara as 4 semanas do mês (rascunho)");
  ok(rasc[2].acao === "CAMPANHA" && rasc[2].foco === "Campanha Verão", "a semana da campanha vira CAMPANHA");
  ok(rasc.every((s) => ["CAMPANHA", "PARADO", "NOVIDADE", "VENDA/CARTEIRA"].includes(s.acao) && s.foco), "toda semana tem ação nomeada e foco");
  ok(banco.tabelas.plano_mensal_itens.length === 0, "rascunho não chega à loja: nenhum item no plano antes de liberar");
  await page.getByLabel("Foco da semana 1").fill("Carteira: chamar as clientes de vestido");
  await page.getByRole("button", { name: "Liberar para a loja" }).click();
  await page.getByText(/liberado em/).waitFor({ timeout: 15000 });
  const itens = banco.tabelas.plano_mensal_itens;
  ok(itens.length === 4 && itens.every((i) => i.origem === "semana" && i.tipo === "marco"), "liberado: cada semana vira item do Plano Mensal (origem semana)");
  ok(itens.find((i) => i.ordem === 1)?.texto.includes("Carteira: chamar as clientes de vestido"), "a edição da Camilla é o que vale no item");
  ok(itens.find((i) => i.ordem === 3)?.frente === "conteudo" && itens.find((i) => i.ordem === 4)?.prazo?.endsWith(String(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0).getDate())), "frente pela ação e prazo no fim da semana");
  await page.close();
}
// 2) Loja: rascunho não aparece; liberado aparece.
for (const liberado of [false, true]) {
  const sem = { semanas: [{ n: 1, de: `${mes}-01`, ate: `${mes}-07`, acao: "PARADO", foco: "Girar Saias: oferta", categorias: ["Saias"] }], editado_em: "2026-01-01T00:00:00Z", liberada_em: liberado ? "2026-01-02T00:00:00Z" : null };
  const { t } = tabelas(sem);
  const page = await browser.newPage({ viewport: { width: 1300, height: 2000 } });
  await simular(page, { tabelas: t, rpc });
  await page.goto(`${BASE}/plano-mensal/`);
  await page.getByText("ESSE MÊS NO ANO PASSADO").waitFor({ timeout: 20000 });
  await page.waitForTimeout(1000);
  const txt = await page.locator("main").innerText();
  ok(liberado ? /As semanas do mês/.test(txt) && /Girar Saias: oferta/.test(txt) : !/Girar Saias/.test(txt), liberado ? "liberado: a loja vê as semanas" : "rascunho: a loja não vê nada das semanas");
  await page.close();
}
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("plano-semanas: tudo certo");
