// Teste de tela: a ficha da loja (equipe) troca de aba sem erro de tela, e "Ver os combinados na ficha"
// leva ao bloco Combinados abertos da aba Resumo (aberto e à vista).
// Rode com o site servido: node testes/ficha-abas.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const dias = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const browser = await chromium.launch();
const tabelas = {
  perfis: [{ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }],
  portais: [{ id: "A", loja: "Loja Exemplo", tipo: "Mentoria", whatsapp: null, responsavel: "Ana", ativo: true, menu_oculto: [], cs_acompanha: false, inicio: dias(-45), plano_inicio: null, lojas: ["Loja Um", "Loja Dois"], entrega: null }],
  fichas: [{ portal_id: "A", termometro: "Verde", termometro_em: dias(-40), foco_curto: null, resultado_n1: null, indicador: null, etapa: 3, situacao: "Em andamento", data_diagnostico: null, fundamentos: [], fundamentos_trabalhando: [] }],
  plano_itens: [],
  loja_combinados: [{ id: "c1", portal_id: "A", texto: "Lançar o caixa todos os dias", quem: "loja", prazo: dias(-10), status: "aberto", impacta: null }],
  reunioes: [], reunioes_rascunho: [], equipe_lembretes: [], loja_leituras: [], loja_caixa: [], loja_plano_mes: [], portal_pendencias: [],
  personalizacao: [], loja_equipe: [], loja_clientes: [], loja_analise_perfil: [], loja_diagnostico: [], loja_relatorios_drive: [], cs_contatos: [], contratos: [],
};
const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
const erros = [];
page.on("pageerror", (e) => { erros.push(e.message); console.log("erro na página:", e.message); });
await simular(page, { usuario: { id: "u-eq", email: "e@e.com" }, tabelas });
await page.goto(`${BASE}/equipe/loja/?id=A`);
await page.getByText("Combinados abertos").first().waitFor({ timeout: 15000 });
for (const aba of ["Conversas e histórico", "Jornada", "Reuniões", "Arquivos", "Acesso", "Resumo"]) {
  const b = page.getByRole("tab", { name: aba });
  if (!(await b.count())) { console.log(`  (aba ${aba} não existe aqui)`); continue; }
  await b.first().click();
  await page.waitForTimeout(1200);
  const t = await page.locator("main").innerText();
  ok(!/Application error|Algo deu errado|client-side exception/i.test(t), `aba ${aba}: abre sem erro de tela`);
}
ok(!erros.length, `nenhum erro na página ao trocar de aba${erros.length ? `: ${erros.join(" | ")}` : ""}`);
// O botão dos combinados: fecha o bloco e clica; ele tem que abrir e ficar à vista.
await page.evaluate(() => localStorage.setItem("lm-recolher-ficha-combinados", "0"));
await page.goto(`${BASE}/equipe/loja/?id=A&aba=conversas`);
await page.waitForTimeout(1500);
await page.goto(`${BASE}/equipe/loja/?id=A`);
await page.getByText("Ver os combinados na ficha").first().waitFor({ timeout: 15000 });
await page.getByText("Ver os combinados na ficha").first().click();
await page.waitForTimeout(1500);
const bloco = page.locator("#ficha-combinados");
ok(await bloco.count() === 1 && /Lançar o caixa todos os dias/.test(await bloco.innerText()), "o botão abre o bloco Combinados abertos com o combinado");
ok(await bloco.isVisible() && (await bloco.boundingBox()).y < 1400, "e rola até ele");
await browser.close();
console.log("ficha-abas: tudo certo");
