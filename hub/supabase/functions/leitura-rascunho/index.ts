// O agente da leitura da semana: lê os números da loja (caixa, time, canais, meta, plano do mês, a leitura anterior e as respostas da loja),
// os relatórios (os da semana e o de vendas por produto mais recente, cada um com a data), o crediário e os posts, e monta a análise
// nos blocos do método com as ações e as perguntas de fechamento. Depois, a CONFERÊNCIA compara o texto com os dados de entrada:
// divergência segura a Leitura na fila de exceção com o motivo; o que passa publica sozinho na segunda de manhã (janela de veto da Camilla).
// Chamado pela equipe (um portal), ou pelo agendamento de domingo (uma chamada por loja com o caixa completo, com a chave x-aviso).
// teste: true devolve o resultado sem gravar nada; semana: "AAAA-MM-DD" (segunda) refaz uma semana passada; regra: outra chave do metodo.
// Sem a chave do Claude, monta o rascunho por regras (só com os números), que sempre fica retido.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { comLoja, registrarCusto } from "../_shared/custo.ts";
import { estoqueUnicoDe } from "../_shared/estoque-unico.ts";
import { chamarComPiloto, reserva } from "../_shared/modelo.ts";
// A loja da análise vai junto no registro de custo (regra 5).
const rascunho = (...a: Parameters<typeof rascunho_>) => comLoja(a[1], () => rascunho_(...a));

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const MODELO = "claude-opus-5-5";
/** Esforço da escrita: "low" (modo rápido) para loja com muito dado, que passaria do tempo da função. A conferência não muda. */
let ESFORCO_ESCRITA: "low" | "medium" = "medium";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-aviso",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const soma = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const segunda = (d: string) => { const x = new Date(`${d}T12:00:00Z`); return soma(d, -((x.getUTCDay() + 6) % 7)); };
/** A semana da leitura: no domingo (quando o agendamento roda) já é a semana que começa amanhã, lendo a que acabou de fechar. */
const refSemana = () => { const h = hoje(); return new Date(`${h}T12:00:00Z`).getUTCDay() === 0 ? soma(h, 1) : h; };
/** Dias de loja aberta (sem domingo) entre duas datas. */
function diasDeLoja(de: string, ate: string) {
  let n = 0;
  for (let d = de; d <= ate; d = soma(d, 1)) if (new Date(`${d}T12:00:00Z`).getUTCDay() !== 0) n++;
  return n;
}
const fimDoMes = (mes: string) => { const [a, m] = mes.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };

type Caixa = { dia: string; faturamento: number; vendas: number; pecas: number; vendedoras: { pessoa_id: string | null; nome: string; faturamento: number; vendas: number; pecas: number; dono?: boolean }[] | null; justificativa: string | null };
const BALDE = "relatorios";

/** O time na semana: cada vendedora com venda, vendas, peças, P.A. e ticket. */
function timeDa(l: Caixa[]) {
  const m = new Map<string, { nome: string; pessoa_id: string | null; faturamento: number; vendas: number; pecas: number; dias: number }>();
  for (const c of l) for (const v of c.vendedoras ?? []) {
    if (v.dono) continue; // dono vende, mas fica fora do time (conta só no total da loja)
    const k = v.pessoa_id ?? v.nome;
    const x = m.get(k) ?? { nome: v.nome, pessoa_id: v.pessoa_id ?? null, faturamento: 0, vendas: 0, pecas: 0, dias: 0 };
    x.faturamento += Number(v.faturamento) || 0; x.vendas += Number(v.vendas) || 0; x.pecas += Number(v.pecas) || 0; x.dias++;
    m.set(k, x);
  }
  return [...m.values()].map((x) => ({ ...x, faturamento: Math.round(x.faturamento), pa: x.vendas ? +(x.pecas / x.vendas).toFixed(2) : null, ticket: x.vendas ? Math.round(x.faturamento / x.vendas) : null }))
    .sort((a, b) => b.faturamento - a.faturamento);
}

const SLOT_TITULO: Record<string, string> = {
  estoque_linha: "estoque da semana", crediario_semana: "crediário da semana", lista_vendas: "vendas do mês (lista)", mais_vendidos: "mais vendidos do mês (vendas por produto)",
  vendas_cliente: "vendas por cliente", estoque_marca: "estoque por marca", contas_receber: "contas a receber",
};
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Estoque vigente (igual a estoqueVigente em lib/numeros-calculo.ts): só foto COMPLETA (relatório em partes ainda em
 *  leitura não entra pela metade); com várias lojas, soma a última foto completa de cada uma, com a base mais antiga. */
// deno-lint-ignore no-explicit-any
function estoqueVigenteDe(fotos: any[]) {
  const ult = new Map<string, Record<string, unknown>>();
  for (const f of fotos) { const k = String(f.loja ?? "").trim(); if (f.completa !== false && !ult.has(k)) ult.set(k, f); }
  const lista = [...ult.entries()].filter(([k]) => k || ult.size === 1).map(([, f]) => f);
  if (!lista.length) return null;
  const s = (c: string) => { const v = lista.map((f) => f[c]).filter((x) => x != null); return v.length ? v.reduce((t: number, x) => t + Number(x), 0) : null; };
  const emLeitura = fotos.filter((f) => f.completa === false && !fotos.some((g) => g.completa !== false && String(g.loja ?? "") === String(f.loja ?? "") && g.data >= f.data))
    .map((f) => `${f.loja ? `${f.loja}: ` : ""}relatório de ${f.data} em leitura, ${f.partes_lidas} de ${f.partes_total} partes`);
  return { data: lista.map((f) => String(f.data)).sort()[0], valor_custo: s("valor_custo"), valor_venda: s("valor_venda"), pecas: s("pecas"), produtos: s("produtos"),
    lojas: lista.map((f) => ({ loja: f.loja ?? "", data: f.data })), arquivo: lista.length === 1 ? lista[0].arquivo : null, em_leitura: emLeitura };
}

/** Parados por categoria: a MESMA conta das telas (parados() em lib/numeros-calculo.ts) sobre a mesma foto vigente:
 *  produto com estoque e sem venda na janela de vendas por produto que o Hub tem (até 60 dias), por categoria do cadastro,
 *  com o tempo parado (dias desde a última entrada). Lista abaixo de 98% das peças = análise parcial. */
// deno-lint-ignore no-explicit-any
async function paradosDaFoto(admin: SupabaseClient, portalId: string, fotos: any[], hojeRef: string) {
  const k = (f: { loja?: string | null }) => String(f.loja ?? "").trim();
  const chaves = [...new Set(fotos.map(k))];
  const usar = chaves.some((c) => c) ? chaves.filter((c) => c) : [""];
  const vig = usar.map((c) => fotos.filter((f) => k(f) === c && f.completa !== false && (f.valor_custo != null || f.valor_venda != null))
    .sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.criado_em ?? "").localeCompare(String(a.criado_em ?? "")))[0]).filter(Boolean);
  if (!vig.length) return null;
  const desde90 = soma(hojeRef, -90);
  const [{ data: pos }, { data: vend }] = await Promise.all([
    admin.from("loja_estoque_posicao").select("produto, codigo, quantidade, custo, venda, ultima_entrada, categoria").in("foto_id", vig.map((f) => f.id)).limit(20000),
    admin.from("loja_itens_vendidos").select("produto, codigo, quantidade, dia").eq("portal_id", portalId).gte("dia", desde90).lte("dia", hojeRef).limit(20000),
  ]);
  const vendidos = (vend ?? []) as { produto: string; codigo: string | null; quantidade: number; dia: string }[];
  if (!vendidos.length) return { sem_detalhe_de_vendas: true };
  const chave = (p: { produto: string; codigo: string | null }) => (p.codigo?.trim() || p.produto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim());
  const primeiro = vendidos.reduce((m, v) => (v.dia < m ? v.dia : m), vendidos[0].dia);
  const dias = Math.min(60, Math.max(1, Math.round((Date.parse(hojeRef) - Date.parse(primeiro)) / 86_400_000) + 1));
  const desde = soma(hojeRef, -dias);
  const venderam = new Set(vendidos.filter((v) => v.dia >= desde && Number(v.quantidade) > 0).map(chave));
  const posicao = (pos ?? []) as { produto: string; codigo: string | null; quantidade: number | null; custo: number | null; venda: number | null; ultima_entrada: string | null; categoria: string | null }[];
  const lista = posicao.filter((p) => (p.quantidade ?? 0) > 0 && !venderam.has(chave(p)));
  const pecasPos = posicao.reduce((t, p) => t + Math.max(0, Number(p.quantidade ?? 0)), 0);
  const pecasRel = vig.reduce((t, f) => t + Number(f.pecas ?? 0), 0);
  const cobertura = pecasRel > 0 ? Math.min(1, pecasPos / pecasRel) : 1;
  const grupos = new Map<string, { categoria: string; produtos: number; pecas: number; custo: number | null; venda: number | null; dias: number[] }>();
  for (const p of lista) {
    const cat = p.categoria?.trim() ? p.categoria.trim().toLowerCase().replace(/(^|\s)\p{L}/gu, (l) => l.toUpperCase()) : "Sem categoria";
    const g = grupos.get(cat) ?? { categoria: cat, produtos: 0, pecas: 0, custo: null, venda: null, dias: [] };
    const q = Math.max(0, Number(p.quantidade ?? 0));
    g.produtos += 1; g.pecas += q;
    if (p.custo != null) g.custo = (g.custo ?? 0) + q * Number(p.custo);
    if (p.venda != null) g.venda = (g.venda ?? 0) + q * Number(p.venda);
    if (p.ultima_entrada && /^\d{4}-\d{2}-\d{2}/.test(p.ultima_entrada)) g.dias.push(Math.max(0, Math.round((Date.parse(hojeRef) - Date.parse(p.ultima_entrada.slice(0, 10))) / 86_400_000)));
    grupos.set(cat, g);
  }
  const porCategoria = [...grupos.values()].map(({ dias: ds, ...g }) => ({ ...g, custo: g.custo != null ? Math.round(g.custo) : null, venda: g.venda != null ? Math.round(g.venda) : null, dias_parado: ds.length ? Math.round(ds.reduce((t, x) => t + x, 0) / ds.length) : null }))
    .sort((a, b) => (b.custo ?? b.venda ?? 0) - (a.custo ?? a.venda ?? 0));
  return { janela_de_vendas_em_dias: dias, analise_parcial: cobertura < 0.98 || dias < 60, cobertura_das_pecas: Math.round(cobertura * 100),
    produtos_parados: lista.length, por_categoria: porCategoria.slice(0, 12) };
}

/** Os relatórios para o agente ler, cada um com a data em que a loja mandou:
 *  os da semana (pasta da semana e do mês subidos na semana) e, quando a semana não trouxe, o MAIS RECENTE de vendas por produto,
 *  de estoque e de crediário (padrão novo: "pelo relatório de [data]…"). Nunca o arquivo do caixa (os números já vêm do caixa). */
async function arquivosDaSemana(admin: SupabaseClient, portalId: string, de: string, ate: string) {
  const blocos: unknown[] = []; const nomes: string[] = []; let bytes = 0;
  const { data: lojas } = await admin.storage.from(BALDE).list(`${portalId}/gestao`);
  // quando = a data do relatório (pasta do dia); subiu = quando a loja mandou. Relatório antigo mandado depois
  // (ex.: inventário de outubro subido em dezembro) nunca passa na frente do mais recente pela data do envio.
  type Arq = { caminho: string; slot: string; subiu: string; quando: string; daSemana: boolean };
  const todos: Arq[] = [];
  for (const l of (lojas ?? []).filter((x) => !x.id)) {
    const base = `${portalId}/gestao/${l.name}`;
    const { data: pastas } = await admin.storage.from(BALDE).list(base, { limit: 400 });
    for (const p of (pastas ?? []).filter((x) => !x.id)) {
      const dia = /^\d{4}-\d{2}-\d{2}$/.test(p.name) ? p.name : null;
      const mes = /^\d{4}-\d{2}$/.test(p.name) ? p.name : null;
      if (!dia && !mes) continue;
      // Nada que a loja mandou depois de a semana fechar (no teste de uma semana passada, o futuro não entra).
      if (dia && dia > ate) continue;
      if (mes && mes < soma(de, -400).slice(0, 7)) continue;
      const { data: fs } = await admin.storage.from(BALDE).list(`${base}/${p.name}`, { limit: 100 });
      for (const f of fs ?? []) {
        if (!f.id || f.name.startsWith("caixa_")) continue;
        const subiu = String(f.created_at ?? "").slice(0, 10);
        if (subiu > soma(ate, 1)) continue;
        const daSemana = dia ? dia >= soma(de, -1) : subiu >= de;
        todos.push({ caminho: `${base}/${p.name}/${f.name}`, slot: f.name.split("__")[0], subiu, quando: dia ?? subiu, daSemana });
      }
    }
  }
  // Regra única do estoque: o arquivo de estoque nunca vai para o modelo; entra o resumo calculado (estoque e parados).
  const { data: regra } = await admin.rpc("estoque_regra_vale", { p_portal: portalId });
  if (regra) todos.splice(0, todos.length, ...todos.filter((a) => !a.slot.startsWith("estoque_")));
  const escolhidos = todos.filter((a) => a.daSemana);
  // O mais recente de cada frente que a semana não trouxe.
  const grupos: string[][] = [["mais_vendidos", "lista_vendas"], ["estoque_linha", "estoque_marca"], ["crediario_semana", "contas_receber"]];
  for (const g of grupos) {
    if (escolhidos.some((a) => g.includes(a.slot))) continue;
    const ultimo = todos.filter((a) => g.includes(a.slot)).sort((x, y) => y.quando.localeCompare(x.quando) || y.subiu.localeCompare(x.subiu) || g.indexOf(x.slot) - g.indexOf(y.slot))[0];
    if (ultimo) escolhidos.push(ultimo);
  }
  // Primeiro vendas por produto, depois estoque e crediário.
  const ordem = (a: Arq) => grupos.findIndex((g) => g.includes(a.slot)) + 1 || 9;
  escolhidos.sort((x, y) => ordem(x) - ordem(y) || y.subiu.localeCompare(x.subiu));
  // Relatório grande que já virou dado (lido em partes, ou lido e pesado) não vai inteiro para o agente:
  // o número já chega organizado (estoque vigente, crediário, produtos) e o PDF gigante estoura o tempo.
  const { data: lidos } = await admin.from("loja_relatorios_lidos").select("arquivo, motivo, linhas").eq("portal_id", portalId);
  const lido = new Map((lidos ?? []).map((x) => [x.arquivo as string, x as { motivo: string | null; linhas: number | null }]));
  for (const a of escolhidos) {
    if (blocos.length >= 12 || bytes > 12 * 1024 * 1024) break;
    const info = lido.get(a.caminho);
    if (/_parte\d{2,}\.[a-z]+$/i.test(a.caminho)) continue;
    const nome = a.caminho.split("/").slice(-2).join("/"), baixo = nome.toLowerCase();
    const rotulo = `${SLOT_TITULO[a.slot] ?? a.slot}${a.quando !== a.subiu ? ` de ${dm(a.quando)}` : ""} · enviado em ${dm(a.subiu)}${a.daSemana ? "" : " (relatório anterior à semana: cite com a data, sem urgência emprestada)"}`;
    const jaLido = async () => {
      let produtos = "";
      if (a.slot === "mais_vendidos" || a.slot === "lista_vendas") {
        // Regra universal: mais vendidos por CATEGORIA (peças, desempate R$), nunca por produto.
        const { data: cat } = await admin.rpc("campeoes_por_categoria", { p_portal: portalId, p_de: soma(ate, -35), p_ate: ate, p_loja: "" });
        const cobre = !!cat && Number(cat.pecas_total) > 0 && ((cat.categorias ?? []) as { pecas: number }[]).reduce((t, x) => t + Number(x.pecas), 0) / Number(cat.pecas_total) >= 0.7;
        const top = cobre ? ((cat?.categorias ?? []) as { categoria: string; pecas: number; valor: number }[]).slice(0, 20) : [];
        if (top.length) produtos = `\nCategorias que mais venderam nos 35 dias até ${dm(ate)} (categoria · peças · R$): ${top.map((t) => `${t.categoria} · ${t.pecas} · ${Math.round(t.valor)}`).join("; ")}`;
      }
      blocos.push({ type: "text", text: `Relatório: ${rotulo}. Já foi lido pelo Hub (arquivo grande): use os números organizados (estoque vigente e crediário abaixo${produtos ? ", produtos aqui" : ""}) e cite este relatório com a data.${produtos}` });
      nomes.push(rotulo);
    };
    if (/^Grande demais|^corte:/.test(info?.motivo ?? "")) { await jaLido(); continue; }
    const { data: b } = await admin.storage.from(BALDE).download(a.caminho);
    if (!b || b.size > 8 * 1024 * 1024) continue;
    if (b.size > 400 * 1024 && (info?.linhas ?? 0) > 0) { await jaLido(); continue; }
    const buf = new Uint8Array(await b.arrayBuffer());
    const b64 = () => { let x = ""; for (let i = 0; i < buf.length; i += 0x8000) x += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(x); };
    if (baixo.endsWith(".pdf")) { blocos.push({ type: "text", text: `Relatório: ${rotulo}` }); blocos.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64() }, title: rotulo }); }
    else if (/\.(png|jpe?g|webp)$/.test(baixo)) { blocos.push({ type: "text", text: `Relatório (foto): ${rotulo}` }); blocos.push({ type: "image", source: { type: "base64", media_type: baixo.endsWith(".png") ? "image/png" : baixo.endsWith(".webp") ? "image/webp" : "image/jpeg", data: b64() } }); }
    else if (/\.(xlsx|xls|ods|csv)$/.test(baixo)) {
      const XLSX = await import("npm:xlsx@0.18.5");
      const wb = XLSX.read(buf, { type: "array" });
      blocos.push({ type: "text", text: `Relatório (planilha): ${rotulo}\n${wb.SheetNames.map((n: string) => `# ${n}\n${XLSX.utils.sheet_to_csv(wb.Sheets[n])}`).join("\n\n").slice(0, 40000)}` });
    } else continue;
    nomes.push(rotulo); bytes += b.size;
  }
  return { blocos, nomes };
}

/** O crediário (foto do contas a receber mais recente até o fim da semana) e os posts da semana (planejados × publicados). */
async function crediarioEConteudo(admin: SupabaseClient, portalId: string, de: string, ate: string) {
  const [{ data: cred }, { data: posts }] = await Promise.all([
    admin.from("loja_crediario_foto").select("data, a_receber, vencido_1_30, vencido_31_60, vencido_60, recebido_semana, atrasados").eq("portal_id", portalId).lte("data", soma(ate, 1)).order("data", { ascending: false }).limit(2),
    admin.from("loja_posts").select("data, formato, tema, status, views, alcance, comentarios, mensagens, vendas, envios, salvamentos").eq("portal_id", portalId).gte("data", de).lte("data", ate),
  ]);
  const c = (cred ?? []) as { data: string; a_receber: number | null; vencido_1_30: number | null; vencido_31_60: number | null; vencido_60: number | null; recebido_semana: number | null; atrasados: { nome: string; valor: number; dias: number }[] }[];
  const crediario = c.length ? c.map((x) => {
    const venc = [x.vencido_1_30, x.vencido_31_60, x.vencido_60].reduce<number>((t, v) => t + (Number(v) || 0), 0);
    return { data: x.data, a_receber: x.a_receber, vencido_1_30: x.vencido_1_30, vencido_31_60: x.vencido_31_60, vencido_mais_de_60: x.vencido_60, vencido_total: Math.round(venc),
      vencido_pct_do_a_receber: x.a_receber ? Math.round((venc / Number(x.a_receber)) * 100) : null, recebido_semana: x.recebido_semana,
      maiores_atrasos: (x.atrasados ?? []).slice().sort((a, b) => Number(b.valor) - Number(a.valor)).slice(0, 8).map((a) => ({ nome: a.nome, valor: a.valor, dias: a.dias })) };
  }) : null;
  const ps = (posts ?? []) as Record<string, unknown>[];
  const publicados = ps.filter((p) => p.status === "Publicado");
  const conteudo = ps.length ? {
    planejados: ps.length, publicados: publicados.length,
    // Contagem pronta por status (o agente errava ao contar sozinho): use estes números no texto.
    por_status: ps.reduce<Record<string, number>>((t, p) => { const k = String(p.status ?? "sem status"); t[k] = (t[k] ?? 0) + 1; return t; }, {}),
    posts: ps.map((p) => ({ dia: p.data, formato: p.formato, tema: p.tema, status: p.status, alcance: p.alcance ?? p.views ?? null, mensagens: p.mensagens ?? null, vendas: p.vendas ?? null })),
  } : null;
  // Estoque vigente: a foto do relatório de estoque mais recente (qualquer via: portal, rotina, Drive), até o fim da semana.
  // É a fonte única do número de estoque; o que a loja digitou nos Dados da loja nunca entra aqui.
  const { data: fotosE } = await admin.from("loja_estoque_foto").select("id, criado_em, loja, data, pecas, produtos, valor_custo, valor_venda, completa, partes_total, partes_lidas")
    .eq("portal_id", portalId).lte("data", soma(ate, 1)).order("data", { ascending: false }).limit(60);
  // REGRA GERAL: os produtos vendidos vêm do caixa diário (detalhe de produtos do fechamento). Com eles, mais vendidos,
  // produtos do período e estoque por marca estão atendidos: a Leitura usa esses números e nunca pede esses relatórios.
  // Só ranqueia com a maior parte das peças categorizada (mesmo piso da tela: 70%).
  const cobreCat = (c: { categorias?: { pecas: number }[]; pecas_total?: number } | null) => !!c && (c.pecas_total ?? 0) > 0 && (c.categorias ?? []).reduce((t, x) => t + Number(x.pecas), 0) / Number(c.pecas_total) >= 0.7;
  const { data: catC } = await admin.rpc("campeoes_por_categoria", { p_portal: portalId, p_de: `${ate.slice(0, 7)}-01`, p_ate: ate, p_loja: "" });
  const { data: itC } = await admin.from("loja_itens_vendidos").select("produto, quantidade, valor, vendedora, marca, dia")
    .eq("portal_id", portalId).gte("dia", `${ate.slice(0, 7)}-01`).lte("dia", ate).or("arquivo.like.%/caixa_%,arquivo.like.tela:%").limit(8000);
  let produtos_caixa: unknown = null;
  if (itC?.length) {
    const porVend = new Map<string, { pecas: number; valor: number }>(), porMarca = new Map<string, { pecas: number; valor: number }>();
    const add = (m: Map<string, { pecas: number; valor: number }>, k: string, q: number, v: number) => { const a = m.get(k) ?? { pecas: 0, valor: 0 }; a.pecas += q; a.valor += v; m.set(k, a); };
    for (const x of itC) {
      const q = Number(x.quantidade) || 0, v = Number(x.valor) || 0;
      if (x.vendedora) add(porVend, String(x.vendedora), q, v);
      if (x.marca) add(porMarca, String(x.marca), q, v);
    }
    const top = (m: Map<string, { pecas: number; valor: number }>, n: number) => [...m.entries()].sort((a, b) => b[1].valor - a[1].valor).slice(0, n).map(([k, a]) => ({ nome: k, pecas: a.pecas, valor: Math.round(a.valor) }));
    produtos_caixa = { periodo: `${ate.slice(0, 7)}-01 a ${ate}`, dias: new Set(itC.map((x) => x.dia)).size, mais_vendidos_por_categoria: cobreCat(catC) ? ((catC?.categorias ?? []) as unknown[]).slice(0, 20) : [], pecas_sem_categoria: catC?.sem_categoria?.pecas ?? 0, por_vendedora: top(porVend, 15), por_marca: top(porMarca, 15) };
  }
  // Mapa de fontes: o sistema da loja produz o detalhe de produto? Sem isso, é fonte parcial (nunca "faltou relatório").
  const { data: fp } = await admin.from("loja_fontes").select("estado").eq("portal_id", portalId).eq("frente", "produtos").maybeSingle();
  const produtos_fonte = (fp?.estado as string | undefined) ?? (produtos_caixa ? "automatico" : "parcial");
  // Fonte única do estoque (regra de 26/12/2026) só depois da ativação; antes, a foto que a loja já vê (o arquivo não vai para o modelo).
  const unico = await estoqueUnicoDe(admin, portalId, true);
  return { crediario, conteudo, estoque: unico ? unico.estoque : estoqueVigenteDe(fotosE ?? []), parados: unico ? unico.parados : await paradosDaFoto(admin, portalId, fotosE ?? [], ate), produtos_caixa, produtos_fonte };
}

/** As regras do caixa que a loja respondeu (como cada forma de pagamento ou lançamento do sistema dela conta). */
async function regrasDaLoja(admin: SupabaseClient, portalId: string) {
  const { data } = await admin.from("loja_regras_caixa").select("itens, confirmado_em").eq("portal_id", portalId).maybeSingle();
  const r = (v: string) => (v === "sim" ? "conta" : v === "nao" ? "não conta" : v === "diferenca" ? "só a diferença" : "sem resposta");
  const linhas = ((data?.itens ?? []) as { titulo: string; faturamento: string; recebido: string; nome: string; obs: string; naoUso?: boolean }[])
    .filter((i) => i.titulo && (i.naoUso || i.faturamento || i.recebido))
    .map((i) => i.naoUso ? `- ${i.titulo}: a loja não usa.` : `- ${i.titulo}${i.nome ? ` (no relatório: ${i.nome})` : ""}: faturamento ${r(i.faturamento)}; recebido do dia ${r(i.recebido)}${i.obs ? `. ${i.obs}` : ""}.`);
  if (!linhas.length) return "";
  return `Regras do caixa desta loja (${data?.confirmado_em ? "confirmadas pela loja" : "respondidas pela loja, ainda sem confirmar"}). Elas valem acima de qualquer regra geral:\n${linhas.join("\n")}`;
}

/** semanaFixa: refazer uma semana passada (teste): "hoje" vira o domingo antes dela. */
async function numeros(admin: SupabaseClient, portalId: string, semanaFixa?: string) {
  const esta = semanaFixa ?? segunda(refSemana()), h = semanaFixa ? soma(semanaFixa, -1) : hoje(), passada = soma(esta, -7), retrasada = soma(esta, -14), mes = h.slice(0, 7);
  const ini = [retrasada, `${mes}-01`].sort()[0];
  const [{ data: caixa }, { data: plano }, { data: anterior }, { data: informados }, { data: canais }, { data: cadastro }] = await Promise.all([
    admin.from("loja_caixa").select("dia, faturamento, vendas, pecas, vendedoras, justificativa").eq("portal_id", portalId).gte("dia", ini).lte("dia", fimDoMes(mes)),
    admin.from("loja_plano_mes").select("dados, status").eq("portal_id", portalId).eq("mes", mes).maybeSingle(),
    admin.from("loja_leituras").select("semana, texto, acoes, perguntas").eq("portal_id", portalId).eq("publicada", true).neq("tipo", "aviso").lt("semana", esta).order("semana", { ascending: false }).limit(1).maybeSingle(),
    admin.from("loja_numeros_semana").select("semana, faturamento, vendas, pecas, obs").eq("portal_id", portalId).gte("semana", retrasada),
    admin.from("loja_canais_registro").select("dia, canal, tipo, valor, pecas, minutos").eq("portal_id", portalId).gte("dia", retrasada).lt("dia", esta),
    admin.from("loja_equipe").select("id, nome, funcao, entrada, loja").eq("portal_id", portalId).eq("ativo", true),
  ]);
  const cx = (caixa ?? []) as Caixa[];
  const resumo = (de: string, ate: string) => {
    const l = cx.filter((c) => c.dia >= de && c.dia <= ate);
    // Loja que não lança o caixa no Hub: os números da semana que ela mandou.
    const inf = !l.length ? (informados ?? []).find((x) => x.semana === de) : null;
    if (inf) {
      const fat = Number(inf.faturamento), vendas = Number(inf.vendas), pecas = Number(inf.pecas);
      return { faturamento: Math.round(fat), vendas, pecas, ticket: vendas ? Math.round(fat / vendas) : null, pa: vendas ? +(pecas / vendas).toFixed(2) : null,
        dias_lancados: diasDeLoja(de, ate), dias_de_loja: diasDeLoja(de, ate), por_dia: [] as { dia: string; faturamento: number }[], por_vendedora: {} as Record<string, number>, informado_pela_loja: true, como_foi: inf.obs };
    }
    const fat = l.reduce((s, c) => s + Number(c.faturamento), 0), vendas = l.reduce((s, c) => s + Number(c.vendas), 0), pecas = l.reduce((s, c) => s + Number(c.pecas), 0);
    const porVendedora: Record<string, number> = {};
    l.forEach((c) => (c.vendedoras ?? []).filter((v) => !v.dono).forEach((v) => { porVendedora[v.nome] = (porVendedora[v.nome] ?? 0) + Number(v.faturamento); }));
    return { faturamento: Math.round(fat), vendas, pecas, ticket: vendas ? Math.round(fat / vendas) : null, pa: vendas ? +(pecas / vendas).toFixed(2) : null,
      dias_lancados: new Set(l.map((c) => c.dia)).size, dias_de_loja: diasDeLoja(de, ate),
      por_dia: l.map((c) => ({ dia: c.dia, faturamento: Math.round(Number(c.faturamento)), vendas: Number(c.vendas), pecas: Number(c.pecas) })), por_vendedora: porVendedora,
      time: timeDa(l),
      // Dias que a loja fechou com algo faltando ou que não bate, e o motivo que ela escreveu.
      fechados_com_motivo: l.filter((c) => c.justificativa?.trim()).map((c) => ({ dia: c.dia, motivo: c.justificativa as string })) };
  };
  // Vendas por canal (o link da equipe): cada lançamento é uma venda. Quanto cada canal vende, P.A., ticket e quanto rende por hora de trabalho.
  const porCanal = (de: string, ate: string) => {
    const rs = ((canais ?? []) as { dia: string; canal: string; tipo: string; valor: number; pecas: number; minutos: number }[]).filter((r) => r.dia >= de && r.dia <= ate);
    if (!rs.length) return null;
    const total = rs.filter((r) => r.tipo === "venda").reduce((t, r) => t + Number(r.valor), 0);
    return [...new Set(rs.map((r) => r.canal))].map((canal) => {
      const v = rs.filter((r) => r.canal === canal && r.tipo === "venda");
      const valor = v.reduce((t, r) => t + Number(r.valor), 0), pecas = v.reduce((t, r) => t + Number(r.pecas), 0);
      // Live e evento: o tempo é o da sessão, uma vez por dia (o maior lançado no dia), não o de cada venda.
      const tempos = rs.filter((r) => r.canal === canal && r.tipo === "tempo");
      const porDia = new Map<string, number>();
      for (const r of tempos) porDia.set(r.dia, Math.max(porDia.get(r.dia) ?? 0, Number(r.minutos)));
      const min = /\b(live|evento)\b/i.test(canal) ? [...porDia.values()].reduce((t, m) => t + m, 0) : tempos.reduce((t, r) => t + Number(r.minutos), 0);
      return { canal, vendas: v.length, faturamento: Math.round(valor), pct_da_venda_do_link: total ? Math.round((valor / total) * 100) : 0, pecas,
        pa: v.length ? +(pecas / v.length).toFixed(2) : null, ticket: v.length ? Math.round(valor / v.length) : null,
        horas_de_trabalho: +(min / 60).toFixed(1), vende_por_hora: min ? Math.round(valor / (min / 60)) : null };
    }).sort((a, b) => b.faturamento - a.faturamento);
  };
  const d = (plano?.dados ?? {}) as { canais?: { canal: string; faixas: { valor: number }[] }[]; metas?: Record<string, number>; base?: number; crescimento?: number; premiacao?: string; semanas?: { foco?: string }[]; acoes?: { titulo: string; inicio?: string }[]; datas?: { titulo: string; trabalhar: boolean }[] };
  // A meta do mês é a do Plano do mês, pela mesma regra de metaDoPlano (lib/plano-mes.ts): canal da loja → "Loja" →
  // soma das lojas → base +crescimento. Nunca outra conta.
  const metaDoPlano = (loja?: string) => {
    const doCanal = (n: string) => d.canais?.find((c) => c.canal === n)?.faixas?.[0]?.valor || 0;
    if (loja && doCanal(loja)) return doCanal(loja);
    if (doCanal("Loja")) return doCanal("Loja");
    const dasLojas = (d.canais ?? []).filter((c) => !["Loja", "Site", "Atacado"].includes(c.canal)).reduce((t, c) => t + (c.faixas?.[0]?.valor || 0), 0);
    if (dasLojas) return dasLojas;
    return d.base ? Math.round((d.base * (1 + (d.crescimento ?? 20) / 100)) / 100) * 100 : null;
  };
  const meta = metaDoPlano();
  // Meta de cada vendedora: a mesma regra das telas (metasDasVendedoras em lib/metas-vendedoras.ts: quemVende + o valor
  // gravado no plano). Dono, administrativo e financeiro ficam fora.
  const metasDasVendedoras = () => {
    const vende = (f: string | null) => /vend|consult|atend/i.test(f ?? "");
    const soDono = (f: string | null) => /dono|dona|propriet|s[óo]ci/i.test(f ?? "") && !vende(f);
    const todos = ((cadastro ?? []) as { id: string; nome: string; funcao: string | null; loja: string | null }[]);
    const combinadas = Object.entries(d.metas ?? {}).filter(([, v]) => Number(v) > 0).map(([id]) => id);
    let time = todos.filter((p) => !soDono(p.funcao) && (vende(p.funcao) || (combinadas.includes(p.id) && !/\badm|administrativ|financ/i.test(p.funcao ?? ""))));
    if (!time.length) time = todos.filter((p) => !(p.funcao ?? "").trim());
    // Meta individual (23/12/2026): só o valor gravado no plano para cada pessoa; sem valor, "sem meta no plano".
    return Object.fromEntries(time.map((p) => [p.nome, d.metas?.[p.id] != null ? Number(d.metas[p.id]) : "sem meta no plano"]));
  };
  const ontem = soma(h, -1);
  // Venda do mês: fonte única (venda_do_mes: caixa → relatório de vendas por produto → declarado), por loja quando há mais de uma.
  const vendaDoMes = async (loja = "") => {
    const { data } = await admin.rpc("venda_do_mes", { p_portal: portalId, p_mes: mes, p_loja: loja });
    return data as { valor: number; fonte: string; rotulo: string } | null;
  };
  const { data: pl } = await admin.from("portais").select("lojas").eq("id", portalId).maybeSingle();
  const lojas = ((pl?.lojas ?? []) as string[]);
  const [vendaEmpresa, ...vendasLojas] = await Promise.all([vendaDoMes(), ...(lojas.length > 1 ? lojas.map((l) => vendaDoMes(l)) : [])]);
  const noMesCaixa = resumo(`${mes}-01`, ontem);
  const noMes = noMesCaixa.faturamento > 0 || !vendaEmpresa || vendaEmpresa.fonte === "caixa" ? noMesCaixa
    : { ...noMesCaixa, faturamento: Math.round(Number(vendaEmpresa.valor)), fonte_da_venda: vendaEmpresa.rotulo };
  const porLoja = lojas.length > 1 ? lojas.map((l, i) => ({ loja: l, vendido_no_mes: Math.round(Number(vendasLojas[i]?.valor ?? 0)), fonte: vendasLojas[i]?.rotulo ?? "sem venda", meta_do_mes: metaDoPlano(l) })) : null;
  const ritmo = meta ? Math.round((meta / diasDeLoja(`${mes}-01`, fimDoMes(mes))) * diasDeLoja(`${mes}-01`, ontem)) : null;
  const semanaDoMes = Math.min(3, Math.floor((Number(h.slice(8)) - 1) / 7));
  return {
    hoje: h, semana_da_leitura: esta,
    semana_passada: { de: passada, ate: soma(esta, -1), ...resumo(passada, soma(esta, -1)) },
    semana_retrasada: { de: retrasada, ate: soma(passada, -1), ...resumo(retrasada, soma(passada, -1)) },
    mes_ate_ontem: { ...noMes, meta_do_mes: meta, deveria_ter_vendido_ate_ontem: ritmo },
    // Portal com mais de uma loja: cada loja com a venda do mês (fonte única) e a meta dela no plano.
    ...(porLoja ? { mes_por_loja: porLoja } : {}),
    plano_do_mes: plano ? { status: plano.status, metas_das_vendedoras_do_mes: metasDasVendedoras(), premiacao: d.premiacao ?? "", foco_desta_semana: d.semanas?.[semanaDoMes]?.foco ?? "", acoes: (d.acoes ?? []).map((a) => a.titulo), datas: (d.datas ?? []).filter((x) => x.trabalhar).map((x) => x.titulo) } : null,
    leitura_anterior: anterior ?? null,
    // Tempo de casa (decisão da Camilla, 18/12/2026): só conta para quem tem menos de 3 meses (novata). Acima disso, o agente nem recebe o número.
    equipe_tempo_de_casa: ((cadastro ?? []) as { nome: string; funcao: string | null; entrada: string | null }[]).map((p) => {
      const meses = p.entrada ? Math.max(0, Math.round((Date.parse(h) - Date.parse(p.entrada)) / (30.4 * 86_400_000) * 10) / 10) : null;
      const novata = meses !== null && meses < 3;
      return { nome: p.nome, funcao: p.funcao, novata, ...(novata ? { meses_de_casa: meses, entrou_em: p.entrada } : {}), ...(meses === null ? { sem_data_de_entrada: true } : {}) };
    }),
    canais_semana_passada: porCanal(passada, soma(esta, -1)),
    canais_semana_retrasada: porCanal(retrasada, soma(passada, -1)),
  };
}

const ESQUEMA = {
  type: "object", additionalProperties: false, required: ["resumo", "equipe", "produtos", "estoque_giro", "crediario", "conteudo", "canais", "acoes", "perguntas", "missao", "para_camilla"],
  properties: {
    resumo: { type: "string" }, equipe: { type: "string" }, produtos: { type: "string" }, estoque_giro: { type: "string" },
    crediario: { type: "string" }, conteudo: { type: "string" }, canais: { type: "string" },
    acoes: { type: "array", items: { type: "object", additionalProperties: false, required: ["pilar", "acao"], properties: { pilar: { type: "string" }, acao: { type: "string" } } } },
    // As perguntas de fechamento (2 ou 3), das anomalias reais da semana: a loja responde no Hub e a próxima Leitura abre por elas.
    perguntas: { type: "array", items: { type: "string" } },
    // A missão da semana do time (CRM), igual para todas, que sai da análise.
    missao: { type: "object", additionalProperties: false, required: ["foco", "criterio", "mensagem", "meta"],
      properties: { foco: { type: "string" }, criterio: { type: "string" }, mensagem: { type: "string" }, meta: { type: "integer" } } },
    para_camilla: { type: "string" },
  },
};
type Missao = { foco: string; criterio: string; mensagem: string; meta: number };
type Analise = { resumo: string; equipe: string; produtos: string; estoque_giro: string; crediario: string; conteudo: string; canais: string; acoes: { pilar: string; acao: string }[]; perguntas: string[]; missao?: Missao; para_camilla: string };
/** A análise em blocos vira o texto que a loja lê (um bloco por pilar), as ações e as perguntas de fechamento. */
const juntar = (a: Analise): Saida => ({
  texto: [a.resumo, a.equipe && `PERFORMANCE DA EQUIPE\n${a.equipe}`, a.produtos && `PERFORMANCE DE PRODUTOS\n${a.produtos}`,
    a.estoque_giro && `ESTOQUE X GIRO\n${a.estoque_giro}`, a.crediario && `CLIENTES / CREDIÁRIO\n${a.crediario}`, a.conteudo && `CONTEÚDO\n${a.conteudo}`,
    a.canais && `CANAIS DE VENDA\n${a.canais}`].filter((x) => x && x.trim()).join("\n\n"),
  acoes: a.acoes.map((x) => (x.pilar ? `${x.pilar}: ${x.acao}` : x.acao)),
  perguntas: (a.perguntas ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 3),
  para_camilla: a.para_camilla,
  missao: a.missao,
  blocos: a,
});

type Saida = { texto: string; acoes: string[]; perguntas: string[]; para_camilla: string; missao?: Missao; blocos?: Analise };
type Nums = Awaited<ReturnType<typeof numeros>>;
const reais = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;

/** Sem o Claude ligado: um rascunho por regras, só com os números. A Camilla ajusta e publica. */
function porRegras(nome: string, n: Nums, semGestao: boolean): Saida {
  const s = n.semana_passada, r = n.semana_retrasada, m = n.mes_ate_ontem;
  const poucos = s.dias_lancados < Math.ceil(s.dias_de_loja / 2);
  const frases: string[] = [];
  if (poucos) {
    frases.push(semGestao
      ? `${nome}, os números da semana passada ainda não chegaram, então ainda não dá para ler a semana com segurança.`
      : `${nome}, na semana passada só ${s.dias_lancados} de ${s.dias_de_loja} dias de caixa foram lançados no Hub, então ainda não dá para ler a semana com segurança.`);
    frases.push("Esta semana o foco é deixar os números em dia: é com eles que eu consigo te dizer exatamente onde agir.");
  } else {
    frases.push(`${nome}, na semana passada a loja vendeu ${reais(s.faturamento)} em ${s.vendas} vendas${s.ticket ? `, com ticket médio de ${reais(s.ticket)}` : ""}${s.pa ? ` e ${String(s.pa).replace(".", ",")} peças por venda` : ""}.`);
    if (r.faturamento > 0) {
      const v = Math.round(((s.faturamento - r.faturamento) / r.faturamento) * 100);
      frases.push(v >= 0 ? `Foi ${v}% a mais que a semana anterior.` : `Foi ${-v}% a menos que a semana anterior.`);
    }
    if (m.meta_do_mes && m.deveria_ter_vendido_ate_ontem && m.dias_lancados > 0) {
      const pct = Math.round((m.faturamento / m.deveria_ter_vendido_ate_ontem) * 100);
      frases.push(`No mês, você está em ${reais(m.faturamento)}: ${pct}% do que precisava ter vendido até ontem para bater a meta de ${reais(m.meta_do_mes)}.`);
    }
  }
  const acoes: string[] = [];
  if (poucos) acoes.push(semGestao
    ? "Mandar os números da semana no Início do Hub toda segunda até 12h (venda, número de vendas e peças)"
    : "Lançar o caixa todo dia até sábado (ou pedir à Camilla um acesso só do caixa para alguém da equipe lançar)");
  const naoFeita = (n.leitura_anterior?.acoes as { t: string; feita: boolean }[] | undefined)?.find((a) => !a.feita);
  if (naoFeita) acoes.push(`Retomar a ação da semana passada: ${naoFeita.t}`);
  const atras = m.meta_do_mes && m.deveria_ter_vendido_ate_ontem && m.dias_lancados > 0 && m.faturamento < m.deveria_ter_vendido_ate_ontem * 0.95;
  acoes.push(atras ? "Chamar 20 clientes da carteira no WhatsApp até quarta, com a ação do mês" : "Combinar com a equipe a meta desta semana e acompanhar todo fim de dia");
  if (n.plano_do_mes?.foco_desta_semana) acoes.push(`Foco da semana do seu plano: ${n.plano_do_mes.foco_desta_semana}`);
  acoes.push("Fazer a reunião de 15 minutos com a equipe na terça para combinar a semana");
  return { texto: frases.join(" "), acoes: acoes.slice(0, 3), perguntas: [], para_camilla: "Rascunho automático por regras (o agente com IA ainda não está ligado): confira os números, ajuste o tom e as ações." };
}

// ───── Conferência bloqueante (padrão novo, 18/12/2026) ─────
// Antes de qualquer publicação, o rascunho é conferido contra os dados de entrada. Divergência = a Leitura fica RETIDA
// (fila de exceção) com o motivo escrito; nada com divergência chega à loja.

type Divergencia = { tipo: string; trecho: string; motivo: string };
export type Conferencia = { ok: boolean; motivos: string[]; divergencias: Divergencia[]; em: string };

const valorBR = (t: string, mil?: string) => { const v = Number(t.replace(/\./g, "").replace(",", ".")); return mil ? v * 1000 : v; };
const perto = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.01);
const frases = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);

/** As checagens que não precisam de IA: rascunho não feito pelo agente, texto degenerado, meta e tempo de casa. */
function conferirRegras(out: Saida, nums: Nums, agente: boolean): Divergencia[] {
  const d: Divergencia[] = [];
  if (!agente) d.push({ tipo: "nao_terminado", trecho: "", motivo: "O agente não montou esta Leitura (rascunho por regras ou montado à mão): precisa do seu olho antes de sair." });
  const tudo = [out.texto, ...out.acoes, out.missao?.mensagem ?? ""].join("\n");
  // Texto degenerado: curto demais, sem ações, ou frase repetida.
  if (agente && out.texto.trim().length < 600) d.push({ tipo: "nao_terminado", trecho: out.texto.slice(0, 120), motivo: "O texto saiu curto demais para uma Leitura completa." });
  if (agente && out.acoes.length < 3) d.push({ tipo: "nao_terminado", trecho: "", motivo: `Só ${out.acoes.length} ações (o padrão é 4 a 5).` });
  const vistas = new Map<string, number>();
  for (const f of frases(out.texto)) { const k = f.toLowerCase().replace(/\s+/g, " "); if (k.length >= 30) vistas.set(k, (vistas.get(k) ?? 0) + 1); }
  const rep = [...vistas.entries()].filter(([, n]) => n > 1);
  if (rep.length) d.push({ tipo: "degenerado", trecho: rep[0][0].slice(0, 160), motivo: `Texto repetitivo: ${rep.length} frase(s) aparecem mais de uma vez.` });
  // Meta: só a oficial (mes_ate_ontem.meta_do_mes). Dois valores de "meta do mês/da loja" no mesmo texto ou valor diferente = bloqueio.
  const oficial = nums.mes_ate_ontem.meta_do_mes;
  const metasLoja = [...tudo.matchAll(/meta (?:do mês|da loja|de dezembro|de janeiro|mensal|do mes)[^.;\n]{0,25}?R\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?(\s?mil)?/gi)].map((m) => ({ v: valorBR(m[1], m[2]), t: m[0] }));
  const distintas = [...new Set(metasLoja.map((m) => Math.round(m.v)))];
  if (distintas.length > 1) d.push({ tipo: "meta", trecho: metasLoja.map((m) => m.t).join(" | "), motivo: `O texto traz ${distintas.length} metas do mês diferentes.` });
  if (oficial) for (const m of metasLoja) if (!perto(m.v, oficial)) { d.push({ tipo: "meta", trecho: m.t, motivo: `Meta citada (R$ ${Math.round(m.v).toLocaleString("pt-BR")}) diferente da oficial (R$ ${oficial.toLocaleString("pt-BR")}).` }); break; }
  // Plano × premiação: a premiação cita outra meta da loja.
  const prem = nums.plano_do_mes?.premiacao ?? "";
  if (oficial && prem) {
    // Degraus acima da meta (meta 2, supermeta, desafio) e o que falta não são outra meta oficial.
    const naPrem = [...prem.matchAll(/R\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?(\s?mil)?/gi)]
      .filter((m) => !/(meta\s*[2-9]|super\s?meta|desafio|falta[m]?|restam?)[^.;\n]{0,25}$/i.test(prem.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0)) && !/^[^.;\n]{0,25}\(?meta\s*[2-9]/i.test(prem.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 30)))
      .map((m) => valorBR(m[1], m[2])).filter((v) => v >= oficial * 0.5 && v <= oficial * 1.5);
    const fora = naPrem.find((v) => !perto(v, oficial));
    if (fora) d.push({ tipo: "meta", trecho: prem.slice(0, 160), motivo: `Meta do plano (R$ ${oficial.toLocaleString("pt-BR")}) diferente da premiação (R$ ${Math.round(fora).toLocaleString("pt-BR")}): acerte a oficial antes de publicar.` });
  }
  // Tempo de casa: só para quem tem menos de 3 meses, e com o número certo.
  const pessoas = nums.equipe_tempo_de_casa as { nome: string; novata: boolean; meses_de_casa?: number }[];
  // A pessoa do tempo de casa é a que aparece logo antes da expressão (não todo nome da mesma frase).
  const TEMPO = /(\d+(?:,\d)?\s*(?:mês|meses|semanas?)\s*de casa|de casa|na loja há|está há \d+|entrou (?:há|em)|há \d+ (?:mês|meses|semanas?)|recém-chegad[ao]|acabou de chegar|\(nova\)|\(novo\))/gi;
  const vistosTempo = new Set<string>();
  for (const f of frases(tudo)) {
    for (const m of f.matchAll(TEMPO)) {
      const ini = m.index ?? 0, janela = f.slice(Math.max(0, ini - 60), ini);
      let quem: { p: (typeof pessoas)[number]; pos: number } | null = null;
      for (const p of pessoas) {
        const primeiro = p.nome.split(" ")[0];
        if (primeiro.length < 3) continue;
        const re = new RegExp(`\\b${primeiro}\\b`, "gi");
        let pos = -1; for (const x of janela.matchAll(re)) pos = x.index ?? pos;
        if (pos >= 0 && (!quem || pos > quem.pos)) quem = { p, pos };
      }
      if (!quem) continue;
      const p = quem.p, trecho = f.slice(Math.max(0, ini - 60), ini + m[0].length + 20).trim();
      if (vistosTempo.has(p.nome)) continue;
      if (!p.novata) { vistosTempo.add(p.nome); d.push({ tipo: "tempo_de_casa", trecho, motivo: `Tempo de casa citado para ${p.nome}, que ${(p as { sem_data_de_entrada?: boolean }).sem_data_de_entrada ? "está sem data de entrada no cadastro" : "tem mais de 3 meses de loja"}.` }); continue; }
      const n = m[0].match(/(\d+(?:,\d)?)\s*(mês|meses)/i);
      if (n && p.meses_de_casa !== undefined && Math.abs(valorBR(n[1]) - p.meses_de_casa) > 1) { vistosTempo.add(p.nome); d.push({ tipo: "tempo_de_casa", trecho, motivo: `${p.nome} tem ${String(p.meses_de_casa).replace(".", ",")} meses de casa, não ${n[1]}.` }); }
    }
  }
  return d;
}

const ESQUEMA_CONF = {
  type: "object", additionalProperties: false, required: ["divergencias"],
  properties: { divergencias: { type: "array", items: { type: "object", additionalProperties: false, required: ["tipo", "trecho", "motivo"],
    properties: { tipo: { type: "string", enum: ["numero_orfao", "numero_divergente", "pessoa", "tempo_de_casa", "produto_sem_relatorio", "meta", "acao_pede_dado"] }, trecho: { type: "string" }, motivo: { type: "string" } } } } },
};

/** A conferência com IA: um segundo olhar, só para achar divergência entre o texto e os dados de entrada. */
async function conferirComAgente(out: Saida, nums: Nums, extras: { crediario: unknown; conteudo: unknown }, relatorios: string[], cadastro: string, contexto: string, conversas: string, regrasExtra: string): Promise<Divergencia[]> {
  const client = new Anthropic({ apiKey: CHAVE });
  const r = await chamarComPiloto({ analise: "leitura_semana_conferencia", etapa: "conferencia", padrao: MODELO, chamar: (modelo) => client.beta.messages.stream({
    model: modelo, max_tokens: 8000, ...reserva(modelo),
    output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA_CONF } },
    system: `Você é a CONFERÊNCIA da Leitura da semana da Loja Magnética. Você não reescreve nada: só aponta divergências entre o rascunho e os DADOS DE ENTRADA. Uma divergência segura a Leitura (não chega à loja), então aponte só o que é de fato erro, com o trecho exato.
Confira:
1. numero_orfao / numero_divergente: todo número do texto (R$, vendas, peças, P.A., ticket, %, dias, metas) tem que existir nos dados ou ser conta simples e correta com eles (soma, diferença, %, divisão; arredondamento de até 1% ou 1 unidade é aceito). Número que contradiz outro do mesmo texto também é divergência. Números de produtos, categorias, marcas e estoque só podem vir dos RELATÓRIOS LIDOS (você não vê os arquivos): se há relatório do tipo, aceite; se não há, é divergência.
2. pessoa / tempo_de_casa: nomes de pessoas do time só os do cadastro; tempo de casa só para quem tem novata=true, com o número certo; função e atribuição batendo com o cadastro.
3. produto_sem_relatorio: afirmação sobre produto, categoria, marca, tamanho ou "mais vendido" sem o relatório correspondente na lista (sem relatório o texto tem que dizer que não sabe).
4. meta: a meta do mês usada é a oficial (mes_ate_ontem.meta_do_mes); outra meta da loja no texto é divergência.
5. acao_pede_dado: ação da semana que pede envio de relatório, dado ou lançamento de caixa (isso é do alerta, não da Leitura).
NÃO é divergência: metas e quantidades que a Leitura PROPÕE nas ações e na missão (ex.: "chamar 15 clientes", "meta do time: 10 kits", "2 stories por dia"); datas e prazos da semana; números que estão no CONTEXTO DA LOJA (ficha, contrato, plano do mês, reuniões, combinados) ou no FALE COM A CAMILLA.
Não aponte estilo, tom, opinião ou escolha de ação. Se está tudo certo, devolva a lista vazia.${regrasExtra ? `\n\nRegras da Camilla para a conferência:\n${regrasExtra}` : ""}`,
    messages: [{ role: "user", content: [{ type: "text", text: [
      `DADOS DE ENTRADA (números, R$): ${JSON.stringify(nums)}`,
      `CRÉDITO E CONTEÚDO: ${JSON.stringify(extras)}`,
      `CADASTRO DO TIME: ${cadastro || "sem time cadastrado"}`,
      `RELATÓRIOS LIDOS (tipo e data): ${relatorios.length ? relatorios.join("; ") : "nenhum"}`,
      contexto ? `CONTEXTO DA LOJA:\n${contexto}` : "",
      conversas ? `FALE COM A CAMILLA:\n${conversas}` : "",
      `RASCUNHO\nTEXTO:\n${out.texto}\n\nAÇÕES:\n${out.acoes.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n\nPERGUNTAS:\n${out.perguntas.join("\n")}\n\nMISSÃO: ${JSON.stringify(out.missao ?? null)}`,
      "Responda só com o JSON.",
    ].filter(Boolean).join("\n\n") }] }],
  } as never).finalMessage() });
  await registrarCusto({ analise: "leitura_semana", etapa: "conferencia", modelo: r.model, uso: r.usage });
  const bloco = r.content.find((b) => b.type === "text");
  if (!bloco || bloco.type !== "text") throw new Error("a conferência não respondeu");
  return (JSON.parse(bloco.text) as { divergencias: Divergencia[] }).divergencias ?? [];
}

async function conferir(out: Saida, nums: Nums, agente: boolean, extras: { crediario: unknown; conteudo: unknown }, relatorios: string[], cadastro: string, contexto = "", conversas = "", regrasExtra = ""): Promise<Conferencia> {
  const div = conferirRegras(out, nums, agente);
  if (agente && CHAVE) {
    try { div.push(...await conferirComAgente(out, nums, extras, relatorios, cadastro, contexto, conversas, regrasExtra)); }
    catch (e) { div.push({ tipo: "conferencia", trecho: "", motivo: `A conferência automática não rodou (${(e as Error).message}): confira antes de publicar.` }); }
  }
  return { ok: !div.length, motivos: motivosDe(div), divergencias: div, em: new Date().toISOString() };
}
const NOME_DIV: Record<string, string> = { nao_terminado: "Não terminado", degenerado: "Texto degenerado", meta: "Meta", tempo_de_casa: "Tempo de casa", pessoa: "Pessoa", numero_orfao: "Número sem origem",
  numero_divergente: "Número divergente", produto_sem_relatorio: "Produto sem relatório", acao_pede_dado: "Ação pede dado", conferencia: "Conferência" };
const motivosDe = (div: Divergencia[]) => div.map((x) => `${NOME_DIV[x.tipo] ?? x.tipo}: ${x.motivo}${x.trecho ? ` («${x.trecho.slice(0, 140)}»)` : ""}`);

/** encaminhar: é o agendamento de domingo. A Leitura entra na janela de veto (publica segunda às 8h) ou fica retida com o motivo.
 *  teste: devolve o resultado sem gravar. semanaFixa: a segunda da Leitura (refazer uma semana passada). regra: outra chave do metodo. */
async function rascunho_(admin: SupabaseClient, portalId: string, o: { todas?: boolean; encaminhar?: boolean; teste?: boolean; semanaFixa?: string; regra?: string } = {}) {
  const semana = o.semanaFixa ?? segunda(refSemana());
  const { data: atual } = await admin.from("loja_leituras").select("id, publicada, pronta").eq("portal_id", portalId).eq("semana", semana).maybeSingle();
  if (!o.teste && atual?.publicada) return { portal_id: portalId, pulou: "já publicada" };
  // Montando todas de uma vez, não passa por cima da leitura que a equipe já revisou e encaminhou.
  if (!o.teste && o.todas && atual?.pronta) return { portal_id: portalId, pulou: "já encaminhada" };
  const [{ data: portal }, { data: mem }, { data: exemplos }, nums] = await Promise.all([
    admin.from("portais").select("loja, responsavel, tipo, menu_oculto").eq("id", portalId).single(),
    admin.from("metodo").select("dados").eq("chave", o.regra ?? "leitura_agente").single(),
    admin.from("leitura_exemplos").select("rascunho, final").order("created_at", { ascending: false }).limit(6),
    numeros(admin, portalId, o.semanaFixa),
  ]);
  const instrucoes = (mem?.dados as { instrucoes: string })?.instrucoes ?? "";
  const conversas = await faleComCamilla(admin, portalId);
  const contexto = await contextoDaLoja(admin, portalId, nums.hoje).catch(() => "");
  const regras = await regrasDaLoja(admin, portalId).catch(() => "");
  const extras = await crediarioEConteudo(admin, portalId, nums.semana_passada.de, nums.semana_passada.ate).catch(() => ({ crediario: null, conteudo: null }));
  const arquivos = CHAVE ? await arquivosDaSemana(admin, portalId, nums.semana_passada.de, nums.semana_passada.ate).catch(() => ({ blocos: [], nomes: [] })) : { blocos: [], nomes: [] };
  const out = CHAVE ? await comAgente(instrucoes, exemplos ?? [], portal, nums, conversas, arquivos, regras, contexto, extras) : porRegras(String(portal?.responsavel ?? "").split(" ")[0] || "Oi", nums, ((portal?.menu_oculto ?? []) as string[]).includes("gestao"));
  // A Camilla sempre vê os dias fechados com motivo antes de aprovar.
  const motivos = ((nums.semana_passada as { fechados_com_motivo?: { dia: string; motivo: string }[] }).fechados_com_motivo ?? [])
    .map((x) => `${x.dia.slice(8)}/${x.dia.slice(5, 7)}: ${x.motivo}`);
  if (motivos.length) out.para_camilla = [out.para_camilla, `Caixa fechado com motivo (${motivos.length} ${motivos.length === 1 ? "dia" : "dias"}): ${motivos.join(" · ")}`].filter(Boolean).join("\n");
  const cadastro = cadastroDe(nums);
  if (o.teste) {
    const conf = await conferir(out, nums, !!CHAVE, extras, arquivos.nomes, cadastro, contexto, conversas, await regrasDaConferencia(admin));
    return { portal_id: portalId, loja: portal?.loja, semana, teste: true, saida: out, conferencia: conf, relatorios: arquivos.nomes, extras };
  }
  const acoes = out.acoes.slice(0, 5).map((t) => ({ t, feita: false }));
  // A conferência roda numa segunda chamada (o tempo de uma chamada não dá para o agente e a conferência juntos nas lojas com muitos
  // relatórios). Até ela terminar, a Leitura fica RETIDA: se a conferência não rodar, nada chega à loja sem conferir.
  const regrasAntes = CHAVE ? conferirRegras(out, nums, true) : conferirRegras(out, nums, false);
  const linha = {
    tipo: "leitura", falta: null, texto: out.texto, acoes, perguntas: out.perguntas.map((p) => ({ p, r: "" })), vetada: false,
    retida: [EM_CONFERENCIA, ...motivosDe(regrasAntes)].join("\n"), conferencia: null,
    // Domingo: entra na janela de veto e publica na segunda às 8h (Recife), se passou na conferência.
    publicar_em: o.encaminhar ? `${semana}T11:00:00Z` : null,
    rascunho: { texto: out.texto, acoes: out.acoes.slice(0, 5), perguntas: out.perguntas, para_camilla: out.para_camilla, missao: out.missao ?? null, agente: !!CHAVE, relatorios: arquivos.nomes, numeros: nums },
    pronta: !!o.encaminhar, updated_at: new Date().toISOString(),
  };
  let id = atual?.id as string | undefined;
  if (id) await admin.from("loja_leituras").update(linha).eq("id", id);
  else { const { data: nova } = await admin.from("loja_leituras").insert({ ...linha, portal_id: portalId, semana, autor_nome: "", publicada: false }).select("id").single(); id = nova?.id; }
  if (id) await pedirConferencia(admin, id);
  return { portal_id: portalId, ok: true, agente: !!CHAVE, conferencia: "pedida" };
}

const EM_CONFERENCIA = "Em conferência: a conferência automática ainda não terminou (ou não rodou). Monte de novo ou confira à mão antes de liberar.";
const cadastroDe = (nums: Nums) => (nums.equipe_tempo_de_casa as { nome: string; funcao: string | null }[]).map((p) => `${p.nome} (${p.funcao ?? "sem função"})`).join(", ");
/** Regras extras da conferência que a Camilla pode ajustar sem mexer no código (metodo.leitura_conferencia.instrucoes). */
async function regrasDaConferencia(admin: SupabaseClient) {
  const { data: rc } = await admin.from("metodo").select("dados").eq("chave", "leitura_conferencia").maybeSingle();
  return String((rc?.dados as { instrucoes?: string } | null)?.instrucoes ?? "");
}

/** Dispara a conferência numa chamada nova da própria função (com a chave do agendamento). */
async function pedirConferencia(admin: SupabaseClient, id: string) {
  const { data: cfg } = await admin.rpc("push_config");
  if (!cfg?.aviso_chave) return;
  const pedido = fetch(`${URL}/functions/v1/leitura-rascunho`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${ANON}`, "x-aviso": cfg.aviso_chave }, body: JSON.stringify({ conferir: id }),
  }).then((r) => r.text()).catch((e) => console.error("conferência não pedida", id, (e as Error).message));
  // Espera só o aceite (202): a conferência roda na outra chamada.
  await Promise.race([pedido, new Promise((r) => setTimeout(r, 8000))]);
}

/** A conferência de uma Leitura já gravada: refaz o contexto a partir do que o agente leu e grava o resultado. */
async function conferirLinha(admin: SupabaseClient, id: string) {
  const { data: l } = await admin.from("loja_leituras").select("id, portal_id, publicada, tipo, texto, acoes, perguntas, rascunho").eq("id", id).maybeSingle();
  if (!l || l.publicada || l.tipo === "aviso" || !l.rascunho) return { pulou: true };
  const r = l.rascunho as { numeros: Nums; relatorios?: string[]; missao?: Missao | null; para_camilla?: string; agente?: boolean };
  const nums = r.numeros;
  const out: Saida = { texto: String(l.texto ?? ""), acoes: ((l.acoes ?? []) as { t: string }[]).map((a) => a.t), perguntas: ((l.perguntas ?? []) as { p: string }[]).map((p) => p.p),
    para_camilla: r.para_camilla ?? "", missao: r.missao ?? undefined };
  const [extras, contexto, conversas, regrasExtra] = await Promise.all([
    crediarioEConteudo(admin, l.portal_id, nums.semana_passada.de, nums.semana_passada.ate).catch(() => ({ crediario: null, conteudo: null })),
    contextoDaLoja(admin, l.portal_id, nums.hoje).catch(() => ""),
    faleComCamilla(admin, l.portal_id).catch(() => ""),
    regrasDaConferencia(admin),
  ]);
  const conf = await comLoja(l.portal_id, () => conferir(out, nums, !!r.agente && !!CHAVE, extras, r.relatorios ?? [], cadastroDe(nums), contexto, conversas, regrasExtra));
  // Só grava se ninguém mexeu no texto enquanto conferia.
  await admin.from("loja_leituras").update({ retida: conf.ok ? null : conf.motivos.join("\n"), conferencia: conf, updated_at: new Date().toISOString() })
    .eq("id", id).eq("publicada", false).eq("texto", l.texto);
  return { ok: conf.ok };
}

type LinhaTime = { nome: string; funil: { atendimentos: number; vendas: number; conversao: number | null; motivo: string | null };
  mensagens: Record<string, { para_chamar: number; chamadas: number; compras: number }>; missao: { enviadas: number; respostas: number; vendas: number } | null };
/** O time na Área da equipe (Lista da vez, mensagem × compra em 7 dias, carteira): o bloco de equipe da leitura usa estes números.
 *  Quem ficou zerada na carteira é citada pelo nome (Parte C da especificação de 18/12/2026). */
async function timeNaLista(admin: SupabaseClient, portalId: string, de: string, ate: string) {
  const { data, error } = await admin.rpc("equipe_leitura", { p_portal: portalId, p_de: de, p_ate: ate, p_loja: null });
  if (error || !Array.isArray(data) || !data.length) return "";
  const l = data as LinhaTime[];
  const soma3 = (v: LinhaTime, k: "para_chamar" | "chamadas" | "compras") => Object.values(v.mensagens ?? {}).reduce((a, m) => a + (Number(m[k]) || 0), 0);
  const linhas = l.map((v) => {
    const f = v.funil, pc = soma3(v, "para_chamar"), ch = soma3(v, "chamadas"), co = soma3(v, "compras");
    return `${v.nome}: lista da vez ${f.atendimentos} atendimentos → ${f.vendas} vendas${f.conversao != null ? ` (${f.conversao}%)` : ""}${f.motivo ? `, motivo que mais aparece: ${f.motivo}` : ""}; `
      + `carteira ${pc} para chamar × ${ch} chamadas × ${co} compras em até 7 dias`
      + `${v.mensagens?.aniversario?.para_chamar ? `; aniversariantes ${v.mensagens.aniversario.chamadas}/${v.mensagens.aniversario.para_chamar}` : ""}`
      + `${v.mensagens?.resgate?.para_chamar ? `; sumidas acionadas ${v.mensagens.resgate.chamadas}/${v.mensagens.resgate.para_chamar}` : ""}`
      + `${v.missao ? `; missão da semana ${v.missao.enviadas} enviadas, ${v.missao.respostas} respostas, ${v.missao.vendas} vendas` : ""}`;
  });
  const zeradas = l.filter((v) => soma3(v, "para_chamar") > 0 && soma3(v, "chamadas") === 0).map((v) => v.nome);
  return `TIME NA ÁREA DA EQUIPE (${dm(de)} a ${dm(ate)}; compras = cliente chamada que comprou em até 7 dias):\n${linhas.join("\n")}`
    + `${zeradas.length ? `\nCarteira zerada (tinha cliente para chamar e não chamou ninguém): ${zeradas.join(", ")}. Cite pelo nome no bloco de equipe.` : ""}`
    + `\nNo bloco de equipe, use estes números (funil, mensagem × compra, carteira) junto com as vendas de cada uma.`;
}

/** Quem a loja é, além dos números: time (ou a falta dele), foco do Diagnóstico, plano da semana, reuniões e combinados abertos.
 *  Sem isso o agente manda "reúna o time" para quem vende sozinha (MILA, 14/12/2026). */
async function contextoDaLoja(admin: SupabaseClient, portalId: string, h = hoje()) {
  const desde = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: p }, { data: ficha }, { data: equipe }, { data: plano }, { data: reunioes }, { data: combinados }] = await Promise.all([
    admin.from("portais").select("responsavel, sem_equipe").eq("id", portalId).single(),
    admin.from("fichas").select("foco_curto, resultado_n1, indicador, fundamentos_trabalhando, condicao_especial, observacoes").eq("portal_id", portalId).maybeSingle(),
    admin.from("loja_equipe").select("nome, funcao").eq("portal_id", portalId).eq("ativo", true),
    admin.from("loja_plano_mes").select("dados, status").eq("portal_id", portalId).eq("mes", h.slice(0, 7)).maybeSingle(),
    admin.from("reunioes_gravadas").select("data, titulo, resumo_loja, interno").eq("portal_id", portalId).eq("status", "aprovada").gte("data", desde).order("data", { ascending: false }).limit(3),
    admin.from("loja_combinados").select("texto, quem, prazo").eq("portal_id", portalId).eq("status", "aberto").order("prazo", { ascending: true, nullsFirst: false }).limit(15),
  ]);
  // Plano Mensal: marcos e tarefas do mês pelas 4 frentes são a régua da leitura.
  const { data: itensMes } = await admin.from("plano_mensal_itens").select("id, origem, frente, tipo, texto, responsavel, prazo, status")
    .eq("portal_id", portalId).eq("mes", h.slice(0, 7)).in("status", ["aberto", "feito"]).order("prazo", { ascending: true, nullsFirst: false }).limit(40);
  const pessoas = ((equipe ?? []) as { nome: string; funcao: string | null }[]);
  const semTime = !!p?.sem_equipe;
  const partes: string[] = [];
  partes.push(semTime
    ? `TIME: a loja NÃO tem time de vendas. Quem vende é a própria dona (${p?.responsavel ?? "a lojista"}). Pessoas cadastradas: ${pessoas.map((x) => `${x.nome} (${x.funcao ?? "sem função"})`).join(", ") || "nenhuma"}. Nunca sugira reunião com o time, conversa com vendedora, escala, missão do time ou comparação entre vendedoras. Escreva as ações para ela fazer, no tempo de quem atende, compra e posta sozinha. Quem só cuida de conteúdo ou marketing entra só nas ações de conteúdo.`
    : `TIME: ${pessoas.map((x) => `${x.nome} (${x.funcao ?? "sem função"})`).join(", ")}. Use só essas pessoas, com essas funções.`);
  if (!semTime) { const t = await timeNaLista(admin, portalId, soma(h, -6), h).catch(() => ""); if (t) partes.push(t); }
  if (ficha?.foco_curto || ficha?.resultado_n1) partes.push(`FOCO DO DIAGNÓSTICO (o contrato da loja; a leitura sempre puxa para ele): ${[ficha.foco_curto, ficha.resultado_n1, ficha.indicador ? `indicador ${ficha.indicador}` : "", (ficha.fundamentos_trabalhando ?? []).length ? `fundamentos que estamos trabalhando: ${(ficha.fundamentos_trabalhando as string[]).join(", ")}` : ""].filter(Boolean).join(" · ")}`);
  if (ficha?.condicao_especial) partes.push(`Condição especial da loja: ${ficha.condicao_especial}`);
  const d = (plano?.dados ?? {}) as { obs?: string; campanha?: string; semanas?: { foco?: string; conteudo?: string; exposicao?: string }[] };
  const semanaDoMes = Math.min(4, Math.floor((Number(h.slice(8)) - 1) / 7));
  const sem = d.semanas?.[semanaDoMes];
  if (plano) partes.push(`PLANO DO MÊS (${plano.status === "ok" ? "aprovado" : "ainda em rascunho"}): ${[d.campanha ? `campanha: ${d.campanha}` : "", d.obs ? `por que o plano é assim: ${d.obs}` : "", sem ? `esta semana: ${[sem.foco, sem.conteudo ? `conteúdo: ${sem.conteudo}` : "", sem.exposicao ? `exposição: ${sem.exposicao}` : ""].filter(Boolean).join(" | ")}` : ""].filter(Boolean).join("\n")}. As ações da leitura seguem este plano: não invente campanha nem ação que contradiga o plano.`);
  const its = (itensMes ?? []) as { id: string; origem: string | null; frente: string | null; tipo: string; texto: string; responsavel: string | null; prazo: string | null; status: string }[];
  // Execução de cada ação da semana do plano (posts ligados, loja_posts.plano_item_id): publicado = feito. Número pronto,
  // o agente não conta sozinho; o item só está FEITO com todos os posts publicados.
  const ids = its.filter((i) => i.origem === "semana").map((i) => i.id);
  const { data: postsAcoes } = ids.length ? await admin.from("loja_posts").select("plano_item_id, status").in("plano_item_id", ids) : { data: [] };
  const exec = (id: string) => { const ps = ((postsAcoes ?? []) as { plano_item_id: string; status: string | null }[]).filter((x) => x.plano_item_id === id); return ps.length ? ` · posts: ${ps.filter((x) => x.status === "Publicado").length} de ${ps.length} publicados` : ""; };
  if (its.length) partes.push(`PLANO MENSAL (marcos e tarefas do mês, pelas 4 frentes; é a régua da leitura: diga o que andou e o que está atrasado em relação a ele, e não crie ação que contradiga ou repita o plano; nas ações da semana, use o número de posts publicados que vem pronto):\n${its.map((i) => `${i.frente ?? "sem frente"} · ${i.tipo} · ${i.status === "feito" ? "FEITO" : `aberto${i.prazo ? `, prazo ${i.prazo}${i.prazo < h ? " (ATRASADO)" : ""}` : ""}`}${i.responsavel ? ` · ${i.responsavel}` : ""} · ${i.texto}${exec(i.id)}`).join("\n")}`);
  const rs = (reunioes ?? []) as { data: string; titulo: string; resumo_loja: string | null; interno: string | null }[];
  if (rs.length) partes.push(`REUNIÕES RECENTES (o que já foi dito à loja; não repita como novidade, cobre o que ficou combinado):\n${rs.map((r) => `${r.data} · ${r.titulo}\n${(r.resumo_loja ?? "").slice(0, 1500)}${r.interno ? `\nSó para a equipe (use para entender a loja, nunca cite no texto): ${r.interno.slice(0, 600)}` : ""}`).join("\n\n")}`);
  const cs = (combinados ?? []) as { texto: string; quem: string; prazo: string | null }[];
  if (cs.length) partes.push(`COMBINADOS EM ABERTO (quem · prazo · o quê). Não crie ação repetida; se um combinado que vira resultado está atrasado, ele pode virar a ação da semana com o prazo novo:\n${cs.map((c) => `${c.quem} · ${c.prazo ?? "sem prazo"} · ${c.texto}`).join("\n")}`);
  return partes.join("\n\n");
}

/** O Fale com a Camilla da loja nas últimas 2 semanas: o que a loja contou, pediu ou combinou. */
async function faleComCamilla(admin: SupabaseClient, portalId: string) {
  const desde = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [{ data: pedidos }, { data: respostas }] = await Promise.all([
    admin.from("solicitacoes").select("created_at, autor_nome, texto, transcricao").eq("portal_id", portalId).gte("created_at", desde),
    admin.from("solicitacao_respostas").select("created_at, autor_nome, equipe, texto, transcricao, automatica").eq("portal_id", portalId).gte("created_at", desde),
  ]);
  const linhas = [
    ...(pedidos ?? []).map((x) => ({ em: x.created_at as string, quem: `${x.autor_nome ?? "Loja"} (loja)`, t: String(x.texto || x.transcricao || "") })),
    ...(respostas ?? []).filter((x) => !x.automatica).map((x) => ({ em: x.created_at as string, quem: x.equipe ? `${x.autor_nome ?? "Equipe"} (equipe)` : `${x.autor_nome ?? "Loja"} (loja)`, t: String(x.texto || x.transcricao || "") })),
  ].filter((x) => x.t.trim()).sort((a, b) => a.em.localeCompare(b.em));
  return linhas.map((x) => `${x.em.slice(8, 10)}/${x.em.slice(5, 7)} · ${x.quem}: ${x.t.replace(/\s+/g, " ").slice(0, 400)}`).join("\n").slice(-8000);
}

async function comAgente(instrucoes: string, exemplos: { rascunho: unknown; final: unknown }[], portal: { loja?: string; responsavel?: string; tipo?: string } | null, nums: Nums, conversas = "", arquivos: { blocos: unknown[]; nomes: string[] } = { blocos: [], nomes: [] }, regras = "", contexto = "", extras: { crediario: unknown; conteudo: unknown } = { crediario: null, conteudo: null }): Promise<Saida> {
  const client = new Anthropic({ apiKey: CHAVE });
  const r = await client.beta.messages.stream({
    model: MODELO, max_tokens: 32000,
    betas: ["server-side-fallback-2026-07-01"],
    // @ts-ignore: fallbacks "default" ainda pode não estar no tipo do SDK
    fallbacks: "default",
    output_config: { effort: ESFORCO_ESCRITA, format: { type: "json_schema", schema: ESQUEMA } },
    system: instrucoes,
    messages: [{ role: "user", content: [...arquivos.blocos, { type: "text", text: [
      arquivos.nomes.length
        ? `Acima estão os relatórios da loja, cada um com a data em que ela mandou (${arquivos.nomes.join("; ")}). Leia todos: é deles que saem as categorias que mais venderam (sempre por categoria, em peças e R$; nunca um produto isolado como campeão), as marcas, os tamanhos, o estoque e o crediário. Use só o que está escrito neles e cite sempre a data ("pelo relatório de DD/MM…"). Relatório anterior à semana vale como base, sem urgência emprestada.`
        : (extras as { produtos_caixa?: unknown }).produtos_caixa
          ? "A loja não mandou arquivo de relatório, mas os produtos vendidos vieram pelo caixa (abaixo): use-os no bloco de produtos. Nos blocos de estoque e crediário sem dado, diga em uma frase que não veio. Não coloque o pedido de relatório nas ações."
          : (extras as { produtos_fonte?: string }).produtos_fonte !== "automatico"
            ? "O sistema desta loja não traz o detalhe de cada produto (fonte parcial pelo mapa de fontes): no bloco de produtos, leia o que o caixa traz (faturamento, vendas, peças, P.A., ticket, formas de pagamento e vendedoras), sem nomear produto, e NUNCA diga que falta relatório de produtos nem peça esse relatório. Nos blocos de estoque e crediário sem dado, diga em uma frase que não veio. Não coloque pedido de relatório nas ações."
            : "A loja não mandou nenhum relatório (vendas por produto, estoque ou crediário): nos blocos de produtos, estoque e crediário, diga em uma frase que ele não veio e o que dá para ler pelo caixa, sem nomear produto. Não coloque o pedido do relatório nas ações.",
      (extras as { produtos_caixa?: unknown }).produtos_caixa ? `PRODUTOS VENDIDOS DO CAIXA (detalhe de produtos do Fechamento, do começo do mês até o fim da semana; é a fonte dos mais vendidos, das marcas e da venda por vendedora): ${JSON.stringify((extras as { produtos_caixa?: unknown }).produtos_caixa)}. REGRA UNIVERSAL DOS MAIS VENDIDOS: fale dos mais vendidos SEMPRE por categoria (use mais_vendidos_por_categoria, na ordem: peças, desempate pelo valor), com os dois números ("Biquínis — 48 peças · R$ 9.600"), e diga que a análise é de números de peças por categoria. NUNCA ranqueie nem destaque um produto, código ou peça isolada como campeão (multimarca não compra profundidade de grade). Se a lista por categoria vier vazia, diga que os produtos vendidos ainda não têm categoria no relatório da loja e não nomeie produto campeão. Com estes dados, NUNCA diga que falta o relatório de vendas por produto, mais vendidos, lista de vendas ou estoque por marca, e nunca peça esses relatórios: eles já vieram pelo caixa.` : "",
      extras.crediario ? `CREDIÁRIO (foto do contas a receber, a mais recente primeiro; cite a data): ${JSON.stringify(extras.crediario)}` : "Sem foto do crediário no Hub: se nenhum relatório de crediário veio acima, o bloco crediario é uma frase dizendo que não veio (ou vazio, se a loja não vende a prazo).",
      (extras as { estoque?: unknown }).estoque ? `ESTOQUE VIGENTE (foto do relatório de estoque mais recente; é a fonte do número de estoque; cite a data): ${JSON.stringify((extras as { estoque?: unknown }).estoque)}` : "",
      (extras as { parados?: { por_categoria?: unknown[] } | null }).parados?.por_categoria?.length ? `PARADOS POR CATEGORIA (a mesma conta das telas de Estoque, Início e Plano do mês, sobre a mesma foto; use estes números no bloco estoque_giro, por categoria e com o tempo parado; com analise_parcial true, diga "Análise parcial" e a cobertura): ${JSON.stringify((extras as { parados?: unknown }).parados)}` : "",
      extras.conteudo ? `POSTS DA SEMANA (planejados no Hub e status; Publicado = foi ao ar; para quantos estão em cada status, use por_status, não conte à mão): ${JSON.stringify(extras.conteudo)}` : "Nenhum post planejado no Hub para a semana: no bloco conteudo, diga isso em uma frase e ligue com a sequência de conteúdo do foco.",
      (nums.leitura_anterior as { perguntas?: { p: string; r: string }[] } | null)?.perguntas?.some((x) => x.r?.trim())
        ? `RESPOSTAS DA LOJA às perguntas da Leitura anterior (abra o resumo por elas): ${JSON.stringify((nums.leitura_anterior as { perguntas: { p: string; r: string }[] }).perguntas.filter((x) => x.r?.trim()))}`
        : "A loja não respondeu perguntas na Leitura anterior (ou não havia perguntas).",
      regras
        ? `${regras}\nUse essas regras para ler os relatórios e o caixa (o que é venda do dia e o que é só recebimento).`
        : "A loja ainda não respondeu as Regras do caixa no Hub. Se a diferença entre venda e recebido parecer vir de vale-presente, crédito da cliente, consórcio ou troca, diga isso em para_camilla e não trate como erro da loja.",
      exemplos.length ? `Exemplos de tom (rascunho do agente → versão final da Camilla; a estrutura agora é a dos pilares, use os exemplos só para o tom):\n${exemplos.map((e) => `RASCUNHO: ${JSON.stringify(e.rascunho)}\nFINAL: ${JSON.stringify(e.final)}`).join("\n\n")}` : "Ainda não há exemplos aprovados.",
      `Loja: ${portal?.loja} (${portal?.tipo}). Lojista: ${portal?.responsavel ?? "—"}.`,
      contexto ? `QUEM É A LOJA (leia antes dos números; toda ação precisa caber nesta loja, com estas pessoas e neste momento):\n${contexto}` : "",
      `Números (R$; semana = segunda a domingo): ${JSON.stringify(nums)}`,
      conversas
        ? `Fale com a Camilla da loja (últimas 2 semanas, o que a loja contou, pediu ou combinou):\n${conversas}\n\nSe algum ponto dessas conversas fizer sentido para esta semana (uma dificuldade, um pedido, um combinado, uma ação que ela planejou), use-o nas ações sugeridas, com as palavras dela. Não repita pergunta que ela já respondeu ali. Em para_camilla, diga em uma frase qual ponto da conversa você usou (ou que nada dali entrou).`
        : "A loja não escreveu no Fale com a Camilla nas últimas 2 semanas.",
      nums.canais_semana_passada
        ? "A loja mede as vendas por canal (canais_semana_passada e canais_semana_retrasada, lançadas pela equipe; cada lançamento é uma venda). Inclua na leitura o comparativo dos canais: qual mais vendeu, qual rende mais por hora de trabalho, o P.A. e o ticket de cada um, e qual toma tempo demais para o que traz. Diga com clareza em qual canal vale investir o tempo da equipe nesta semana e qual reduzir. Se a venda do link ficou bem abaixo do caixa da semana, avise que parte das vendas não foi lançada por canal (o comparativo fica parcial)."
        : "",
      "Monte a Leitura desta semana nos blocos, com 4 ou 5 ações só de gestão e venda e 2 ou 3 perguntas de fechamento. Responda só com o JSON pedido.",
    ].filter(Boolean).join("\n\n") }] }],
  }).finalMessage();
  await registrarCusto({ analise: "leitura_semana", etapa: "escrita", modelo: r.model, uso: r.usage });
  const bloco = r.content.find((b) => b.type === "text");
  if (!bloco || bloco.type !== "text") throw new Error("O agente não devolveu a leitura.");
  if (r.stop_reason === "max_tokens") throw new Error("A análise ficou maior que o limite e foi cortada: monte de novo.");
  return juntar(JSON.parse(bloco.text) as Analise);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  const corpo = await req.json().catch(() => ({}));

  // Quem pode: o agendamento (chave do aviso) ou alguém da equipe logado.
  const { data: cfg } = await admin.rpc("push_config");
  const peloAgendamento = !!cfg?.aviso_chave && req.headers.get("x-aviso") === cfg.aviso_chave;
  if (!peloAgendamento) {
    const usuario = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: equipe } = await usuario.rpc("is_equipe");
    if (equipe !== true) return json({ erro: "Só a equipe pode rodar o agente da leitura." }, 403);
  }

  const semanaFixa = typeof corpo?.semana === "string" && /^\d{4}-\d{2}-\d{2}$/.test(corpo.semana) ? segunda(corpo.semana) : undefined;
  const regra = typeof corpo?.regra === "string" && /^leitura_agente[a-z0-9_]*$/.test(corpo.regra) ? corpo.regra : undefined;
  // A segunda chamada: conferir uma Leitura já gravada (só pelo agendamento/chave).
  if (corpo?.conferir && peloAgendamento) {
    // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
    EdgeRuntime.waitUntil(conferirLinha(admin, String(corpo.conferir)).catch((e) => console.error("conferência", corpo.conferir, (e as Error).message)));
    return json({ ok: true, conferir: corpo.conferir }, 202);
  }
  if (corpo?.portal_id) {
    ESFORCO_ESCRITA = corpo?.rapido ? "low" : "medium";
    const o = { encaminhar: peloAgendamento && !corpo?.teste, teste: !!corpo?.teste, semanaFixa, regra };
    // Teste: roda em segundo plano e guarda o resultado em leitura_testes (nada muda para a loja).
    if (o.teste) {
      // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
      EdgeRuntime.waitUntil(rascunho(admin, String(corpo.portal_id), o)
        .then((r) => admin.from("leitura_testes").insert({ portal_id: corpo.portal_id, semana: semanaFixa ?? null, regra: regra ?? "leitura_agente", resultado: r }))
        .catch((e) => admin.from("leitura_testes").insert({ portal_id: corpo.portal_id, semana: semanaFixa ?? null, regra: regra ?? "leitura_agente", resultado: { erro: (e as Error).message } })));
      return json({ ok: true, teste: true, portal_id: corpo.portal_id }, 202);
    }
    // Pelo agendamento (domingo): roda em segundo plano, sem segurar a chamada.
    if (peloAgendamento) {
      // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
      EdgeRuntime.waitUntil(rascunho(admin, String(corpo.portal_id), o).catch((e) => console.error(corpo.portal_id, (e as Error).message)));
      return json({ ok: true, portal_id: corpo.portal_id }, 202);
    }
    try { return json(await rascunho(admin, String(corpo.portal_id), o)); } catch (e) { return json({ erro: (e as Error).message }, 500); }
  }
  if (corpo?.todas) {
    // Lojas ativas com acesso ao Hub ou com caixa lançado nas últimas 2 semanas.
    const [{ data: portais }, { data: perfis }, { data: caixa }] = await Promise.all([
      admin.from("portais").select("id, tipo").eq("ativo", true),
      admin.from("perfis").select("portal_id").not("portal_id", "is", null),
      admin.from("loja_caixa").select("portal_id").gte("dia", soma(hoje(), -14)),
    ]);
    const com = new Set([...(perfis ?? []), ...(caixa ?? [])].map((x) => x.portal_id));
    const lista = (portais ?? []).filter((p) => p.tipo !== "Curso" && com.has(p.id)).map((p) => p.id as string);
    // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
    EdgeRuntime.waitUntil((async () => { for (const id of lista) { try { await rascunho(admin, id, { todas: true }); } catch (e) { console.error(id, (e as Error).message); } } })());
    return json({ ok: true, lojas: lista.length }, 202);
  }
  return json({ erro: "Informe portal_id ou todas." }, 400);
});
