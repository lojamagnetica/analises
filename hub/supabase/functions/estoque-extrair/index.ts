// Leitura única do estoque (decisão da Camilla, 26/12/2026): o arquivo bruto é lido inteiro por código, com a completude
// provada, e gravado em estoque_extracoes + estoque_linhas. A IA nunca recebe o arquivo (nem quando o código não reconhece:
// aí o arquivo fica "não lido" e para). PDF grande anda por faixas de páginas, uma chamada por faixa.
// Falhou: registra e para; nada tenta de novo sozinho.
// Quem chama: o banco (x-aviso) ou a equipe. Corpo: { caminho, loja?, rodada?, simular?, refazer? } ou { continuar: id } (interno).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
import { getDocumentProxy } from "npm:unpdf@1.9.1";
import { dataDoRelatorio, estadoInicial, estoqueDe, lerFaixaPdf, lerPlanilha, linhasDaPagina, provar, somar, type EstadoPdf, type LinhaPos, type Prova, type Registro, type ResultadoPlanilha, type Somas } from "../_shared/estoque-extrator.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!, SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const BALDE = "relatorios";
const FAIXA = 30; // páginas por chamada (cada chamada tem 2 s de processador: 80 estourava com mais de um arquivo junto)
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-aviso", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());

// PDF que chegou cortado em partes (…_parte01.pdf, …_parte02.pdf) é um relatório só: "partes" guarda a lista e onde a leitura está.
type Estado = { pdf: EstadoPdf; somas: Somas; n: number; partes?: string[]; parte?: number; pagina?: number };
const chave = (codigo: string, produto: string) => codigo.replace(/\s/g, "").toLowerCase().replace(/^0+/, "") || `n:${produto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim()}`;

async function gravarLinhas(admin: SupabaseClient, id: string, rs: Registro[], de: number) {
  const linhas = rs.map((g, i) => ({ extracao_id: id, n: de + i, chave: chave(g.codigo, g.produto), produto: g.produto.slice(0, 200), codigo: g.codigo.slice(0, 80) || null, quantidade: g.quantidade, custo: g.custo, venda: g.venda,
    custo_total: g.custo_total, venda_total: g.venda_total, categoria: g.categoria.slice(0, 120) || null, marca: g.marca.slice(0, 120) || null, fornecedor: g.fornecedor.slice(0, 160) || null, ultima_entrada: g.ultima_entrada || null, vendidos: g.vendidos, unidade: g.unidade.slice(0, 20) || null }));
  for (let i = 0; i < linhas.length; i += 1000) {
    const { error } = await admin.from("estoque_linhas").insert(linhas.slice(i, i + 1000));
    if (error) throw new Error(`gravar linhas: ${error.message}`);
  }
}
async function mudar(admin: SupabaseClient, id: string, campos: Record<string, unknown>) {
  const { error } = await admin.from("estoque_extracoes").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}
async function fechar(admin: SupabaseClient, id: string, prova: Prova) {
  const { data, error } = await admin.rpc("estoque_fechar", { p_extracao: id, p_prova: prova });
  if (error) throw new Error(`fechar: ${error.message}`);
  return data as string;
}
async function baixar(admin: SupabaseClient, caminho: string) {
  const { data, error } = await admin.storage.from(BALDE).download(caminho);
  if (error || !data) throw new Error("o arquivo não abriu");
  return new Uint8Array(await data.arrayBuffer());
}
const paraEstado = async (buf: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf as BufferSource))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function faixa(buf: Uint8Array, de: number, estado: EstadoPdf, antes = 0) {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const ate = Math.min(pdf.numPages, de + FAIXA - 1);
  const linhas: LinhaPos[] = [];
  for (let p = de; p <= ate; p++) {
    const pg = await pdf.getPage(p);
    linhas.push(...linhasDaPagina(antes + p, (await pg.getTextContent()).items as { str?: string; transform?: number[]; width?: number }[]));
    pg.cleanup();
  }
  return { total: pdf.numPages, ate, registros: lerFaixaPdf(linhas, estado) };
}

/** A próxima faixa roda em outra chamada: cada uma tem o próprio limite de tempo e memória. */
async function chamarProxima(id: string, aviso: string) {
  await fetch(`${URL_SB}/functions/v1/estoque-extrair`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON}`, "x-aviso": aviso }, body: JSON.stringify({ continuar: id }) }).then((r) => r.body?.cancel());
}

async function andarPdf(admin: SupabaseClient, id: string, aviso: string, bufDado?: Uint8Array) {
  const { data: x } = await admin.from("estoque_extracoes").select("arquivo, nome, status, estado, unidades_lidas, data, data_origem").eq("id", id).single();
  if (!x || x.status !== "lendo") return "parada";
  const e = (x.estado ?? { pdf: estadoInicial(), somas: somar([]), n: 0 }) as Estado;
  const lidas = Number(x.unidades_lidas), de = lidas + 1;
  const antes = e.partes ? lidas - (e.pagina ?? 0) : 0;
  const f = await faixa(bufDado ?? await baixar(admin, e.partes ? e.partes[e.parte ?? 0] : x.arquivo), de - antes, e.pdf, antes);
  const { registros } = f, ate = antes + f.ate, total = antes + f.total;
  const acabouParte = f.ate >= f.total, acabou = acabouParte && (!e.partes || (e.parte ?? 0) + 1 >= e.partes.length);
  if (e.partes) { e.pagina = acabouParte ? 0 : f.ate; if (acabouParte) e.parte = (e.parte ?? 0) + 1; }
  await gravarLinhas(admin, id, registros, e.n);
  e.somas = somar(registros, e.somas); e.n += registros.length;
  const cab: Record<string, unknown> = {};
  if (de === 1) {
    const d = dataDoRelatorio(e.pdf.topo, x.nome, hoje());
    Object.assign(cab, d ? { data: d.data, data_origem: d.origem } : {}, { cnpj: estoqueDe(e.pdf.topo), colunas: Object.fromEntries((e.pdf.colunas ?? []).filter((c) => c.papel !== "outro").map((c) => [c.papel, c.nome])) });
  }
  await mudar(admin, id, { ...cab, estado: e, unidades_total: total, unidades_lidas: ate, produtos: e.n, negativos: e.somas.negativas, nao_explicadas: e.pdf.nao.slice(0, 50), total_arquivo: e.pdf.total });
  if (!acabou) { await chamarProxima(id, aviso); return "lendo"; }
  return await fechar(admin, id, provar(e.somas, e.pdf.total, { nome: "páginas", total, lidas: ate }, e.pdf.nao.length));
}

function lerAbas(buf: Uint8Array): ResultadoPlanilha | null {
  const wb = XLSX.read(buf, { type: "array", cellDates: false });
  let melhor: ResultadoPlanilha | null = null;
  for (const aba of wb.SheetNames) {
    const r = lerPlanilha(aba, XLSX.utils.sheet_to_json(wb.Sheets[aba], { header: 1, raw: true, defval: "" }) as unknown[][]);
    if (r && (!melhor || r.registros.length > melhor.registros.length)) melhor = r;
  }
  return melhor;
}

/** As partes de um relatório cortado, em ordem. Falta uma no meio, ou o inteiro também está lá: não lê pedaço. */
async function partesDe(admin: SupabaseClient, caminho: string) {
  const base = caminho.replace(/_parte\d+\.pdf$/i, ""), i = base.lastIndexOf("/"), pasta = base.slice(0, i), nome = base.slice(i + 1);
  const { data, error } = await admin.storage.from(BALDE).list(pasta, { limit: 1000, search: nome.replace(/__lista$/, "") });
  if (error) throw new Error(`listar as partes: ${error.message}`);
  const todos = data ?? [];
  if (todos.some((o) => o.name === `${nome.replace(/__lista$/, "")}.pdf`)) throw new Error("o relatório inteiro também está guardado: a leitura é dele, não das partes");
  const lista = todos.filter((o) => o.name.startsWith(`${nome}_parte`) && /_parte\d+\.pdf$/i.test(o.name)).map((o) => ({ n: Number(/_parte(\d+)\.pdf$/i.exec(o.name)![1]), o })).sort((a, b) => a.n - b.n);
  const falta = lista.findIndex((p, k) => p.n !== k + 1);
  if (falta >= 0) throw new Error(`falta a parte ${falta + 1} do relatório`);
  return { base, lista: lista.map((p) => `${pasta}/${p.o.name}`), marcas: lista.map((p) => String(p.o.metadata?.eTag ?? p.o.id)) };
}

async function extrair(admin: SupabaseClient, caminho: string, o: { loja?: string; rodada?: string; refazer?: boolean; simular?: boolean }, aviso: string) {
  const portal = caminho.split("/")[0];
  if (!/^[0-9a-f-]{36}$/.test(portal)) return { erro: "caminho fora do padrão" };
  if (!o.simular) {
    const { data: vale } = await admin.rpc("estoque_regra_vale", { p_portal: portal });
    if (!vale) return { erro: "a regra nova ainda não vale para esta loja" };
  }
  const partes = /_parte\d+\.pdf$/i.test(caminho) ? await partesDe(admin, caminho) : null;
  if (partes) caminho = partes.base;
  const arquivo = caminho.split("/").pop() ?? "";
  const nome = arquivo.replace(/^[a-z_0-9]+__\d{13}-|^\d{13}-[a-z_0-9]+__/, "");
  const buf = await baixar(admin, partes ? partes.lista[0] : caminho);
  const pdf = !!partes || /\.pdf$/i.test(caminho), planilha = /\.(xlsx|xls|ods|csv)$/i.test(caminho);
  if (o.simular) {
    if (planilha) { const r = lerAbas(buf); if (!r) return { erro: "colunas de estoque não reconhecidas", abas: primeirasLinhas(buf) }; const { registros, ...resto } = r; return { ...resto, prova: provar(somar(registros), r.total, { nome: "linhas", total: r.linhas_total, lidas: r.linhas_lidas }, r.nao_explicadas.length) }; }
    const e = estadoInicial(); const f = await faixa(buf, 1, e); return { paginas: f.total, lidas: f.ate, colunas: e.colunas, topo: e.topo, somas: somar(f.registros), total: e.total, nao: e.nao, amostra: f.registros.slice(0, 5) };
  }
  const { data: antes } = await admin.from("estoque_extracoes").select("id, status").eq("arquivo", caminho).maybeSingle();
  if (antes && !o.refazer) return { ja_lido: true, id: antes.id, status: antes.status };
  const hash = await paraEstado(partes ? new TextEncoder().encode(partes.marcas.join("|")) : buf);
  let loja = o.loja ?? "";
  const pasta = caminho.split("/")[1] === "gestao" ? caminho.split("/")[2] : null;
  if (!loja && pasta) {
    const { data: p } = await admin.from("portais").select("lojas").eq("id", portal).maybeSingle();
    const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    loja = ((p?.lojas ?? []) as string[]).find((l) => slug(l) === pasta) ?? "";
  }
  const carimbo = /(?:__|\/)(\d{13})-/.exec(caminho)?.[1];
  const envio = carimbo ? new Date(Number(carimbo)).toLocaleDateString("sv-SE", { timeZone: "America/Recife" }) : hoje();
  const base = { portal_id: portal, loja, arquivo: caminho, nome, hash, tipo: partes ? "pdf" : (/\.([a-z]+)$/i.exec(caminho)?.[1] ?? "").toLowerCase(), data: envio, data_origem: "envio", unidade_leitura: pdf ? "páginas" : "linhas", rodada: o.rodada ?? null };
  // Mesmo conteúdo já lido: registra e ignora.
  const { data: igual } = await admin.from("estoque_extracoes").select("nome, data").eq("portal_id", portal).eq("hash", hash).in("status", ["lendo", "completa", "segurada"]).neq("arquivo", caminho).limit(1).maybeSingle();
  const criar = async (c: Record<string, unknown>) => {
    if (antes) {
      const { error } = await admin.from("estoque_linhas").delete().eq("extracao_id", antes.id);
      if (error) throw new Error(error.message);
      await mudar(admin, antes.id, { ...base, estado: null, unidades_lidas: 0, produtos: 0, motivo: null, ...c }); return antes.id as string;
    }
    const { data, error } = await admin.from("estoque_extracoes").insert({ ...base, ...c }).select("id").single();
    if (error) throw new Error(error.message);
    return data.id as string;
  };
  if (igual) { const id = await criar({ status: "repetida", motivo: `mesmo arquivo já lido (${igual.nome})` }); return { id, status: "repetida" }; }
  if (!pdf && !planilha) { const id = await criar({ status: "nao_lida", motivo: "formato que o código não lê (mande em planilha ou PDF do sistema)" }); return { id, status: "nao_lida" }; }
  const id = await criar({ status: "lendo", ...(partes ? { estado: { pdf: estadoInicial(), somas: somar([]), n: 0, partes: partes.lista, parte: 0, pagina: 0 } } : {}) });
  try {
    if (pdf) return { id, status: await andarPdf(admin, id, aviso, buf) };
    const r = lerAbas(buf);
    if (!r || (!r.registros.length && !r.movimento)) { await mudar(admin, id, { status: "nao_lida", motivo: "o código não reconheceu as colunas de estoque deste arquivo" }); return { id, status: "nao_lida" }; }
    if (r.movimento) { await mudar(admin, id, { status: "segurada", unidades_total: r.linhas_total, motivo: "é relatório de movimento do período, não a posição do estoque: a posição atual não muda" }); return { id, status: "segurada" }; }
    const d = dataDoRelatorio(r.topo, nome, hoje());
    const s = somar(r.registros);
    await gravarLinhas(admin, id, r.registros, 0);
    await mudar(admin, id, { ...(d ? { data: d.data, data_origem: d.origem } : {}), cnpj: estoqueDe(r.topo), colunas: r.colunas, unidades_total: r.linhas_total, unidades_lidas: r.linhas_lidas, produtos: r.registros.length, negativos: s.negativas, nao_explicadas: r.nao_explicadas.slice(0, 50), total_arquivo: r.total });
    return { id, status: await fechar(admin, id, provar(s, r.total, { nome: "linhas", total: r.linhas_total, lidas: r.linhas_lidas }, r.nao_explicadas.length)) };
  } catch (e) {
    await falhou(admin, id, e as Error); throw e;
  }
}
/** Só na conferência da equipe: o começo de cada aba, para saber qual coluna o código ainda não conhece. */
function primeirasLinhas(buf: Uint8Array) {
  const wb = XLSX.read(buf, { type: "array", sheetRows: 8 });
  return wb.SheetNames.slice(0, 6).map((a) => ({ aba: a, linhas: XLSX.utils.sheet_to_json(wb.Sheets[a], { header: 1, raw: true, defval: "" }).slice(0, 8) }));
}
async function falhou(admin: SupabaseClient, id: string, e: Error) {
  // Parou no meio: fica parcial com o motivo. Ninguém tenta de novo sozinho.
  await admin.from("estoque_extracoes").update({ status: "parcial", motivo: `a leitura parou: ${e.message}`.slice(0, 400), vigente: false, estado: null }).eq("id", id);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(URL_SB, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: cfg } = await admin.rpc("push_config");
    const aviso = String(cfg?.aviso_chave ?? "");
    const doBanco = !!aviso && req.headers.get("x-aviso") === aviso;
    if (!doBanco) {
      const usuario = createClient(URL_SB, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: equipe } = await usuario.rpc("is_equipe");
      if (!equipe) return json({ erro: "Só a equipe lê relatórios de estoque." }, 403);
    }
    const b = await req.json().catch(() => ({}));
    if (b?.continuar) {
      if (!doBanco) return json({ erro: "chamada interna" }, 403);
      const id = String(b.continuar);
      // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
      EdgeRuntime.waitUntil(andarPdf(admin, id, aviso).catch((e) => falhou(admin, id, e as Error)));
      return json({ ok: true }, 202);
    }
    const caminho = String(b?.caminho ?? "");
    if (!caminho) return json({ erro: "falta o caminho" }, 400);
    return json(await extrair(admin, caminho, { loja: b?.loja, rodada: b?.rodada, refazer: !!b?.refazer, simular: !!b?.simular }, aviso));
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
