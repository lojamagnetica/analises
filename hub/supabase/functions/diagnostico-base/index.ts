// Painel de base do Diagnóstico (padrão novo, pedido da Mila em 18/12/2026, Partes A, B e E).
// 1) { arquivo }: o banco chama a cada arquivo que chega na pasta da loja. Marca DUPLICADO (mesmo conteúdo de um
//    arquivo já enviado: nunca entra em soma nenhuma) ou lê o CONTEÚDO: que insumo é, que meses cobre, se tem o
//    produto de cada venda, se tem os campos essenciais, se está legível ou cortado. Depois refaz o painel.
// 2) { portal_id, ler: true }: lê os arquivos da loja que ainda não foram lidos (em partes; chama a si mesma).
// 3) { portal_id, painel: true }: monta o painel (insumo a insumo: recebido, parcial, não enviado, não tem, a verificar),
//    guarda em diagnostico_preparo.base e marca base_completa_em quando tudo chegou. O banco segue daí (0294).
// 4) { portal_id, jornada: true }: o Diagnóstico foi liberado: nasce a jornada (só com a geração automática ligada).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
import { strFromU8, unzipSync } from "npm:fflate@0.8.2";
import { extractText, getDocumentProxy } from "npm:unpdf@1.9.1";
import { mesFechado, montarPainel, type ArquivoLido, type Classificacao, type Insumo } from "../_shared/diagnostico-base.ts";
import { comLoja, registrarCusto } from "../_shared/custo.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const MODELO = "claude-sonnet-5-5";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Os títulos das etapas dos Dados da loja (cópia de hub/lib/conteudo.ts, ETAPAS; atualizar junto).
const ETAPAS: Record<number, string> = { 1: "A loja hoje", 9: "Gestão da loja", 10: "Ações e resultados", 5: "Time de vendas", 3: "Cliente ideal", 4: "Mix de produtos e preços", 8: "Estoque e relatórios", 7: "Canais e conteúdo" };
const EXT_IMAGEM = ["png", "jpg", "jpeg", "webp", "gif"];
const NAO_LER = ["mp4", "mov", "avi", "m4a", "mp3", "ogg", "opus", "heic", "zip"];
const MAX_ARQUIVO = 9 * 1024 * 1024;

// ───── Ler o texto de um arquivo ─────
function base64(buf: Uint8Array) {
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
function tipoImagem(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  return null;
}
function textoWord(buf: Uint8Array) {
  const xml = strFromU8(unzipSync(buf, { filter: (f) => f.name === "word/document.xml" })["word/document.xml"]);
  return xml.replace(/<w:tab\/>/g, "\t").replace(/<w:br[^>]*\/>/g, "\n").replace(/<\/w:tc>/g, " | ").replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").trim();
}
async function textoPdf(buf: Uint8Array): Promise<string | null> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: false });
    return (text as string[]).map((t, i) => `--- página ${i + 1} ---\n${t}`).join("\n");
  } catch { return null; }
}

/** Os meses que aparecem nas datas do texto (dd/mm/aaaa, aaaa-mm-dd, "janeiro 2026", "jan/26"), com quantas vezes. */
function mesesNoTexto(t: string) {
  const conta = new Map<string, number>();
  const add = (a: number, m: number) => { if (m < 1 || m > 12 || a < 2015 || a > 2035) return; const k = `${a}-${String(m).padStart(2, "0")}`; conta.set(k, (conta.get(k) ?? 0) + 1); };
  for (const x of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) add(Number(x[3].length === 2 ? `20${x[3]}` : x[3]), Number(x[2]));
  for (const x of t.matchAll(/\b(20\d{2})-(\d{2})-\d{2}\b/g)) add(Number(x[1]), Number(x[2]));
  const NOMES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const sem = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  for (const x of sem.matchAll(/\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?[\s/-]*(?:de\s+)?(20\d{2}|\d{2})\b/g)) add(Number(x[2].length === 2 ? `20${x[2]}` : x[2]), NOMES.indexOf(x[1]) + 1);
  return [...conta].sort().map(([m, n]) => `${m}: ${n}`).join(", ");
}

const t = { type: "string" };
const ESQUEMA = {
  type: "object", additionalProperties: false,
  required: ["insumo", "meses", "tem_produto", "campos_ok", "legivel", "cortado", "motivo", "resumo", "transcricao"],
  properties: {
    insumo: { type: "string", enum: ["vendas", "vendas_produto", "estoque", "crediario", "clientes", "formulario", "instagram", "contrato", "outro"] },
    meses: { type: "array", items: t },
    tem_produto: { type: "boolean" }, campos_ok: { type: "boolean" }, legivel: { type: "boolean" }, cortado: { type: "boolean" },
    motivo: t, resumo: t, transcricao: t,
  },
};
const TAREFA = [
  "Você confere um arquivo que uma loja de moda mandou para o Diagnóstico da mentoria. Diga o que ele é pelo CONTEÚDO (não pelo nome):",
  "insumo: vendas (faturamento, lista de vendas, fechamento ou ticket por mês, sem o produto) | vendas_produto (vendas com o nome ou código de cada peça, ou por marca/categoria) | estoque (posição de estoque) | crediario (contas a receber, carnê, fiado) | clientes (cadastro ou ranking de clientes) | formulario (o formulário de diagnóstico preenchido) | instagram (prints do Instagram) | contrato | outro.",
  "meses: os meses (AAAA-MM) cujas VENDAS o arquivo traz por completo (para vendas e vendas_produto; vazio nos outros). Um relatório de 01/01 a 31/03 cobre 3 meses. Mês pela metade não conta: diga em motivo.",
  "tem_produto: true só se cada venda ou linha traz o produto (nome ou código da peça) ou a marca/categoria.",
  "campos_ok: o arquivo tem os campos essenciais do insumo? (estoque: quantidade e custo ou preço; crediário: valor e vencimento ou atraso; clientes: nome e última compra ou valor; vendas: valor por dia ou por mês). false com o que falta em motivo.",
  "legivel: false se não dá para ler (borrado, ilegível, vazio, senha). cortado: true se o arquivo termina no meio (tabela cortada, páginas faltando, total que não fecha).",
  "motivo: em uma frase simples, o que falta ou o problema (vazio se está tudo certo). resumo: em uma frase, o que é (ex.: \"Vendas por produto de abril/2025\").",
  "transcricao: SÓ para imagem, transcreva o conteúdo por completo, fielmente (números, datas, nomes como estão); vazio para os outros arquivos.",
].join("\n");

type Leitura = { insumo: string; meses: string[]; tem_produto: boolean; campos_ok: boolean; legivel: boolean; cortado: boolean; motivo: string; resumo: string; transcricao: string };

async function classificar(admin: SupabaseClient, caminho: string): Promise<Leitura | { pular: string }> {
  const [portal, nome] = caminho.split("/");
  const ext = nome.split(".").pop()?.toLowerCase() ?? "";
  if (NAO_LER.includes(ext)) return { pular: ext === "heic" ? "foto HEIC do iPhone: não dá para ler (mande em JPG ou PDF)" : "vídeo ou áudio: não é relatório" };
  // Texto já lido pelo agente do Diagnóstico (mesma pasta _texto/): reaproveita.
  const { data: guardado } = await admin.storage.from("relatorios").download(`${portal}/_texto/${nome}.txt`);
  let texto = guardado ? (await guardado.text()).trim() : "";
  let imagem: { tipo: string; dados: string } | null = null;
  if (!texto) {
    const { data: blob } = await admin.storage.from("relatorios").download(caminho);
    if (!blob) return { pular: "não deu para abrir o arquivo" };
    const buf = new Uint8Array(await blob.arrayBuffer());
    if (buf.length > MAX_ARQUIVO) return { pular: `grande demais (${Math.round(buf.length / 1048576)} MB): mande dividido` };
    if (ext === "pdf") {
      const tx = await textoPdf(buf);
      if (tx && tx.replace(/--- página \d+ ---/g, "").trim().length > 200) {
        texto = tx;
        await admin.storage.from("relatorios").upload(`${portal}/_texto/${nome}.txt`, new Blob([tx], { type: "text/plain" }), { upsert: true });
      } else if (buf.length <= 4.5 * 1024 * 1024) imagem = { tipo: "application/pdf", dados: base64(buf) };
      else return { pular: "PDF escaneado grande demais para conferir" };
    } else if (EXT_IMAGEM.includes(ext)) {
      const tipo = tipoImagem(buf);
      if (!tipo) return { pular: "formato de imagem que não dá para ler" };
      if (buf.length > 5 * 1024 * 1024) return { pular: "imagem acima de 5 MB" };
      imagem = { tipo, dados: base64(buf) };
    } else {
      try {
        if (ext === "csv" || ext === "txt") texto = new TextDecoder().decode(buf);
        else if (ext === "docx") texto = textoWord(buf);
        else { const wb = XLSX.read(buf, { type: "array" }); texto = wb.SheetNames.map((s) => `--- aba ${s} ---\n${XLSX.utils.sheet_to_csv(wb.Sheets[s], { blankrows: false })}`).join("\n"); }
      } catch { return { pular: "não deu para ler o arquivo (salve como PDF e mande de novo)" }; }
    }
  }
  // Arquivo longo: o começo, o fim e o mapa de meses das datas (para ver a cobertura sem ler tudo).
  const trecho = texto.length > 60_000 ? `${texto.slice(0, 40_000)}\n[… ${texto.length - 55_000} letras do meio …]\n${texto.slice(-15_000)}` : texto;
  const conteudo: Anthropic.ContentBlockParam[] = [{ type: "text", text: `Arquivo: ${nome.replace(/^\d{13}-/, "")}` }];
  if (imagem?.tipo === "application/pdf") conteudo.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: imagem.dados } });
  else if (imagem) conteudo.push({ type: "image", source: { type: "base64", media_type: imagem.tipo as "image/png", data: imagem.dados } });
  else conteudo.push({ type: "text", text: `Conteúdo (${texto.length.toLocaleString("pt-BR")} letras):\n${trecho}\n\nMeses que aparecem nas datas (mês: vezes): ${mesesNoTexto(texto) || "nenhum"}` });
  conteudo.push({ type: "text", text: TAREFA });
  // Texto já transcrito (ou planilha): a transcrição não volta, senão a resposta estoura e sai cortada.
  if (!imagem) conteudo.push({ type: "text", text: "Este arquivo já chegou em texto: deixe transcricao vazio (\"\")." });
  const client = new Anthropic({ apiKey: CHAVE, timeout: 110_000, maxRetries: 1 });
  const msg = await client.messages.create({
    model: MODELO, max_tokens: imagem ? 12000 : 4000, messages: [{ role: "user", content: conteudo }],
    // @ts-ignore: output_config pode não estar no tipo desta versão do SDK
    output_config: { format: { type: "json_schema", schema: ESQUEMA } },
  });
  await registrarCusto({ portal_id: caminho.split("/")[0], analise: "diagnostico_arquivos", etapa: null, modelo: msg.model, uso: msg.usage });
  const b = msg.content.find((x) => x.type === "text");
  if (!b || b.type !== "text") throw new Error("sem resposta");
  const l = JSON.parse(b.text) as Leitura;
  // Imagem transcrita fica guardada para o agente do Diagnóstico não ler de novo.
  if (imagem && imagem.tipo !== "application/pdf" && l.transcricao?.trim()) {
    await admin.storage.from("relatorios").upload(`${portal}/_texto/${nome}.txt`, new Blob([`[Imagem transcrita]\n${l.transcricao.trim()}`], { type: "text/plain" }), { upsert: true });
  }
  l.meses = (l.meses ?? []).filter((m) => /^\d{4}-\d{2}$/.test(m));
  return l;
}

/** Duplicado: outro arquivo da mesma loja, enviado antes, com o mesmo conteúdo (mesmo eTag; ou mesmo nome e tamanho). */
async function duplicadoDe(admin: SupabaseClient, caminho: string) {
  const [portal, nome] = caminho.split("/");
  const { data: lista } = await admin.storage.from("relatorios").list(portal, { limit: 1000, sortBy: { column: "created_at", order: "asc" } });
  const arqs = (lista ?? []).filter((x) => x.id);
  const este = arqs.find((x) => x.name === nome);
  if (!este) return null;
  const etag = String(este.metadata?.eTag ?? "").replace(/"/g, "");
  const limpo = (n: string) => n.replace(/^\d{13}-/, "").replace(/^drive-[A-Za-z0-9_-]{20,}?-/, "").replace(/^[a-z0-9_]+__/, "").replace(/[-_ ]?\(?\d\)?(?=\.\w+$)/, "").toLowerCase();
  for (const o of arqs) {
    if (o.name === nome) break; // só os que vieram antes
    const oe = String(o.metadata?.eTag ?? "").replace(/"/g, "");
    if ((etag && oe === etag) || (Number(o.metadata?.size) === Number(este.metadata?.size) && limpo(o.name) === limpo(nome))) return `${portal}/${o.name}`;
  }
  return null;
}

async function lerArquivo(admin: SupabaseClient, caminho: string) {
  const [portal, nome] = caminho.split("/");
  const dup = await duplicadoDe(admin, caminho);
  const base = { arquivo: caminho, portal_id: portal, lido_em: new Date().toISOString() };
  if (dup) {
    const { data: original } = await admin.from("diagnostico_arquivos").select("insumo").eq("arquivo", dup).maybeSingle();
    await admin.from("diagnostico_arquivos").upsert({ ...base, duplicado_de: dup, insumo: original?.insumo ?? null, estado: "lido", motivo: `cópia de ${dup.split("/")[1].replace(/^\d{13}-/, "")}` }, { onConflict: "arquivo" });
    return;
  }
  await admin.from("diagnostico_arquivos").upsert({ arquivo: caminho, portal_id: portal, estado: "lendo", duplicado_de: null }, { onConflict: "arquivo" });
  try {
    const l = await classificar(admin, caminho);
    if ("pular" in l) {
      const video = /vídeo/.test(l.pular);
      await admin.from("diagnostico_arquivos").upsert({ ...base, duplicado_de: null, estado: "lido", insumo: video ? "outro" : null, legivel: video ? null : false, motivo: l.pular }, { onConflict: "arquivo" });
      return;
    }
    await admin.from("diagnostico_arquivos").upsert({
      ...base, duplicado_de: null, estado: "lido", insumo: l.insumo, meses: l.meses, tem_produto: l.tem_produto, campos_ok: l.campos_ok,
      legivel: l.legivel, cortado: l.cortado, motivo: l.motivo || null, resumo: l.resumo || null,
    }, { onConflict: "arquivo" });
  } catch (e) {
    await admin.from("diagnostico_arquivos").upsert({ ...base, duplicado_de: null, estado: "erro", motivo: `não deu para conferir agora: ${(e as Error).message.slice(0, 200)}` }, { onConflict: "arquivo" });
  }
  void nome;
}

// ───── O painel ─────
async function painel(admin: SupabaseClient, portalId: string) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [{ data: arqs }, { data: pers }, { data: entrada }, { data: prep }, { data: insta }, { data: caixa }, { data: fontes }, { data: cls }] = await Promise.all([
    admin.from("diagnostico_arquivos").select("*").eq("portal_id", portalId),
    admin.from("personalizacao").select("etapa, respostas, concluida").eq("portal_id", portalId),
    admin.from("portal_entrada").select("dados_enviados_em").eq("portal_id", portalId).maybeSingle(),
    admin.from("diagnostico_preparo").select("transcricoes, base_completa_em, raiox").eq("portal_id", portalId).maybeSingle(),
    admin.from("loja_analise_perfil").select("status").eq("portal_id", portalId).maybeSingle(),
    admin.from("loja_caixa").select("dia").eq("portal_id", portalId).gte("dia", `${Number(hoje.slice(0, 4)) - 2}-01-01`),
    admin.from("loja_fontes").select("frente, estado").eq("portal_id", portalId),
    admin.from("diagnostico_base").select("insumo, estado, acao, alternativa, pedido, nota").eq("portal_id", portalId),
  ]);
  // Qualquer via de entrada conta, desde que o conteúdo tenha sido conferido: relatórios lidos pelo leitor de relatórios
  // (upload no portal, rotina da semana, Drive registrado pela equipe) e a Carteira importada no Hub.
  const [{ data: lidos }, { count: nClientes }, { count: nClientesBase }, { data: mesesRel }] = await Promise.all([
    admin.from("loja_relatorios_lidos").select("arquivo, tipo, legivel, motivo").eq("portal_id", portalId).in("tipo", ["estoque", "crediario", "clientes", "vendas_produtos"]),
    admin.from("loja_clientes").select("id", { count: "exact", head: true }).eq("portal_id", portalId),
    admin.from("loja_clientes").select("id", { count: "exact", head: true }).eq("portal_id", portalId).or("total.gt.0,ultima_compra.not.is.null"),
    // Os meses que cada relatório lido cobre, pelo que ele gravou (itens vendidos e compras de cliente), não pela pasta.
    admin.rpc("meses_por_relatorio", { p: portalId }),
  ]);
  const mesesDe = (arquivo: string, fonte: string) => ((mesesRel ?? []) as { arquivo: string; fonte: string; meses: string[] }[]).find((m) => m.arquivo === arquivo && m.fonte === fonte)?.meses ?? null;
  const conhecidos = new Set((arqs ?? []).map((a) => a.arquivo as string));
  // Vendas por produto lidas da pasta da semana ou do mês (gestao/<loja>/<AAAA-MM[-DD]>/…): o mês vem da pasta.
  const mesDaPasta = (a: string) => { const m = a.split("/")[3]?.match(/^(\d{4}-\d{2})/); return m ? [m[1]] : null; };
  // A leitura em partes (lista inteira relida em partes, "<original>__lista_parteNN"; arquivo grande cortado, "_parteNN")
  // é o MESMO relatório: conta uma vez, pelo arquivo original. Sem isso, 1 inventário virava "13 relatórios".
  const original = (a: string) => a.replace(/__lista(_parte\d+)?(\.[a-z0-9]+)$/i, "$2").replace(/_parte\d+(\.[a-z0-9]+)$/i, "$1");
  const vistosOrig = new Set<string>();
  const unicos = (lidos ?? []).filter((l) => {
    const o = original(l.arquivo as string);
    if (conhecidos.has(l.arquivo as string) || conhecidos.has(o) || vistosOrig.has(`${l.tipo}|${o}`)) return false;
    vistosOrig.add(`${l.tipo}|${o}`);
    return true;
  });
  const outrasVias: ArquivoLido[] = unicos.map((l) => ({
    arquivo: l.arquivo as string, insumo: l.tipo === "vendas_produtos" ? "vendas_produto" : l.tipo as string,
    meses: l.tipo === "vendas_produtos" ? (mesesDe(l.arquivo as string, "itens") ?? mesDaPasta(l.arquivo as string)) : null, tem_produto: l.tipo === "vendas_produtos" ? true : null, campos_ok: l.legivel === false ? null : true,
    legivel: l.legivel as boolean | null, cortado: false, motivo: (l.motivo as string | null) ?? null, duplicado_de: null, estado: "lido",
  }));
  // Relatório de vendas com a cliente (sem produto) cobre os meses das compras que trouxe: conta nas vendas de 12 meses.
  for (const m of ((mesesRel ?? []) as { arquivo: string; fonte: string; meses: string[] }[]).filter((x) => x.fonte === "compras" && !conhecidos.has(x.arquivo))) {
    outrasVias.push({ arquivo: m.arquivo, insumo: "vendas", meses: m.meses, tem_produto: false, campos_ok: true, legivel: true, cortado: false, motivo: null, duplicado_de: null, estado: "lido" });
  }
  if ((nClientesBase ?? 0) > 0 && ![...(arqs ?? []), ...outrasVias].some((a) => a.insumo === "clientes")) {
    outrasVias.push({ arquivo: `carteira/Carteira de clientes no Hub (${nClientes} clientes)`, insumo: "clientes", meses: null, tem_produto: null,
      campos_ok: true, legivel: true, cortado: false, motivo: null, duplicado_de: null, estado: "lido" });
  }
  const feitas = new Set((pers ?? []).filter((p) => p.concluida).map((p) => p.etapa as number));
  const resp = (etapa: number) => ((pers ?? []).find((p) => p.etapa === etapa)?.respostas ?? {}) as Record<string, unknown>;
  const tr = (prep?.transcricoes ?? {}) as Record<string, string>;
  // Mês com caixa lançado em pelo menos 20 dias conta como mês de vendas completo.
  const dias = new Map<string, number>();
  for (const c of caixa ?? []) { const m = String(c.dia).slice(0, 7); dias.set(m, (dias.get(m) ?? 0) + 1); }
  const FRENTE: Record<string, Insumo> = { crediario: "crediario", clientes: "clientes", estoque: "estoque", produtos: "vendas_produto" };
  const enviado = entrada?.dados_enviados_em ? String(entrada.dados_enviados_em).slice(0, 10) : null;
  const p = montarPainel({
    ate: mesFechado(enviado ?? hoje),
    arquivos: [...((arqs ?? []) as ArquivoLido[]), ...outrasVias],
    formulario: { faltam: Object.entries(ETAPAS).filter(([n]) => !feitas.has(Number(n))).map(([, t]) => t), enviado: !!enviado },
    transcricoes: { comercial: !!tr.comercial?.trim(), onboarding: !!tr.onboarding?.trim(), outras: !!tr.outras?.trim() },
    instagram: !!insta,
    mesesCaixa: [...dias].filter(([, n]) => n >= 20).map(([m]) => m),
    manual: {
      crediario: String(resp(8).receber_manual ?? "").trim() || undefined,
      estoque: resp(8).valor_estoque ? `R$ ${resp(8).valor_estoque} a preço de venda${resp(8).pecas_estoque ? `, ${resp(8).pecas_estoque} peças` : ""}` : undefined,
      vendas12m: String(resp(1).faturamento_12m ?? "").trim() || undefined,
    },
    naoSeAplica: (fontes ?? []).filter((f) => f.estado === "nao_se_aplica" && FRENTE[f.frente]).map((f) => FRENTE[f.frente]),
    classificacao: (cls ?? []) as Classificacao[],
  });
  const agora = new Date().toISOString();
  const completa_em = p.completa ? (prep?.base_completa_em ?? agora) : null;
  await admin.from("diagnostico_preparo").upsert({ portal_id: portalId, base: { ...p, em: agora }, base_completa_em: completa_em }, { onConflict: "portal_id" });
  return { ...p, em: agora, completa_em };
}

// ───── A jornada depois da liberação (Parte E) ─────
const dataDe = (prazo: string, hoje: Date) => {
  const m = prazo.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (!m) return null;
  const ano = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : hoje.getUTCFullYear();
  let d = new Date(Date.UTC(ano, Number(m[2]) - 1, Number(m[1])));
  if (!m[3] && d < hoje) d = new Date(Date.UTC(ano + 1, Number(m[2]) - 1, Number(m[1])));
  return d.toISOString().slice(0, 10);
};
const diaUtil = (de: Date, n: number) => { const d = new Date(de); let k = 0; while (k < n) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) k++; } return d.toISOString().slice(0, 10); };

async function jornada(admin: SupabaseClient, portalId: string) {
  const { data: liga } = await admin.from("hub_config").select("valor").eq("chave", "diagnostico_auto").maybeSingle();
  if (!(liga?.valor as { ligado?: boolean } | null)?.ligado) return { feito: false, motivo: "geração automática desligada" };
  const [{ data: prep }, { data: portal }, { data: claudia }] = await Promise.all([
    admin.from("diagnostico_preparo").select("guia, solucao, escolha, raiox").eq("portal_id", portalId).maybeSingle(),
    admin.from("portais").select("loja, responsavel").eq("id", portalId).single(),
    admin.from("perfis").select("id").eq("papel", "equipe").ilike("nome", "claudia%").limit(1).maybeSingle(),
  ]);
  const g = (prep?.guia ?? null) as { mapa?: { resultado?: { pilar?: string; meta?: string } }; missoes?: { itens?: { tipo: string; titulo: string; passos: string[]; responsavel: string; prazo: string }[] }; resumo?: { gargalo?: { tema?: string }; alavanca?: { tipo?: string } } } | null;
  const s = (prep?.solucao ?? null) as { missoes?: { tipo: string; titulo: string; passos: string[]; responsavel: string; prazo: string }[] } | null;
  const missoes = g?.missoes?.itens?.length ? g.missoes.itens : s?.missoes ?? [];
  const esc = (prep?.escolha ?? null) as { gargalo?: string; alavanca?: string } | null;
  const hoje = new Date();
  const semana = diaUtil(hoje, 5);
  const feitos: string[] = [];
  const novo = async (vinculo: string, x: Record<string, unknown>) => {
    const { count } = await admin.from("loja_combinados").select("id", { count: "exact", head: true }).eq("portal_id", portalId).eq("vinculo_origem", "diagnostico").eq("vinculo_id", `${portalId}:${vinculo}`);
    if (count) return;
    await admin.from("loja_combinados").insert({ portal_id: portalId, status: "aberto", origem: "diagnostico", criado_por: "Diagnóstico liberado", vinculo_origem: "diagnostico", vinculo_id: `${portalId}:${vinculo}`, ...x });
    feitos.push(String(x.texto));
  };
  // A tarefa dupla: trabalho da loja (gargalo + alavanca rápida) dentro da jornada; impacta = a Claudia acompanha na tela dela.
  const gargalo = esc?.gargalo || g?.resumo?.gargalo?.tema || "";
  const alavanca = esc?.alavanca || g?.resumo?.alavanca?.tipo || "";
  if (gargalo || alavanca) await novo("dupla", { texto: `Tarefa dupla do Diagnóstico: corrigir ${gargalo || "o gargalo"} + acelerar com ${alavanca || "a alavanca rápida"}`.slice(0, 300), quem: "loja", prazo: diaUtil(hoje, 20), impacta: true, link: "/painel" });
  // As 2 missões viram combinados com responsável e prazo.
  for (const [i, m] of missoes.slice(0, 2).entries()) {
    await novo(`missao${i}`, {
      texto: `${m.tipo === "correcao" ? "Missão de correção" : "Missão de aceleração"}: ${m.titulo}${m.responsavel ? ` (${m.responsavel})` : ""}`.slice(0, 300),
      quem: "loja", prazo: dataDe(m.prazo ?? "", hoje) ?? semana, impacta: true, link: "/painel",
    });
  }
  // A devolutiva sugerida na agenda da Claudia.
  const { count: jaTem } = await admin.from("equipe_lembretes").select("id", { count: "exact", head: true }).eq("portal_id", portalId).ilike("texto", "Marcar a devolutiva do Diagnóstico%");
  if (!jaTem) {
    await admin.from("equipe_lembretes").insert({ portal_id: portalId, texto: `Marcar a devolutiva do Diagnóstico com ${portal?.responsavel || portal?.loja || "a loja"} (sugestão: até ${diaUtil(hoje, 3).split("-").reverse().slice(0, 2).join("/")})`, quando: diaUtil(hoje, 1), responsavel: claudia?.id ?? null, criado_por: "Diagnóstico liberado", link: `/equipe/central/cliente?id=${portalId}` });
    feitos.push("Devolutiva na agenda da Claudia");
  }
  // O rascunho do Contrato de Foco (só nos campos vazios da ficha).
  const { data: chave } = await admin.from("chaves_internas").select("valor").eq("nome", "diagnostico").maybeSingle();
  if (chave?.valor) {
    const r = await fetch(`${URL}/functions/v1/diagnostico-contrato`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON}`, "x-hub-interno": chave.valor }, body: JSON.stringify({ portal_id: portalId, salvar: true }) }).catch(() => null);
    if (r?.ok) feitos.push("Rascunho do Contrato de Foco");
  }
  return { feito: true, feitos };
}

// ───── Entrada ─────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  const interno = req.headers.get("x-hub-interno");
  let liberado = false;
  if (interno) {
    const { data } = await admin.from("chaves_internas").select("valor").eq("nome", "diagnostico").maybeSingle();
    liberado = !!data?.valor && data.valor.length >= 32 && data.valor === interno;
  }
  if (!liberado) {
    const usuario = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: equipe } = await usuario.rpc("is_equipe");
    if (equipe !== true) return json({ erro: "Só a equipe vê o painel de base." }, 403);
  }
  const corpo = await req.json().catch(() => ({}));
  const { arquivo, portal_id, ler, jornada: jor } = corpo as { arquivo?: string; portal_id?: string; ler?: boolean; jornada?: boolean };

  if (arquivo && liberado) {
    const [portal, nome] = String(arquivo).split("/");
    if (!UUID.test(portal) || !nome || nome.startsWith("_")) return json({ erro: "arquivo inválido" }, 400);
    if (!CHAVE) return json({ erro: "Falta a chave do Claude no Supabase." }, 412);
    // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
    EdgeRuntime.waitUntil((async () => { await lerArquivo(admin, arquivo); await painel(admin, portal); })());
    return json({ ok: true }, 202);
  }
  if (!portal_id || !UUID.test(portal_id)) return json({ erro: "Informe a loja." }, 400);
  if (jor) {
    if (!liberado) return json({ erro: "só o banco chama" }, 403);
    return json(await jornada(admin, portal_id));
  }
  if (ler) {
    if (!CHAVE) return json({ erro: "Falta a chave do Claude no Supabase." }, 412);
    // Os arquivos da raiz da pasta que ainda não foram conferidos (ou deram erro): uns por vez, e chama de novo.
    const [{ data: lista }, { data: lidos }] = await Promise.all([
      admin.storage.from("relatorios").list(portal_id, { limit: 1000, sortBy: { column: "created_at", order: "asc" } }),
      admin.from("diagnostico_arquivos").select("arquivo, estado").eq("portal_id", portal_id),
    ]);
    const feitos = new Set((lidos ?? []).filter((l) => l.estado === "lido").map((l) => l.arquivo));
    const faltam = (lista ?? []).filter((x) => x.id && !x.name.startsWith("_")).map((x) => `${portal_id}/${x.name}`).filter((c) => !feitos.has(c));
    // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
    EdgeRuntime.waitUntil((async () => {
      const t0 = Date.now();
      let n = 0;
      for (const c of faltam) { if (Date.now() - t0 > 90_000) break; await lerArquivo(admin, c); n++; }
      await painel(admin, portal_id);
      if (n < faltam.length) {
        const { data: k } = await admin.from("chaves_internas").select("valor").eq("nome", "diagnostico").maybeSingle();
        if (k?.valor) await fetch(`${URL}/functions/v1/diagnostico-base`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON}`, "x-hub-interno": k.valor }, body: JSON.stringify({ portal_id, ler: true }) }).catch(() => null);
      }
    })());
    return json({ ok: true, faltam: faltam.length }, 202);
  }
  return json(await painel(admin, portal_id));
});
