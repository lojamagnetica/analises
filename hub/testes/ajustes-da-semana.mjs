// Teste de tela: Ajustes da sua semana (área interna da equipe, em Leituras da semana, abaixo da análise da loja). Cada item em aberto tem 4 saídas reais (Feito, Cancelar
// com motivo obrigatório, Reagendar com novo prazo, Excluir) e o histórico permite desfazer um "feito" antigo,
// reclassificando-o, com a correção registrada (quem, quando, de/para) sem apagar o feito original.
// Interligação: o portal da loja lê a mesma linha, então o que foi ajustado muda lá sem nenhum passo a mais.
// Rode com o site servido: node testes/ajustes-da-semana.mjs [porta] [pasta-dos-prints]
import { createRequire } from "node:module";
import { aceitarNaTela, lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const PRINTS = process.argv[3] ?? "/tmp";
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const comb = (id, texto, quem, prazo, status, extra = {}) => ({ id, portal_id: "A", texto, quem, prazo, status, link: null, created_at: `${dia(-30)}T12:00:00Z`, criado_por: "Claudia", feito_em: null, feito_por: null, historico: [], impacta: true, ...extra });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 1300 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
const banco = await simular(page, {
  usuario: { id: "u-eq", email: "e@e.com" },
  tabelas: {
    perfis: [{ id: "u-eq", nome: "Camilla Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }],
    portais: [{ id: "A", loja: "Loja Exemplo", tipo: "Mentoria", ativo: true, lojas: null, cs_acompanha: true, responsavel: "Ana" }, { id: "B", loja: "Loja Outra", tipo: "Mentoria", ativo: true, lojas: null, cs_acompanha: true, responsavel: "Bia" }],
    loja_leituras: [{ id: "l1", portal_id: "A", semana: new Date().toISOString().slice(0, 10), texto: null, acoes: [], autor_nome: "Hub", publicada: false, rascunho: { texto: "Análise da semana da Loja Exemplo.", acoes: [], para_camilla: null }, updated_at: new Date().toISOString() }],
    loja_caixa: [], leitura_exemplos: [], loja_numeros_semana: [],
    loja_combinados: [
      comb("c1", "Separar as peças da vitrine nova", "loja", dia(-5), "aberto"),
      comb("c2", "Mandar a lista de estoque", "loja", dia(3), "aberto"),
      comb("c3", "Montar o plano de dezembro", "claudia", dia(-2), "aberto"),
      comb("c4", "Gravar o vídeo da vitrine", "loja", dia(2), "aberto"),
      comb("c5", "Cadastrar as clientes novas", "loja", dia(-10), "feito", { feito_em: `${dia(-8)}T15:00:00Z`, feito_por: "Claudia" }),
      comb("c9", "Item de outra loja", "loja", dia(1), "aberto", { portal_id: "B" }),
    ],
  },
  rpc: {
    // O mesmo que combinado_corrigir faz no banco.
    combinado_corrigir: ({ p_id, p_acao, p_motivo, p_prazo, p_texto }, b) => {
      const c = b.tabelas.loja_combinados.find((x) => x.id === p_id);
      if (p_acao === "cancelar" && !(p_motivo ?? "").trim()) throw new Error("Escreva o motivo do cancelamento.");
      const para = { feito: "feito", cancelar: "cancelado", reagendar: "aberto", excluir: "excluido", editar: c.status }[p_acao];
      const h = { em: new Date().toISOString(), por: "Camilla Teste", acao: p_acao === "editar" ? "editado" : c.status === "feito" && p_acao !== "feito" ? "feito_desfeito" : p_acao,
        texto_antes: p_acao === "editar" ? c.texto : undefined, texto_novo: p_acao === "editar" ? p_texto : undefined, de: c.status, para, motivo: p_motivo || undefined, prazo_antes: c.prazo, prazo_novo: p_acao === "reagendar" ? p_prazo : undefined, feito_em_antes: c.status === "feito" ? c.feito_em : undefined };
      Object.assign(c, { texto: p_acao === "editar" ? p_texto : c.texto, status: para, prazo: p_acao === "reagendar" ? p_prazo : c.prazo, feito_em: p_acao === "feito" ? new Date().toISOString() : c.feito_em, historico: [...(c.historico ?? []), h] });
      return h;
    },
  },
});
await aceitarNaTela(page);
const c = (id) => banco.tabelas.loja_combinados.find((x) => x.id === id);
await page.goto(`${BASE}/equipe/leituras/?loja=A`);
await page.locator("#itens-abertos").waitFor({ timeout: 15000 });
// Na mesma tela: primeiro a análise da loja, depois os ajustes da sua semana.
const yAnalise = (await page.getByText("A sua visão e orientação").boundingBox()).y;
const yAjustes = (await page.locator("#ajustes-da-semana").boundingBox()).y;
ok(yAnalise < yAjustes, "os ajustes ficam na Leitura da semana, abaixo da análise da loja");
const item = (id) => page.locator(`[data-item="${id}"]`);
ok(await page.locator('[data-item="c9"]').count() === 0, "filtrado pela loja vinda do link");
const t = await item("c1").innerText();
ok(/De quem/.test(t) && /Loja/.test(t) && /Prazo/.test(t) && /Próximo passo/.test(t) && /Vencido/.test(t), "cada item diz o que é, de quem, prazo, status e próximo passo");
for (const b of ["✓ Feito", "Editar", "Alterar a data", "Cancelar", "Excluir"]) ok(await item("c1").getByRole("button", { name: b, exact: true }).count() === 1, `saída: ${b}`);
await item("c1").getByRole("button", { name: "Cancelar", exact: true }).click();
await page.screenshot({ path: `${PRINTS}/ajustar-4-saidas.png`, fullPage: true });
await item("c1").getByRole("button", { name: "Confirmar o cancelamento" }).click();
ok(/Escreva o motivo/.test(await item("c1").innerText()), "cancelar sem motivo não passa");
await item("c1").getByPlaceholder("Motivo do cancelamento (obrigatório)").fill("A loja passou a lançar pelo sistema dela");
await item("c1").getByRole("button", { name: "Confirmar o cancelamento" }).click();
await page.waitForTimeout(800);
ok(c("c1").status === "cancelado" && c("c1").historico.at(-1).motivo.startsWith("A loja"), "cancelado com o motivo registrado");
ok(await item("c1").count() === 0, "saiu da lista sem precisar de feito");
await item("c2").getByRole("button", { name: "Editar", exact: true }).click();
await item("c2").getByLabel("Texto do item").fill("Mandar a lista de estoque das duas lojas");
await item("c2").getByRole("button", { name: "Salvar o texto" }).click();
await page.waitForTimeout(800);
ok(c("c2").texto === "Mandar a lista de estoque das duas lojas" && c("c2").historico.at(-1).texto_antes === "Mandar a lista de estoque" && c("c2").status === "aberto", "editar o texto, com o texto antigo no histórico");
await item("c2").getByRole("button", { name: "Alterar a data", exact: true }).click();
await item("c2").locator('input[type="date"]').fill(dia(10));
await item("c2").getByRole("button", { name: "Confirmar a nova data" }).click();
await page.waitForTimeout(800);
ok(c("c2").prazo === dia(10) && c("c2").status === "aberto" && c("c2").historico.at(-1).prazo_antes === dia(3), "data alterada, com o prazo antigo guardado");
await item("c4").getByRole("button", { name: "Excluir", exact: true }).click();
await page.waitForTimeout(800);
ok(c("c4").status === "excluido" && c("c4").historico.length === 1, "excluído vira registro (nada apagado)");
await item("c3").getByRole("button", { name: "✓ Feito", exact: true }).click();
await page.waitForTimeout(800);
ok(c("c3").status === "feito", "feito de verdade, com confirmação");
// Histórico: desfazer um feito antigo.
await page.getByRole("button", { name: /Histórico e correções/ }).click();
await page.locator("#itens-historico").waitFor();
ok(await item("c5").getByRole("button", { name: "✓ Feito", exact: true }).count() === 0 && await item("c5").getByRole("button", { name: "Editar", exact: true }).count() === 1, "item já feito: editar, alterar a data, cancelar e excluir direto no item");
await item("c5").getByRole("button", { name: "Alterar a data", exact: true }).click();
await item("c5").locator('input[type="date"]').fill(dia(1));
await item("c5").getByPlaceholder("Por quê (opcional)").fill("Só metade das clientes foi cadastrada");
await item("c5").getByRole("button", { name: "Confirmar a nova data" }).click();
await page.waitForTimeout(800);
const h = c("c5").historico.at(-1);
ok(c("c5").status === "aberto" && h.acao === "feito_desfeito" && h.de === "feito" && h.para === "aberto" && h.por === "Camilla Teste" && h.feito_em_antes, "feito desfeito e reagendado, com quem, quando e de/para");
ok(c("c5").feito_em, "o feito original não é apagado");
const th = await item("c5").innerText();
ok(/Marcado como feito por Claudia/.test(th) && /Feito desfeito por Camilla Teste: de Feito para Em aberto/.test(th) && /Corrigido/.test(th), "o histórico mostra o feito original e a correção");
await item("c5").scrollIntoViewIfNeeded();
await page.screenshot({ path: `${PRINTS}/ajustar-feito-desfeito.png`, fullPage: true });
ok(/Cancelado/.test(await item("c1").innerText()) && /Excluído/.test(await item("c4").innerText()), "cancelados e excluídos ficam no histórico");
// Interligação: o portal da loja lê a mesma linha. Cancelado e excluído somem da Sua semana dela; o reagendado volta.
{
  const lj = lojaBase();
  const daLoja = banco.tabelas.loja_combinados.filter((x) => x.portal_id === "A").map((x) => ({ ...x, portal_id: lj.portal }));
  const p2 = await browser.newPage({ viewport: { width: 1280, height: 1800 } });
  await simular(p2, { tabelas: { ...lj.tabelas, loja_combinados: daLoja, loja_caixa: [], loja_plano_mes: [{ portal_id: lj.portal, mes: new Date().toISOString().slice(0, 7), status: "ok", dados: { base: 50000, crescimento: 0 } }],
    loja_equipe: [], loja_posts: [], loja_chamar: [], loja_rotina: [], loja_planner: [], loja_clientes: [], loja_estoque_foto: [], loja_crediario_foto: [], plano_itens: [], reunioes: [], loja_leituras: [], loja_fontes: [] },
    rpc: { meu_contrato: () => [], contrato_foco: () => [], combinado_marcar: () => null } });
  await p2.addInitScript((id) => { try { localStorage.setItem("lm_portal", id); } catch {} }, lj.portal);
  await p2.goto(`${BASE}/inicio/`);
  await p2.waitForTimeout(4000);
  const tl = await p2.locator("main").innerText();
  ok(!tl.includes("Separar as peças da vitrine nova"), "portal da loja: o cancelado saiu da Sua semana");
  ok(!tl.includes("Gravar o vídeo da vitrine"), "portal da loja: o excluído saiu");
  ok(tl.includes("Cadastrar as clientes novas"), "portal da loja: o feito desfeito e reagendado voltou para a Sua semana");
  await p2.close();
}
await browser.close();
console.log("ajustes-da-semana: tudo certo");
