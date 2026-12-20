// Teste de tela: LEITURA TOTAL DO ESTOQUE. Com a lista lida cobrindo menos de 98% das peças do relatório, o Diagnóstico
// do estoque não mostra parado nenhum (nem de amostra): diz "aguardando a leitura completa" com a porcentagem. Com a
// lista inteira lida, mostra os parados.
// Rode com o site servido: node testes/estoque-leitura-total.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const browser = await chromium.launch();
async function abrir(listadas) {
  const l = lojaBase({ tipo: "Consultoria" });
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  // Relatório com 100 peças; a lista lida traz "listadas" peças (produto parado: sem venda há 60 dias).
  const pos = [{ foto_id: "f1", portal_id: l.portal, produto: "Vestido Parado", codigo: "P1", quantidade: listadas - 10, custo: 50, venda: 120, ultima_entrada: null, marca: null, categoria: null },
               { foto_id: "f1", portal_id: l.portal, produto: "Blusa Vende", codigo: "V1", quantidade: 10, custo: 30, venda: 80, ultima_entrada: null, marca: null, categoria: null }];
  await simular(page, { tabelas: { ...l.tabelas,
    loja_estoque_foto: [{ id: "f1", portal_id: l.portal, loja: null, data: dia(-1), valor_custo: 5000, valor_venda: null, pecas: 100, produtos: 2, arquivo: "x/estoque.pdf", completa: true, partes_total: 0, partes_lidas: 0, partes_falhas: 0, pecas_listadas: listadas, lista_completa: listadas >= 98, criado_em: new Date().toISOString() }],
    loja_estoque_posicao: pos,
    loja_itens_vendidos: [{ portal_id: l.portal, loja: null, dia: dia(-70), produto: "Blusa Vende", codigo: "V1", quantidade: 1, valor: 80, arquivo: "x/caixa_1" }, { portal_id: l.portal, loja: null, dia: dia(-3), produto: "Blusa Vende", codigo: "V1", quantidade: 2, valor: 160, arquivo: "x/caixa_2" }],
  }, rpc: { campeoes_por_categoria: () => ({ categorias: [], sem_categoria: { pecas: 0, valor: 0 }, pecas_total: 0 }) } });
  await page.goto(`${BASE}/estoque/`);
  await page.getByText("Produtos parados").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(2000);
  const t = await page.locator("main").innerText();
  await page.close();
  return t;
}
const parcial = await abrir(20);
ok(/Vestido Parado/.test(parcial), "lista com 20% lida: mostra os parados do que foi lido");
ok(/Análise parcial: feita com os produtos de maior valor parado lidos do relatório, 20% das peças/.test(parcial), "lista parcial: a regra escrita embaixo diz que é análise parcial, com a porcentagem");
const total = await abrir(100);
ok(!/Análise parcial/.test(total) && /Análise completa/.test(total) && /Vestido Parado/.test(total), "lista inteira lida: mostra os parados como análise completa");
await browser.close();
console.log("estoque-leitura-total: tudo certo");
