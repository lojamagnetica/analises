// Teste de tela: termômetro que não mente e contador único de atenção (lojas_situacao, migração 0347).
// Termômetro das telas = o da regra; o ajuste à mão só vale com motivo e 7 dias, marcado como ajuste.
// Precisa de atenção = a mesma conta em Lojas (com a Gestão de Clientes dentro, fusão de 23/12/2026) e Meu dia.
// Rode com o site servido: node testes/situacao-lojas.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const dias = (n) => new Date(Date.now() - n * 86400000).toISOString();
const hojeMais = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

// Duas lojas fictícias. Alfa: marcada Verde à mão há 2 meses, regra Vermelho. Beta: ajuste Amarelo com motivo, regra Vermelho.
// Gama: tudo em dia (Verde, conversa ontem, entrou hoje).
const situacao = [
  { portal_id: "A", loja: "Loja Alfa", cs_acompanha: true, termometro: "Vermelho", termometro_origem: "regra", termometro_desde: dias(30),
    ajuste_motivo: null, ajuste_ate: null, regra_cor: "Vermelho", regra_desde: dias(30), regra_motivos: [{ tipo: "combinado", texto: "Lançar o caixa todos os dias", desde: hojeMais(-30) }],
    manual: "Verde", ultima_conversa: dias(20), dias_sem_conversa: 20, ultimo_acesso: dias(1), dias_sem_acesso: 1, precisa_atencao: true, motivos_atencao: ["Termômetro Vermelho", "20 dias sem conversa"] },
  { portal_id: "B", loja: "Loja Beta", cs_acompanha: true, termometro: "Amarelo", termometro_origem: "ajuste", termometro_desde: dias(2),
    ajuste_motivo: "Combinou de lançar tudo até sexta", ajuste_ate: hojeMais(5), regra_cor: "Vermelho", regra_desde: dias(10), regra_motivos: [],
    manual: "Amarelo", ultima_conversa: dias(2), dias_sem_conversa: 2, ultimo_acesso: dias(0), dias_sem_acesso: 0, precisa_atencao: true, motivos_atencao: ["Termômetro Amarelo"] },
  { portal_id: "C", loja: "Loja Gama", cs_acompanha: false, termometro: "Verde", termometro_origem: "regra", termometro_desde: null,
    ajuste_motivo: null, ajuste_ate: null, regra_cor: "Verde", regra_desde: null, regra_motivos: [],
    manual: null, ultima_conversa: dias(1), dias_sem_conversa: 1, ultimo_acesso: dias(0), dias_sem_acesso: 0, precisa_atencao: false, motivos_atencao: [] },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 1100 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await simular(page, {
  usuario: { id: "u-eq", email: "eq@teste.com" },
  rpc: { lojas_situacao: () => situacao, termometro_regra: () => { throw new Error("a ficha não pode recalcular o termômetro"); } },
  tabelas: {
    perfis: [{ id: "u-eq", nome: "Camilla", email: "eq@teste.com", papel: "equipe", aprova: true, monta: true, foto: null, ultimo_acesso: dias(0) }],
    portais: situacao.map((s) => ({ id: s.portal_id, loja: s.loja, tipo: "Mentoria", ativo: true, menu_oculto: [], cs_acompanha: s.cs_acompanha, inicio: "2026-09-01",
      contratos: s.portal_id === "A" ? [{ id: "k1", portal_id: "A", plano_id: null, inicio: "2026-03-01", fim: hojeMais(30), status: "Ativo", valor: 1000 }] : [],
      fichas: { termometro: s.manual, situacao: "Em andamento", etapa: 4, fundamentos: s.portal_id === "A" ? ["a", "b", "c"] : [], fundamentos_trabalhando: [] } })),
    loja_ciclo: [{ portal_id: "A", marcos: [{ id: "m1", feito_em: "2026-12-01" }, { id: "m2", feito_em: null }, { id: "m3", feito_em: null }] }],
    // O manual antigo (Verde) continua guardado, mas não aparece como cor da loja.
    fichas: [{ portal_id: "A", termometro: "Verde", termometro_em: "2026-10-26", situacao: "Em andamento", etapa: 4 },
      { portal_id: "B", termometro: "Amarelo", termometro_em: hojeMais(-2), termometro_motivo: "Combinou de lançar tudo até sexta", situacao: "Em andamento", etapa: 4 },
      { portal_id: "C", termometro: null, situacao: "Em andamento", etapa: 4 }],
    contratos: [], planos: [], passagens: [], jornada_checks: [], cs_contatos: [], loja_caixa: [], reunioes: [], portal_entrada: [],
  },
});

// Minhas lojas
await page.goto(`${BASE}/equipe/lojas/`);
await page.locator("[data-termometro-loja]").first().waitFor({ timeout: 15000 });
let t = await page.locator("main").innerText();
ok(/Precisam de atenção · 2/.test(t), "Minhas lojas: 2 precisam de atenção (a conta única)");
ok(/Acompanhadas pela CS · 2/.test(t), "Minhas lojas: filtro das acompanhadas pela CS");
const linhaAlfa = await page.locator("tr", { hasText: "Loja Alfa" }).innerText();
ok(/Vermelho/.test(linhaAlfa) && /pela regra/.test(linhaAlfa) && !/Verde/.test(linhaAlfa), "Alfa aparece Vermelho pela regra, nunca o Verde marcado à mão");
ok(/20 dias sem conversa/.test(linhaAlfa), "o motivo da atenção aparece na linha");
const linhaBeta = await page.locator("tr", { hasText: "Loja Beta" }).innerText();
ok(/Amarelo/.test(linhaBeta) && /ajuste à mão até/.test(linhaBeta) && /Combinou de lançar/.test(linhaBeta), "Beta aparece como ajuste à mão, com o prazo e o motivo");
ok(await page.locator("[data-regra-atencao]").count() === 1, "a regra da atenção está escrita na tela");

// Fusão de 23/12/2026: a Gestão de Clientes entrou em Lojas (CS, plano, Placar, fundamentos, contrato e renovações).
await page.waitForTimeout(1500);
const cAlfa = await page.locator("tr", { hasText: "Loja Alfa" }).innerText();
ok(/1 de 3/.test(cAlfa), "Lojas: Placar (marcos) da Alfa = 1 de 3");
ok(/3 de 16/.test(cAlfa), "Lojas: fundamentos da Alfa = 3 de 16");
ok(/em 30 dias/.test(cAlfa), "Lojas: fim do contrato com o aviso de renovação");
ok(await page.getByRole("link", { name: "+ Nova cliente" }).count() === 1, "Lojas: botão + Nova cliente");
ok(await page.locator("[data-registrar-contato]").count() === 3, "Lojas: Registrar contato em cada loja");
await page.locator("[data-filtro-renovar]").click();
ok(await page.locator("tbody tr", { hasText: "Loja Alfa" }).count() === 1 && await page.locator("tbody tr", { hasText: "Loja Beta" }).count() === 0, "Lojas: filtro Contrato acaba em 60 dias");
await page.goto(`${BASE}/empresa/carteira/`);
await page.waitForURL(/\/equipe\/lojas\/?$/, { timeout: 15000 });
ok(true, "o endereço antigo da Gestão de Clientes abre Lojas");

// Ficha da loja: só lê a situação (sem recalcular) e sem o selo do manual vencido.
await page.goto(`${BASE}/equipe/loja/?id=A`);
await page.locator("[data-termometro-ficha]").waitFor({ timeout: 15000 });
t = await page.locator("[data-termometro-ficha]").innerText();
ok(/Termômetro: Vermelho/.test(t) && /pela regra/.test(t) && /Lançar o caixa todos os dias/.test(t), "ficha: Vermelho pela regra com o motivo");
ok(!/marcado à mão/.test(await page.locator("main").innerText()), "ficha: o selo do termômetro marcado à mão saiu");

await browser.close();
