// Teste de tela: REGRA UNIVERSAL dos campeões. As listas de mais vendidos (Diagnóstico do estoque e Envios) mostram
// categoria, peças e R$, o critério no subtítulo e a linha em itálico com a base do número; a loja do seletor vai
// para a conta (as lojas juntas somam). Sem categoria no relatório, não aparece produto campeão.
// Rode com o site servido: node testes/campeoes-categoria.mjs [porta] [pasta-dos-prints]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINTS = process.argv[3] ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const l = lojaBase({ tipo: "Consultoria" });
l.tabelas.portais[0].lojas = ["Morena", "Men"];
const POR_LOJA = {
  Morena: { categorias: [{ categoria: "Biquínis", pecas: 48, valor: 9600 }, { categoria: "Saídas de praia", pecas: 20, valor: 5200 }], sem_categoria: { pecas: 3, valor: 400 }, pecas_total: 71 },
  Men: { categorias: [{ categoria: "Bermudas", pecas: 30, valor: 4500 }], sem_categoria: { pecas: 0, valor: 0 }, pecas_total: 30 },
  "": { categorias: [{ categoria: "Biquínis", pecas: 48, valor: 9600 }, { categoria: "Bermudas", pecas: 30, valor: 4500 }, { categoria: "Saídas de praia", pecas: 20, valor: 5200 }], sem_categoria: { pecas: 3, valor: 400 }, pecas_total: 101 },
};
const pedidas = [];
for (const [visao, sem] of [["Morena", false], ["Men", false], ["", false], ["Morena", true]]) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  await simular(page, { tabelas: structuredClone(l.tabelas), rpc: {
    campeoes_por_categoria: ({ p_loja }) => { pedidas.push(p_loja); return sem ? { categorias: [], sem_categoria: { pecas: 71, valor: 15000 }, pecas_total: 71 } : POR_LOJA[p_loja ?? ""]; },
  } });
  await page.addInitScript(([id, lj]) => { try { localStorage.setItem(`loja-foco:${id}`, lj); } catch {} }, [l.portal, visao]);
  const nome = visao || "juntas";
  for (const pg of ["/estoque/", "/envios/"]) {
    pedidas.length = 0;
    await page.goto(`${BASE}${pg}`);
    await page.waitForTimeout(3000);
    const blocos = page.locator(".campeoes");
    if (!(await blocos.count())) { console.log(`  (${pg} sem bloco de campeões no simulado)`); continue; }
    const t = await blocos.first().innerText();
    ok(pedidas.every((x) => x === visao), `${nome} · ${pg}: a conta leva a loja do seletor`);
    if (sem) {
      ok(/ainda não têm categoria/.test(t) && !/peças ·/.test(t), `${nome} · ${pg}: sem categoria, nenhum produto campeão`);
    } else {
      const esperado = POR_LOJA[visao].categorias[0];
      ok(t.includes(`${esperado.categoria} — ${esperado.pecas} peças · R$`), `${nome} · ${pg}: categoria — peças · R$`);
      ok(/por categoria, em peças/.test(t), `${nome} · ${pg}: o critério escrito no subtítulo`);
    }
    const linha = blocos.first().locator("small", { hasText: "Análise de números de peças por categoria" });
    ok(await linha.count() === 1 && (await linha.evaluate((e) => getComputedStyle(e).fontStyle)) === "italic", `${nome} · ${pg}: linha da fonte em itálico`);
    if (!sem) { await blocos.first().scrollIntoViewIfNeeded(); const b = await blocos.first().boundingBox(); await page.screenshot({ path: `${PRINTS}/campeoes-${nome}${pg.replace(/\//g, "-").replace(/-$/, "")}.png`, clip: { x: 0, y: Math.max(0, b.y - 60), width: 1200, height: Math.min(520, b.height + 120) } }); }
  }
  await page.close();
}
// Pouca cobertura (3% das peças com categoria): nada de ranking, aviso com a porcentagem.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  await simular(page, { tabelas: structuredClone(l.tabelas), rpc: { campeoes_por_categoria: () => ({ categorias: [{ categoria: "Feminino", pecas: 2, valor: 1929.8 }, { categoria: "Short Fem", pecas: 2, valor: 869 }], sem_categoria: { pecas: 129, valor: 50000 }, pecas_total: 133 }) } });
  await page.addInitScript((id) => { try { localStorage.setItem(`loja-foco:${id}`, ""); } catch {} }, l.portal);
  await page.goto(`${BASE}/estoque/`);
  await page.locator(".campeoes").first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const t = await page.locator(".campeoes").first().innerText();
  ok(/Categoria em leitura: só 3% das 133 peças/.test(t) && !/Feminino —/.test(t), "pouca cobertura: sem ranking, com a porcentagem");
  await page.close();
}
await browser.close();
console.log("campeoes-categoria: tudo certo");
