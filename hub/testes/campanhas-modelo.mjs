// Teste de tela: campanhas-modelo do varejo no calendário anual e no Planejador (ciclo de 15 dias).
// Rode com o site servido: node testes/campanhas-modelo.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const browser = await chromium.launch();
const l = lojaBase({ tipo: "Consultoria" });
const page = await browser.newPage({ viewport: { width: 1400, height: 3000 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await simular(page, { tabelas: { ...l.tabelas, loja_calendario: [] }, rpc: { meu_contrato: () => [], campanhas_planejadas: () => [] } });
await page.goto(`${BASE}/campanha/calendario/`);
await page.getByText("Resumo do ano").waitFor({ timeout: 20000 });
await page.waitForTimeout(1000);
const t = await page.locator("main").innerText();
for (const n of ["Verão", "Inverno", "Dia das Mães", "Dia dos Namorados", "Dia dos Pais", "Black Friday", "Natal e fim de ano"])
  ok(new RegExp(`${n} · Despertar \\d{2}/\\d{2} → Aquecer \\d{2}/\\d{2} → Contagem \\d{2}/\\d{2} → Dia D \\d{2}/\\d{2} → Pós-venda \\d{2}/\\d{2}`).test(t), `calendário nasce com ${n} e o ciclo de 15 dias`);
ok((t.match(/Sem data forte:/g) ?? []).length === 6, "meses sem data forte mostram o foco de coleção/giro (sem forçar campanha)");
ok(/\d+ de 12 meses/.test(t) && !/0 de 12 meses/.test(t), "os meses das campanhas-modelo já nascem com o tipo escolhido");
await page.goto(`${BASE}/campanha/planejar/?modelo=maes&ano=2027`);
await page.waitForTimeout(2500);
const p = await page.locator("main").innerText();
const nome = await page.locator("input").evaluateAll((xs) => xs.map((x) => x.value));
ok(nome.includes("Dia das Mães"), "o Planejador abre o modelo já com o nome");
ok(/Despertar 5 → Aquecer 5 → Contagem 4 → Dia D → Pós-venda/.test(p), "o Planejador mostra o ciclo de 15 dias pré-montado");
ok(/03\/05/.test(p) && !/cai num domingo/.test(p), "Dia D das Mães na segunda 03/05/2027, com a oferta até o sábado antes da data");
await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("campanhas-modelo: tudo certo");
