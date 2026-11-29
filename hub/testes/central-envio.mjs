// Teste de tela: Central do Cliente mostra o envio dos dados (o que falta) e a data do Diagnóstico na quarta. Rode com o site servido: node testes/central-envio.mjs [porta]
import { createRequire } from "node:module";
import { simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
page.on("pageerror", (e) => console.log("erro na página:", e.message));
await simular(page, { usuario: { id: "u-cs", email: "cs@teste.com" }, tabelas: {
  perfis: [{ id: "u-cs", nome: "Claudia Teste", email: "cs@teste.com", papel: "equipe", portal_id: null, aprova: false, monta: true, foto: null }],
  portais: [
    { id: "A", loja: "Loja Mandando", tipo: "Mentoria", responsavel: "Ana", ativo: true, menu_oculto: [], jornada_etapa: 1, inicio: "2026-11-20" },
    { id: "B", loja: "Loja Pronta", tipo: "Mentoria", responsavel: "Bia", ativo: true, menu_oculto: [], jornada_etapa: 1, inicio: "2026-11-10" },
  ],
  portal_entrada: [{ portal_id: "A", video_visto_em: "2026-11-21T12:00:00Z", dados_enviados_em: null }, { portal_id: "B", video_visto_em: "2026-11-21T12:00:00Z", dados_enviados_em: "2026-11-24T00:37:00Z" }],
  personalizacao: [{ portal_id: "A", etapa: 1, concluida: true }, { portal_id: "A", etapa: 3, concluida: true }],
  loja_equipe: [], loja_diagnostico: [], passagens: [], jornada_checks: [], loja_plano_mes: [], reunioes: [], loja_caixa: [], loja_clientes: [], loja_analise_perfil: [], portal_pendencias: [], loja_relatorios_drive: [], contratos_gerados: [], fichas: [],
} });
await page.goto(`${BASE}/equipe/central/`);
await page.getByText("Mandando os dados").waitFor({ timeout: 10000 });
const t = await page.locator("main").innerText(); if (process.env.DEBUG) console.log(t.slice(0, 1500));
ok(/Loja Mandando[\s\S]*2 de 8 etapas/.test(t), "mostra quantas etapas a loja já mandou");
ok(/Falta:[^\n]*Time de vendas[^\n]*Cadastrar a equipe/.test(t), "mostra o que falta (etapas e equipe)");
ok(/Loja Pronta[\s\S]*até 02\/12/.test(t), "envio em 23/11 à noite: Diagnóstico na quarta 02/12");
// A ficha da cliente (card "Envio dos dados") usa o armazenamento de arquivos, que o Supabase simulado não tem.
await browser.close();
