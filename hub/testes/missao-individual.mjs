// Teste de tela: MISSÃO DA SEMANA POR VENDEDORA (aprovada pela Camilla em 22/12/2026).
// 1) A missão nasce do resultado: a Ana converteu bem abaixo da loja e o Hub sugere "Retomar quem você atendeu e não comprou",
//    com o motivo em segunda pessoa. A gestora passa a missão só da Ana e a do time para as outras.
// 2) O grupo recebe só a do time; a da Ana sai em particular.
// 3) O aplicativo da Ana mostra a missão dela; o da Bia, a do time.
// 4) "Voltar para a do time" devolve a Ana sem perder a contagem.
// Rode com o site servido: node testes/missao-individual.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular, aceitarNaTela } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const falhas = [];
const ok = (c, msg) => { if (!c) { falhas.push(msg); console.log("✗", msg); } else console.log("✓", msg); };
const fuso = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date(t));
const hoje = fuso(Date.now());
const dow = new Date(`${hoje}T12:00:00Z`).getUTCDay();
const segunda = fuso(Date.parse(`${hoje}T12:00:00Z`) - ((dow + 6) % 7) * 86400000);
const browser = await chromium.launch();

// O banco simulado das funções da missão (a mesma regra do banco: uma missão por pessoa na semana e loja).
let n = 0;
const rpc = {
  meu_contrato: () => [], contrato_foco: () => [],
  equipe_leitura: () => [
    { id: "ana", nome: "Ana", loja: "", funil: { atendimentos: 10, vendas: 1, conversao: 10, motivo: null }, mensagens: {}, missao: null },
    { id: "bia", nome: "Bia", loja: "", funil: { atendimentos: 10, vendas: 5, conversao: 50, motivo: null }, mensagens: {}, missao: null },
  ],
  missao_salvar: (a, banco) => {
    const T = banco.tabelas;
    const l = a.p_loja ?? "";
    let m = T.loja_missoes.find((x) => x.portal_id === a.p_portal && x.semana === a.p_semana && (x.loja ?? "") === l && (x.pessoa_id ?? null) === (a.p_pessoa ?? null));
    if (!m) { m = { id: `m${++n}`, portal_id: a.p_portal, semana: a.p_semana, loja: l, pessoa_id: a.p_pessoa ?? null, created_at: new Date().toISOString() }; T.loja_missoes.push(m); }
    Object.assign(m, a.p_campos);
    for (const p of a.p_time ?? []) {
      const linha = T.loja_missao_pessoas.find((x) => x.pessoa_id === p.id && x.semana === a.p_semana && x.loja === l);
      if (!a.p_pessoa) { if (!linha) T.loja_missao_pessoas.push({ id: `p${++n}`, missao_id: m.id, portal_id: a.p_portal, pessoa_id: p.id, pessoa_nome: p.nome, token: `00000000-0000-0000-0000-00000000000${n}`, enviadas: 0, respostas: 0, vendas: 0, semana: a.p_semana, loja: l }); }
      else if (p.id === a.p_pessoa) { if (linha) linha.missao_id = m.id; else T.loja_missao_pessoas.push({ id: `p${++n}`, missao_id: m.id, portal_id: a.p_portal, pessoa_id: p.id, pessoa_nome: p.nome, token: `00000000-0000-0000-0000-00000000000${n}`, enviadas: 0, respostas: 0, vendas: 0, semana: a.p_semana, loja: l }); }
    }
    return m;
  },
  missao_voltar_ao_time: (a, banco) => {
    const T = banco.tabelas;
    const m = T.loja_missoes.find((x) => x.id === a.p_missao);
    const t = T.loja_missoes.find((x) => x.semana === m.semana && (x.loja ?? "") === (m.loja ?? "") && !x.pessoa_id);
    if (!t) return false;
    T.loja_missao_pessoas.filter((x) => x.missao_id === m.id).forEach((x) => { x.missao_id = t.id; });
    return true;
  },
};

const l = lojaBase();
const P = l.portal;
const tabelas = { ...l.tabelas,
  loja_equipe: [
    { id: "ana", portal_id: P, nome: "Ana Lima", funcao: "Vendedora", loja: null, ativo: true, apelidos: [] },
    { id: "bia", portal_id: P, nome: "Bia Souza", funcao: "Vendedora", loja: null, ativo: true, apelidos: [] },
  ],
  loja_missoes: [], loja_missao_pessoas: [], loja_leituras: [], loja_mensagens: [],
};

const page = await browser.newPage({ viewport: { width: 1300, height: 2400 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await aceitarNaTela(page);
const banco = await simular(page, { tabelas, rpc });
await page.goto(`${BASE}/clientes/missoes/`);
await page.getByText("O resultado da semana que passou").waitFor({ timeout: 20000 });
await page.getByRole("button", { name: "Uma missão por vendedora" }).click();
await page.getByText("Retomar quem você atendeu e não comprou").first().waitFor({ timeout: 15000 });
let txt = await page.locator("main").innerText();
ok(/Você converteu 10% dos seus atendimentos na semana; a loja está em 30%/.test(txt), "a sugestão nasce do resultado, com o motivo em segunda pessoa");

// A do time primeiro (para as duas), depois a individual da Ana.
await page.getByRole("button", { name: "Uma missão para o time todo" }).click();
await page.getByRole("button", { name: "Montar a missão do time desta semana" }).click();
await page.getByRole("button", { name: "Resgate", exact: true }).click();
await page.getByRole("button", { name: /Lançar para o time/ }).click();
await page.waitForTimeout(800);
ok(banco.tabelas.loja_missao_pessoas.length === 2, "a missão do time entra para as duas");
// A Ana já marcou 3 mensagens na do time.
banco.tabelas.loja_missao_pessoas.find((x) => x.pessoa_id === "ana").enviadas = 3;

await page.getByRole("button", { name: "Uma missão por vendedora" }).click();
await page.getByRole("button", { name: "Passar esta missão" }).first().click();
await page.getByRole("button", { name: /Passar a missão para a Ana/ }).click();
await page.waitForTimeout(1000);
const ind = banco.tabelas.loja_missoes.find((m) => m.pessoa_id === "ana");
const linhaAna = banco.tabelas.loja_missao_pessoas.find((x) => x.pessoa_id === "ana");
ok(!!ind && ind.foco === "retomar" && /Você converteu 10%/.test(ind.motivo ?? "") && ind.origem === "sugestao", "a missão só da Ana grava o foco, o motivo e a origem");
ok(linhaAna.missao_id === ind.id && linhaAna.enviadas === 3, "a Ana passa para a dela sem perder o que já marcou");
ok(banco.tabelas.loja_missao_pessoas.filter((x) => x.pessoa_id === "ana").length === 1, "uma missão só por pessoa na semana");

// Grupo só com a do time; a da Ana em particular.
txt = await page.locator("main").innerText();
const grupo = await page.getByRole("link", { name: "Mandar no grupo do time" }).getAttribute("href");
const doGrupo = decodeURIComponent(grupo ?? "");
ok(/Bia/.test(doGrupo) && !/Ana/.test(doGrupo), "a mensagem do grupo leva só quem está na missão do time");
ok(await page.getByRole("link", { name: "Mandar para a Ana no WhatsApp" }).count() === 1, "a missão da Ana sai em particular");

// 3) O aplicativo de cada uma.
const app = await browser.newPage({ viewport: { width: 390, height: 900 } });
app.on("pageerror", (e) => console.log("erro no app:", e.message));
const T1 = "11111111-2222-3333-4444-555555555555";
const painel = (id, nome) => ({ pessoa: { id, nome, loja: "" }, hoje, fila: [], atend: [], missoes: [], mes: { faturamento: 20000, vendas: 20, pecas: 44, ate: hoje }, plano: { meta_loja: 80000, ajustes: {}, vendedoras: ["ana", "bia"] }, mural: { pa: 2.5, tkm: 800 } });
await simular(app, { tabelas: lojaBase().tabelas, rpc: { vez_acesso: () => ({ nome: "Ana", loja: "", tem_senha: false, sem_senha: true }), vez_painel: () => painel("ana", "Ana"),
  vez_atalhos: () => ({ missao: "aaaaaaaa-0000-0000-0000-000000000001", canais: null, missao_info: { foco: "retomar", meta: 20, motivo: ind.motivo, indicador: "", individual: true, enviadas: 3 } }) } });
await app.goto(`${BASE}/vez/?t=${T1}`);
await app.getByText("Sua missão da semana · só sua").waitFor({ timeout: 20000 });
let a = await app.locator("body").innerText();
ok(/Retomar quem você atendeu e não comprou/.test(a) && /Você converteu 10%/.test(a) && /Você mandou 3 de 20/.test(a), "o aplicativo da Ana mostra a missão dela, com o motivo");
await app.close();
const app2 = await browser.newPage({ viewport: { width: 390, height: 900 } });
await simular(app2, { tabelas: lojaBase().tabelas, rpc: { vez_acesso: () => ({ nome: "Bia", loja: "", tem_senha: false, sem_senha: true }), vez_painel: () => painel("bia", "Bia"),
  vez_atalhos: () => ({ missao: "aaaaaaaa-0000-0000-0000-000000000002", canais: null, missao_info: { foco: "resgate", meta: 20, motivo: "", indicador: "", individual: false, enviadas: 0 } }) } });
await app2.goto(`${BASE}/vez/?t=${T1}`);
await app2.getByText("Sua missão da semana · a do time").waitFor({ timeout: 20000 });
ok(/Resgate/.test(await app2.locator("body").innerText()), "o aplicativo da Bia mostra a missão do time");
await app2.close();

// 4) A Ana volta para a do time, com a contagem.
await page.getByRole("button", { name: "Voltar para a do time" }).first().click();
await page.waitForTimeout(1200);
const linha2 = banco.tabelas.loja_missao_pessoas.find((x) => x.pessoa_id === "ana");
const time = banco.tabelas.loja_missoes.find((m) => !m.pessoa_id);
ok(linha2.missao_id === time.id && linha2.enviadas === 3, "a Ana volta para a do time sem perder a contagem");
ok(!banco.tabelas.loja_missoes.some((m) => m.pessoa_id === "ana"), "a missão individual sai");

await browser.close();
if (falhas.length) { console.log(`\n${falhas.length} falha(s)`); process.exit(1); }
console.log("missao-individual: tudo certo");
