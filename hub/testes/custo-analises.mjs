// Teste de tela: Custo das análises (regra 5) — total do mês, por análise, por loja e aviso de modelo sem preço.
// Rode com o site servido: node testes/custo-analises.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const agora = new Date().toISOString();
const linha = (id, portal, analise, modelo, entrada, saida, custo, lote = false) => ({ id, criado_em: agora, portal_id: portal, analise, etapa: null, modelo, entrada, saida, cache_leitura: 0, cache_escrita: 0, lote, custo_usd: custo });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await simular(page, {
  usuario: { id: "u-eq", email: "eq@teste.com" },
  tabelas: {
    perfis: [{ id: "u-eq", nome: "Camilla", email: "eq@teste.com", papel: "equipe", aprova: true, monta: true, foto: null }],
    portais: [{ id: "A", loja: "Loja Alfa" }, { id: "B", loja: "Loja Beta" }],
    analise_custos: [
      linha("1", "A", "relatorio_ler", "claude-opus-5-5", 200000, 30000, 1.4),
      linha("2", "A", "relatorio_ler", "claude-opus-5-5", 100000, 10000, 0.6),
      linha("3", "B", "leitura_semana", "claude-opus-5-5", 50000, 5000, 0.3),
      linha("4", "B", "diagnostico", "claude-opus-5-5", 400000, 20000, 1.0, true),
      linha("5", null, "modelo_converter", "modelo-novo", 1000, 1000, null),
    ],
    analise_comparacoes_custo: [
      { id: "c1", criado_em: agora, portal_id: "A", analise: "caixa_do_dia", etapa: "2026-12-22", modelo_atual: "claude-opus-5-5", modelo_novo: "claude-haiku-5-5",
        saida_atual: JSON.stringify({ achou: true, faturamento: 1200, vendas: 4 }), saida_nova: JSON.stringify({ achou: true, faturamento: 1200, vendas: 4 }), erro_novo: null, custo_atual: 0.04, custo_novo: 0.001, avaliacao: null },
      { id: "c2", criado_em: agora, portal_id: "A", analise: "relatorio_ler", etapa: null, modelo_atual: "claude-opus-5-5", modelo_novo: "claude-sonnet-5-6",
        saida_atual: JSON.stringify({ total: 100, itens: [1, 2] }), saida_nova: JSON.stringify({ total: 90, itens: [1, 2] }), erro_novo: null, custo_atual: 1, custo_novo: 0.5, avaliacao: null },
    ],
  },
});
await page.goto(`${BASE}/empresa/custos/`);
await page.locator("[data-custo-total]").waitFor({ timeout: 15000 });
const total = await page.locator("[data-custo-total]").innerText();
ok(/US\$ 3,30/.test(total), "total do mês soma o custo das chamadas");
const porAnalise = await page.locator("[data-por-analise]").innerText();
ok(/Leitura de relatórios[^\n]*\n?[\s\S]*US\$ 2,00/.test(porAnalise), "por análise: a leitura de relatórios soma as duas chamadas");
ok(/1 sem preço cadastrado/.test(porAnalise), "a chamada de modelo sem preço é avisada");
const porLoja = await page.locator("[data-por-loja]").innerText();
ok(/Loja Alfa/.test(porLoja) && /Loja Beta/.test(porLoja) && /Sem loja/.test(porLoja), "por loja: cada loja e o que não é de loja");
ok(/sem preço na tabela/.test(await page.locator("main").innerText()), "aviso geral de modelo sem preço");
const comp = await page.locator("[data-comparacoes]").innerText();
ok(/mesmo resultado/.test(comp) && /98% mais barato/.test(comp), "piloto: a leitura do caixa deu o mesmo resultado e quanto ficou mais barata");
ok(/diferente em 1 ponto/.test(comp) && /total/.test(comp), "piloto: a diferença aparece com o campo que mudou");
await browser.close();
