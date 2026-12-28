// Teste de tela: Diagnóstico de estoque › Marcas e categorias (dados fictícios). O rascunho só aparece para a equipe;
// sem análise liberada, a loja nem vê a aba; liberada, a loja lê a tabela da loja marcada.
// Rode com o site servido: node testes/estoque-marcas.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const linha = (o = {}) => ({ portal_id: "p-teste", area: "marcas", loja: "", ordem: 1, status: "rascunho", liberada_em: null, updated_at: "2026-12-27T12:00:00Z",
  dados: { resumo: "Resumo de teste.", blocos: [{ titulo: "Marcas", texto: "", tabela: { colunas: ["Marca", "Peças"], linhas: [["MARCA TESTE", "10"], ["Total", "10"]] } }] }, ...o });

async function abrir({ gestao, equipe = false, comoLoja = false, caminho = "/estoque/?parte=marcas" }) {
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 1400 } })).newPage();
  const l = lojaBase({ tipo: "Consultoria" });
  if (equipe) l.tabelas.perfis = [{ id: "u-loja", nome: "Equipe Teste", email: "loja@teste.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }];
  // O banco de verdade só entrega à loja o que está liberado (política gestao_ler): o simulado faz igual.
  await simular(page, { tabelas: { ...l.tabelas, loja_gestao: gestao.filter((g) => equipe || g.status === "liberada"), loja_estoque_foto: [], loja_fontes: [] }, rpc: { estoque_unico: () => null },
    local: equipe ? { "lm_portal": "p-teste", ...(comoLoja ? { "lm_como_loja": "1" } : {}) } : {} });
  await page.goto(`${BASE}${caminho}`);
  await page.locator("[role=tablist]").waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
  return page;
}
const abas = (p) => p.locator("[role=tablist]").innerText();
const loja = await abrir({ gestao: [linha()] });
ok(!/Marcas e categorias/.test(await abas(loja)) && !/MARCA TESTE/.test(await loja.locator("main").innerText()), "rascunho: a loja não vê a aba nem o conteúdo, mesmo pelo link direto");
const liberada = await abrir({ gestao: [linha({ status: "liberada", liberada_em: "2026-12-27T12:00:00Z" })] });
ok(/Marcas e categorias/.test(await abas(liberada)) && /MARCA TESTE/.test(await liberada.locator("main").innerText()), "liberada: a loja vê a aba e a tabela");
const equipe = await abrir({ gestao: [linha()], equipe: true });
const tx = await equipe.locator("main").innerText();
ok(/Marcas e categorias/.test(await abas(equipe)) && /Rascunho: só a equipe vê/.test(tx) && /MARCA TESTE/.test(tx), "a equipe vê o rascunho, com o aviso");
const como = await abrir({ gestao: [linha()], equipe: true, comoLoja: true });
ok(!/Marcas e categorias/.test(await abas(como)) && !/MARCA TESTE/.test(await como.locator("main").innerText()), "em 'ver como a loja' o rascunho não aparece");
await browser.close();
console.log("estoque-marcas: tudo certo");
