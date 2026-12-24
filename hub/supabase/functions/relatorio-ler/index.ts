// Os relatórios viram dado (interligação dos dados, Etapas 1 e 2). Roda na hora em que o arquivo chega:
// - caixa_* do Fechamento: chamado pelo porteiro (arquivo-recebido), depois de conferir a loja;
// - estoque, crediário, mais vendidos, lista de vendas da gestão e os do Diagnóstico: gatilho relatorio_recebido (migração 0289).
// O agente diz o que o arquivo é e devolve os números. Grava:
//   vendas por produto → loja_itens_vendidos (produto, quantidade, valor, dia)
//   estoque            → loja_estoque_foto + loja_estoque_posicao
//   crediário          → loja_crediario_foto (a receber, vencido por faixa, recebido, quem está em atraso)
//   vendas com cliente → atualiza a Carteira (loja_clientes): quem comprou, quando, quanto (Carteira viva)
// Arquivo que não dá para ler vira pendência da Claudia ("relatório não legível"), nunca zero. Cada arquivo é lido uma vez
// (loja_relatorios_lidos); { reler: true } lê de novo (sem contar a compra da cliente duas vezes).
// Quem chama: o banco (chave x-aviso) ou a equipe (para reler). Corpo: { caminho, reler?, data? } (data = AAAA-MM-DD do relatório, quando o arquivo está fora da pasta da semana).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
import { comLoja, registrarCusto } from "../_shared/custo.ts";
import { chamarComPiloto, reserva } from "../_shared/modelo.ts";
import { linhasDoPdf } from "../_shared/pdf-texto.ts";
import { estoquePosicaoDosProdutos, pareceProdutos } from "../_shared/pdf-estoque.ts";
import { acharCabecalho, extrair, mapaServe, notaDaExtracao, type Coluna, type Extracao, type Mapa } from "../_shared/planilha-estoque.ts";
// A loja da análise vai junto no registro de custo (regra 5).
const relerLista = (...a: Parameters<typeof relerLista_>) => comLoja(String(a[1]).split("/")[0], () => relerLista_(...a));
// A loja da análise vai junto no registro de custo (regra 5).
const processar = (...a: Parameters<typeof processar_>) => comLoja(String(a[1]).split("/")[0], () => processar_(...a));

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const MODELO = "claude-opus-5-5";
const BALDE = "relatorios";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-aviso", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const somaDias = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const fimDoMes = (m: string) => { const [a, b] = m.split("-").map(Number); return new Date(Date.UTC(a, b, 0)).toISOString().slice(0, 10); };
const sem = (s: string) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const digitos = (s: string) => (s ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
const MAX_POSICAO = 600;

type Tipo = "vendas_produtos" | "pagamentos" | "estoque" | "crediario" | "clientes" | "outro";
type Leitura = {
  tipo: Tipo; legivel: boolean; motivo: string;
  itens: { produto: string; codigo: string; quantidade: number; valor: number; dia: string; vendedora: string; marca: string; categoria: string }[];
  estoque: { valor_custo: number | null; valor_venda: number | null; pecas: number | null; produtos: { produto: string; codigo: string; quantidade: number | null; custo: number | null; venda: number | null; ultima_entrada: string; marca: string; categoria: string }[] };
  crediario: { a_receber: number | null; vencido_1_30: number | null; vencido_31_60: number | null; vencido_60: number | null; recebido_semana: number | null; atrasados: { nome: string; whatsapp: string; valor: number; dias: number }[] };
  vendas: { cliente: string; whatsapp: string; vendedora: string; valor: number | null; dia: string }[];
};

const S = (t: string) => ({ type: t });
const N = { type: ["number", "null"] };
const ESQUEMA = {
  type: "object", additionalProperties: false, required: ["tipo", "legivel", "motivo", "itens", "estoque", "crediario", "vendas"],
  properties: {
    tipo: { type: "string", enum: ["vendas_produtos", "pagamentos", "estoque", "crediario", "clientes", "outro"] },
    legivel: S("boolean"), motivo: S("string"),
    itens: { type: "array", items: { type: "object", additionalProperties: false, required: ["produto", "codigo", "quantidade", "valor", "dia", "vendedora", "marca", "categoria"],
      properties: { produto: S("string"), codigo: S("string"), quantidade: S("number"), valor: S("number"), dia: S("string"), vendedora: S("string"), marca: S("string"), categoria: S("string") } } },
    estoque: { type: "object", additionalProperties: false, required: ["valor_custo", "valor_venda", "pecas", "produtos"], properties: {
      valor_custo: N, valor_venda: N, pecas: N,
      produtos: { type: "array", items: { type: "object", additionalProperties: false, required: ["produto", "codigo", "quantidade", "custo", "venda", "ultima_entrada", "marca", "categoria"],
        properties: { produto: S("string"), codigo: S("string"), quantidade: N, custo: N, venda: N, ultima_entrada: S("string"), marca: S("string"), categoria: S("string") } } } } },
    crediario: { type: "object", additionalProperties: false, required: ["a_receber", "vencido_1_30", "vencido_31_60", "vencido_60", "recebido_semana", "atrasados"], properties: {
      a_receber: N, vencido_1_30: N, vencido_31_60: N, vencido_60: N, recebido_semana: N,
      atrasados: { type: "array", items: { type: "object", additionalProperties: false, required: ["nome", "whatsapp", "valor", "dias"],
        properties: { nome: S("string"), whatsapp: S("string"), valor: S("number"), dias: S("number") } } } } },
    vendas: { type: "array", items: { type: "object", additionalProperties: false, required: ["cliente", "whatsapp", "vendedora", "valor", "dia"],
      properties: { cliente: S("string"), whatsapp: S("string"), vendedora: S("string"), valor: N, dia: S("string") } } },
  },
};

const INSTRUCOES_BASE = `Você lê UM relatório do sistema de uma loja de moda (planilha, PDF ou print) e devolve os números dele, sem inventar nada.
1) tipo: "vendas_produtos" (vendas por produto: produto, quantidade, valor), "pagamentos" (vendas com forma de pagamento, cliente e vendedora),
"estoque" (posição do estoque: produto, quantidade, custo, venda), "crediario" (contas a receber / crediário / promissórias),
"clientes" (cadastro ou vendas por cliente) ou "outro".
2) legivel = false se não dá para ler os números com segurança (print cortado, imagem borrada, arquivo vazio ou de outro assunto); em motivo diga por quê, em português simples.
3) Preencha SÓ o bloco do tipo; os outros ficam vazios (listas vazias, números null):
- itens: uma linha por produto e dia, com quantidade e valor vendido (R$, sem desconto se o relatório trouxer os dois, use o líquido). dia = AAAA-MM-DD da venda; se o relatório não tiver dia por linha, deixe "" (vazio).
  vendedora = quem vendeu aquele produto (a vendedora da venda), marca = a marca ou fornecedor do produto; "" quando o relatório não mostrar.
  categoria = a categoria do produto COMO O RELATÓRIO MOSTRA (coluna Categoria, Grupo, Departamento, Seção, Tipo, Linha ou um subtítulo que agrupa os produtos);
  "" quando o relatório não mostrar. NUNCA deduza a categoria pelo nome do produto.
  EXCEÇÃO: em arquivo de FECHAMENTO DE CAIXA ou LISTA DE VENDAS que mostra os produtos de cada venda, preencha itens SEMPRE (qualquer que seja o tipo),
  além de vendas (clientes): o detalhe de produtos do caixa é a fonte dos mais vendidos da loja.
- estoque: valor_custo (soma a preço de custo), valor_venda (soma a preço de venda), pecas (soma das quantidades) — use o total do relatório se houver;
  produtos: até ${MAX_POSICAO} produtos, os de MAIOR valor parado primeiro (quantidade × custo), com a data da última entrada (AAAA-MM-DD) quando houver
  e a marca (ou fornecedor) e a categoria do produto quando o relatório mostrar ("" quando não mostrar; categoria nunca deduzida pelo nome).
- crediario: a_receber (total em aberto), vencido por faixa de atraso (1-30, 31-60, mais de 60 dias), recebido_semana (o que foi pago nos últimos 7 dias, se o relatório mostrar),
  atrasados: cada cliente com parcela vencida (nome, WhatsApp se tiver, valor vencido, dias do atraso mais antigo).
4) vendas: SEMPRE que o arquivo mostrar vendas com o NOME da cliente (qualquer tipo), liste cada venda: cliente, WhatsApp se tiver, vendedora, valor e dia (AAAA-MM-DD ou "").
Ignore "consumidor final", "cliente padrão" e vendas sem nome.
Números em reais como número (1234.5), nunca texto.`;

async function blocosDoArquivo(admin: SupabaseClient, caminho: string): Promise<unknown[] | string> {
  const { data: b, error } = await admin.storage.from(BALDE).download(caminho);
  if (error || !b) return "O arquivo não abriu.";
  const nome = caminho.toLowerCase(), tipo = b.type || "";
  const buf = new Uint8Array(await b.arrayBuffer());
  if (buf.length > 20 * 1024 * 1024) return "O arquivo passa de 20 MB.";
  const b64 = () => { let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s); };
  if (tipo === "application/pdf" || nome.endsWith(".pdf")) return [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64() } }];
  if (/^image\/(png|jpe?g|webp|gif)$/.test(tipo) || /\.(png|jpe?g|webp|gif)$/.test(nome)) {
    const mt = tipo.startsWith("image/") ? tipo.replace("image/jpg", "image/jpeg") : `image/${nome.endsWith(".png") ? "png" : nome.endsWith(".webp") ? "webp" : "jpeg"}`;
    return [{ type: "image", source: { type: "base64", media_type: mt, data: b64() } }];
  }
  if (/\.(xlsx|xls|ods|csv)$/.test(nome)) {
    const wb = XLSX.read(buf, { type: "array" });
    return [{ type: "text", text: `Planilha:\n${wb.SheetNames.map((s) => `# ${s}\n${XLSX.utils.sheet_to_csv(wb.Sheets[s])}`).join("\n\n").slice(0, 120000)}` }];
  }
  return "Formato que o Hub não lê (mande em planilha, PDF ou print).";
}

// Leitura total (só portal autorizado pela Camilla, gasta mais créditos): todas as linhas, sem escolher.
const instrucoes = (total: boolean) => total
  ? INSTRUCOES_BASE.replace(`produtos: até ${MAX_POSICAO} produtos, os de MAIOR valor parado primeiro (quantidade × custo),`, `produtos: TODAS as linhas de produto do relatório (ou desta parte), sem escolher nem resumir; só se passarem de ${MAX_POSICAO}, os de MAIOR valor parado primeiro (quantidade × custo),`)
  : INSTRUCOES_BASE;

async function ler(blocos: unknown[], dica: string, total = false): Promise<Leitura> {
  if (!CHAVE) throw new Error("sem a chave do Claude");
  const client = new Anthropic({ apiKey: CHAVE });
  const r = await chamarComPiloto({ analise: "relatorio_ler", etapa: total ? "leitura total" : null, padrao: MODELO, chamar: (modelo) => client.messages.stream({
    model: modelo, max_tokens: 64000, thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA } },
    system: instrucoes(total),
    messages: [{ role: "user", content: [...blocos, { type: "text", text: `Onde a loja subiu: ${dica}. Devolva só o JSON.` }] as never }],
  } as never).finalMessage() });
  await registrarCusto({ analise: "relatorio_ler", etapa: total ? "leitura total" : null, modelo: r.model, uso: r.usage });
  const t = r.content.find((x) => x.type === "text");
  if (!t || t.type !== "text") throw new Error("o agente não devolveu a leitura");
  return JSON.parse(t.text) as Leitura;
}

// ───── Regra 1 (extração é código): planilha de estoque somada pelo script ─────
// Vale nas lojas da chave hub_config "extracao_codigo" (piloto: a Camilla libera loja a loja; "todas": true libera a frota).
async function extracaoLiberada(admin: SupabaseClient, portal: string) {
  const { data } = await admin.from("hub_config").select("valor").eq("chave", "extracao_codigo").maybeSingle();
  const v = (data?.valor ?? {}) as { todas?: boolean; portais?: string[] };
  return v.todas === true || (v.portais ?? []).includes(portal);
}

const COLUNAS: Coluna[] = ["produto", "codigo", "quantidade", "custo", "custo_total", "venda", "venda_total", "categoria", "marca", "ultima_entrada"];

/** Quando o script não reconhece os nomes das colunas: o modelo econômico vê só o cabeçalho e 12 linhas e diz qual é qual. */
async function mapaPelaIa(aba: string, linhas: unknown[][]): Promise<{ cabecalho: number; mapa: Mapa } | null> {
  if (!CHAVE) return null;
  const amostra = linhas.slice(0, 25).map((r, i) => `${i}: ${(r ?? []).map((c, j) => `[${j}] ${String(c ?? "").slice(0, 40)}`).join(" | ")}`).join("\n").slice(0, 12000);
  const client = new Anthropic({ apiKey: CHAVE });
  const props = Object.fromEntries(COLUNAS.map((c) => [c, { type: "integer" }]));
  const r = await client.messages.create({
    model: "claude-haiku-5-5", max_tokens: 2000,
    output_config: { format: { type: "json_schema", schema: { type: "object", additionalProperties: false, required: ["cabecalho", "colunas"], properties: { cabecalho: { type: "integer" }, colunas: { type: "object", additionalProperties: false, required: COLUNAS, properties: props } } } } },
    system: "Você recebe o começo de uma planilha de estoque de loja de moda (número da linha e as células com o número da coluna entre colchetes). Diga em qual linha está o cabeçalho e o número da coluna de cada campo; -1 quando a planilha não tem aquele campo. custo/venda = preço unitário; custo_total/venda_total = valor total da linha. Não invente.",
    messages: [{ role: "user", content: `Aba "${aba}":\n${amostra}\n\nResponda só com o JSON.` }],
  } as never) as Anthropic.Message;
  await registrarCusto({ analise: "relatorio_colunas", etapa: "qual coluna é qual", modelo: r.model, uso: r.usage });
  const t = r.content.find((x) => x.type === "text");
  if (!t || t.type !== "text") return null;
  const j = JSON.parse(t.text) as { cabecalho: number; colunas: Record<Coluna, number> };
  const mapa: Mapa = {};
  for (const c of COLUNAS) if (Number.isInteger(j.colunas[c]) && j.colunas[c] >= 0) mapa[c] = j.colunas[c];
  return mapaServe(mapa) ? { cabecalho: j.cabecalho, mapa } : null;
}

/** Soma a planilha inteira por código. Devolve null quando nem o script nem a IA acham as colunas (cai na leitura antiga). */
async function estoqueDaPlanilha(admin: SupabaseClient, caminho: string): Promise<{ e: Extracao; ia: boolean } | null> {
  const { data: b } = await admin.storage.from(BALDE).download(caminho);
  if (!b) return null;
  const wb = XLSX.read(new Uint8Array(await b.arrayBuffer()), { type: "array", cellDates: false });
  const abas = wb.SheetNames.map((nome) => ({ nome, linhas: XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: "" }) as unknown[][] }));
  let melhor: Extracao | null = null;
  for (const a of abas) {
    const c = acharCabecalho(a.linhas);
    if (!c || !mapaServe(c.mapa)) continue;
    const e = extrair(a.nome, a.linhas, c.cabecalho, c.mapa);
    if (!melhor || e.linhas_produto > melhor.linhas_produto) melhor = e;
  }
  if (melhor && melhor.linhas_produto > 0) return { e: melhor, ia: false };
  const maior = abas.sort((x, y) => y.linhas.length - x.linhas.length)[0];
  if (!maior) return null;
  const m = await mapaPelaIa(maior.nome, maior.linhas).catch(() => null);
  if (!m) return null;
  const e = extrair(maior.nome, maior.linhas, m.cabecalho, m.mapa);
  return e.linhas_produto > 0 ? { e, ia: true } : null;
}

/** Estoque em PDF com texto, somado por código. Só para PDF pequeno (relatório grande chega em partes de 5 páginas). */
async function estoqueDoPdf(admin: SupabaseClient, caminho: string): Promise<{ e: Extracao; ia: boolean } | null> {
  const { data: b } = await admin.storage.from(BALDE).download(caminho);
  if (!b || b.size > 3 * 1024 * 1024) return null;
  const linhas = await linhasDoPdf(new Uint8Array(await b.arrayBuffer()), 40);
  if (!pareceProdutos(linhas)) return null;
  const e = estoquePosicaoDosProdutos(linhas, "PDF");
  // A nota diz quantas páginas foram lidas de quantas o arquivo tem.
  e.paginas_lidas = linhas.lidas; e.paginas_total = linhas.paginas;
  // PDF maior que o lido não vira total: o código não serve, segue pelo caminho das partes.
  if ((linhas.lidas ?? 0) < (linhas.paginas ?? 0)) return null;
  return e.linhas_produto > 0 || e.total_da_planilha ? { e, ia: false } : null;
}

/** Onde o arquivo está diz a loja, o dia e o que a loja disse que é. */
function contexto(caminho: string) {
  const p = caminho.split("/");
  const portal = p[0];
  const g = p[1] === "gestao" ? { loja: p[2], periodo: p[3], slot: (p[4] ?? "").split("__")[0] } : null;
  const diag = /^\d{13}-([a-z_0-9]+)__/.exec(p[1] ?? "")?.[1] ?? null;
  const slot = g?.slot ?? diag ?? "";
  const dia = g && /^\d{4}-\d{2}-\d{2}$/.test(g.periodo) ? g.periodo : null;
  const mes = g && /^\d{4}-\d{2}$/.test(g.periodo) ? g.periodo : null;
  const esperado: Tipo | null = /estoque/.test(slot) ? "estoque" : /crediario|receber/.test(slot) ? "crediario" : /mais_vendidos|lista_vendas|vendas_12m|vendas_24m|vendas_produto/.test(slot) ? "vendas_produtos" : /clientes|vendas_cliente/.test(slot) ? "clientes" : null;
  return { portal, loja: g?.loja ?? null, slot, dia, mes, esperado, caixa: slot.startsWith("caixa_") };
}

async function nomeDaLoja(admin: SupabaseClient, portal: string, pasta: string | null) {
  if (!pasta) return null;
  const { data } = await admin.from("portais").select("lojas").eq("id", portal).maybeSingle();
  const lojas = ((data?.lojas ?? []) as string[]);
  const p = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return lojas.find((l) => p(l) === pasta) ?? null;
}

/** Carteira viva: cada venda com nome de cliente atualiza a carteira (última compra, compras, total, vendedora). */
async function atualizarCarteira(admin: SupabaseClient, portal: string, loja: string | null, vendas: Leitura["vendas"], diaPadrao: string, arquivo: string) {
  if (!vendas.length) return 0;
  // A carteira inteira, de 1.000 em 1.000 (a API devolve no máximo 1.000 linhas por vez: sem isso, quem ficava de fora virava cliente nova repetida).
  type Cli = { id: string; nome: string; whatsapp: string | null; ultima_compra: string | null; n_compras: number | null; total: number | null };
  const lista: Cli[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await admin.from("loja_clientes").select("id, nome, whatsapp, ultima_compra, n_compras, total").eq("portal_id", portal).order("id").range(de, de + 999);
    if (error) throw new Error(`carteira: ${error.message}`);
    lista.push(...((data ?? []) as Cli[]));
    if (!data || data.length < 1000) break;
  }
  const porZap = new Map(lista.filter((c) => digitos(c.whatsapp ?? "").length >= 10).map((c) => [digitos(c.whatsapp!), c]));
  const porNome = new Map(lista.map((c) => [sem(c.nome), c]));
  // Junta as vendas da mesma cliente no mesmo dia (uma compra).
  const compras = new Map<string, { cliente: string; whatsapp: string; vendedora: string; valor: number; dia: string }>();
  for (const v of vendas) {
    if (!v.cliente?.trim() || /consumidor|cliente padr|sem nome/i.test(v.cliente)) continue;
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(v.dia) ? v.dia : diaPadrao;
    const k = `${digitos(v.whatsapp) || sem(v.cliente)}|${dia}`;
    const a = compras.get(k);
    compras.set(k, { cliente: v.cliente.trim(), whatsapp: v.whatsapp || a?.whatsapp || "", vendedora: v.vendedora || a?.vendedora || "", valor: (a?.valor ?? 0) + (num(v.valor) ?? 0), dia });
  }
  let n = 0;
  for (const c of compras.values()) {
    const achada = (digitos(c.whatsapp).length >= 10 ? porZap.get(digitos(c.whatsapp)) : undefined) ?? porNome.get(sem(c.cliente));
    if (achada) {
      // Compra única (cliente + dia, migração 0304): se outro relatório já trouxe esta compra, não soma de novo;
      // só acerta o total quando este traz um valor maior (ex.: relatório da manhã × caixa do dia inteiro).
      const { data: antes } = await admin.from("loja_clientes_compras").select("valor").eq("cliente_id", achada.id).eq("dia", c.dia).maybeSingle();
      if (antes) {
        const dif = c.valor - Number(antes.valor ?? 0);
        if (dif > 0.009) {
          await admin.from("loja_clientes_compras").update({ valor: c.valor, arquivo }).eq("cliente_id", achada.id).eq("dia", c.dia);
          await admin.from("loja_clientes").update({ total: Number(achada.total ?? 0) + dif }).eq("id", achada.id);
          achada.total = Number(achada.total ?? 0) + dif;
        }
        continue;
      }
      await admin.from("loja_clientes_compras").insert({ cliente_id: achada.id, dia: c.dia, portal_id: portal, valor: c.valor, arquivo });
      const nova = !achada.ultima_compra || c.dia > achada.ultima_compra;
      achada.n_compras = (achada.n_compras ?? 0) + 1; achada.total = Number(achada.total ?? 0) + c.valor; if (nova) achada.ultima_compra = c.dia;
      await admin.from("loja_clientes").update({
        ultima_compra: achada.ultima_compra, n_compras: achada.n_compras, total: achada.total,
        ...(c.vendedora ? { vendedora: c.vendedora } : {}), ...(!achada.whatsapp && c.whatsapp ? { whatsapp: c.whatsapp } : {}),
      }).eq("id", achada.id);
    } else {
      const { data: criada } = await admin.from("loja_clientes").insert({ portal_id: portal, loja, nome: c.cliente, whatsapp: c.whatsapp || null, ultima_compra: c.dia, n_compras: 1, total: c.valor, vendedora: c.vendedora || null }).select("id, nome, whatsapp, ultima_compra, n_compras, total").single();
      if (criada) {
        porNome.set(sem(criada.nome), criada); if (c.whatsapp) porZap.set(digitos(c.whatsapp), criada);
        await admin.from("loja_clientes_compras").insert({ cliente_id: criada.id, dia: c.dia, portal_id: portal, valor: c.valor, arquivo });
      }
    }
    n++;
  }
  return n;
}

async function processar_(admin: SupabaseClient, caminho: string, reler: boolean, dataRelatorio: string | null = null, daFila = false) {
  const cx = contexto(caminho);
  if (!/^[0-9a-f-]{36}$/.test(cx.portal)) return { erro: "caminho fora do padrão" };
  const { data: lido } = await admin.from("loja_relatorios_lidos").select("arquivo, motivo").eq("arquivo", caminho).maybeSingle();
  // Parte na fila de leitura (motivo "fila: …"): só a fila lê, e conta como primeira leitura.
  const naFila = !!lido && /^fila:/.test(lido.motivo ?? "");
  const ja = naFila ? null : lido;
  if (naFila && !daFila) return { na_fila: true };
  if (ja && !reler) return { ja_lido: true };
  const loja = await nomeDaLoja(admin, cx.portal, cx.loja);
  // Regra 1: planilha de estoque é somada por código (o modelo não lê o arquivo). Parte de relatório cortado segue o caminho antigo.
  const planilha = /\.(xlsx|xls|ods|csv)$/i.test(caminho) && !/_parte\d{2,}\.[a-z]+$/i.test(caminho) && !/__lista/.test(caminho);
  const pdf = /\.pdf$/i.test(caminho) && !/__lista/.test(caminho);
  const liberada = (planilha || pdf) && cx.esperado === "estoque" && await extracaoLiberada(admin, cx.portal);
  const porCodigo = liberada
    ? await (planilha ? estoqueDaPlanilha(admin, caminho) : estoqueDoPdf(admin, caminho)).catch((e) => { console.error("extração por código", caminho, (e as Error).message); return null; })
    : null;
  const blocos = porCodigo ? [] : await blocosDoArquivo(admin, caminho);
  // Leitura total do estoque só no portal que a Camilla autorizou (gasta mais créditos).
  const total = (await admin.from("portais").select("estoque_leitura_total").eq("id", cx.portal).maybeSingle()).data?.estoque_leitura_total === true;
  let l: Leitura;
  if (porCodigo) l = { tipo: "estoque", legivel: true, motivo: notaDaExtracao(porCodigo.e, porCodigo.ia), itens: [], estoque: { valor_custo: porCodigo.e.valor_custo, valor_venda: porCodigo.e.valor_venda, pecas: porCodigo.e.pecas, produtos: porCodigo.e.produtos }, crediario: { a_receber: null, vencido_1_30: null, vencido_31_60: null, vencido_60: null, recebido_semana: null, atrasados: [] }, vendas: [] };
  else if (typeof blocos === "string") l = { tipo: "outro", legivel: false, motivo: blocos, itens: [], estoque: { valor_custo: null, valor_venda: null, pecas: null, produtos: [] }, crediario: { a_receber: null, vencido_1_30: null, vencido_31_60: null, vencido_60: null, recebido_semana: null, atrasados: [] }, vendas: [] };
  else l = await ler(blocos, `${cx.slot || "relatório"}${cx.dia ? `, caixa do dia ${cx.dia}` : cx.mes ? `, mês ${cx.mes}` : ""}${cx.esperado ? ` (a loja mandou como ${cx.esperado})` : ""}${/_parte\d{2,}\.[a-z]+$/i.test(caminho) ? ". ATENÇÃO: este arquivo é só UMA PARTE de um relatório maior: some apenas as linhas desta parte e ignore qualquer total geral do relatório inteiro" : ""}`, total);
  // A data do relatório: a pasta da semana diz; fora dela, quem registra informa (nunca o dia em que foi lido).
  // Relatório da semana (estoque, crediário): vale o dia em que a loja subiu (o carimbo no nome do arquivo), não a
  // segunda-feira da pasta da semana. O caixa continua com o dia do caixa.
  const subiuEm = /__(\d{13})-/.exec(caminho)?.[1];
  const diaSubida = subiuEm ? new Date(Number(subiuEm)).toLocaleDateString("sv-SE", { timeZone: "America/Recife" }) : null;
  const dataFoto = dataRelatorio ?? (!cx.caixa && diaSubida && cx.dia && diaSubida >= cx.dia ? diaSubida : cx.dia) ?? hoje();
  let linhas = 0;
  if (l.legivel) {
    if (l.itens.length && (l.tipo === "vendas_produtos" || cx.caixa)) {
      // Caixa do dia (regra geral: o detalhe de produtos do caixa é a fonte): o detalhe do dia substitui o que havia daquele dia.
      // Se o dia já tem os produtos lidos na tela do Fechamento (arquivo "tela:…", leitura exata do PDF), aquele vale e este não entra.
      // Mês: só entra se o mês ainda não tem o detalhe diário.
      let entra = true;
      if (cx.caixa && cx.dia) {
        const { count: tela } = await admin.from("loja_itens_vendidos").select("id", { count: "exact", head: true }).eq("portal_id", cx.portal).eq("dia", cx.dia).like("arquivo", "tela:%").filter("loja", loja ? "eq" : "is", loja ?? null);
        if ((tela ?? 0) > 0) entra = false;
        else await admin.from("loja_itens_vendidos").delete().eq("portal_id", cx.portal).eq("dia", cx.dia).like("arquivo", `%/${cx.dia}/caixa_%`).filter("loja", loja ? "eq" : "is", loja ?? null);
      }
      if (!cx.caixa && cx.mes) {
        const { count } = await admin.from("loja_itens_vendidos").select("id", { count: "exact", head: true }).eq("portal_id", cx.portal).gte("dia", `${cx.mes}-01`).lte("dia", fimDoMes(cx.mes)).or("arquivo.like.%/caixa_%,arquivo.like.tela:%");
        if ((count ?? 0) > 0) { entra = false; l.motivo = "O mês já tem o detalhe de produtos dos caixas do dia; este relatório não entrou para não contar duas vezes."; }
      }
      await admin.from("loja_itens_vendidos").delete().eq("arquivo", caminho);
      if (entra) {
        const diaPadrao = cx.dia ?? (cx.mes ? fimDoMes(cx.mes) : hoje());
        const rows = l.itens.filter((i) => i.produto?.trim()).map((i) => ({ portal_id: cx.portal, loja, dia: /^\d{4}-\d{2}-\d{2}$/.test(i.dia) ? i.dia : diaPadrao, produto: i.produto.trim().slice(0, 200), codigo: i.codigo?.trim() || null, quantidade: Number(i.quantidade) || 0, valor: Number(i.valor) || 0, vendedora: i.vendedora?.trim() || null, marca: i.marca?.trim() || null, categoria: i.categoria?.trim() || null, arquivo: caminho }));
        for (let i = 0; i < rows.length; i += 500) await admin.from("loja_itens_vendidos").insert(rows.slice(i, i + 500));
        linhas = rows.length;
      }
    } else if (l.tipo === "estoque" && (l.estoque.valor_custo != null || l.estoque.valor_venda != null || l.estoque.produtos.length)) {
      const e = l.estoque;
      const soma = (f: (p: Leitura["estoque"]["produtos"][number]) => number | null) => e.produtos.reduce((t, p) => t + (f(p) ?? 0), 0);
      const custo = e.valor_custo ?? (e.produtos.some((p) => p.custo) ? soma((p) => (p.quantidade ?? 0) * (p.custo ?? 0)) : null);
      const venda = e.valor_venda ?? (e.produtos.some((p) => p.venda) ? soma((p) => (p.quantidade ?? 0) * (p.venda ?? 0)) : null);
      const pecas = e.pecas ?? (e.produtos.length ? soma((p) => p.quantidade) : null);
      // Relatório grande que entrou em partes (…_parteNN.ext): as partes somam numa foto só, a do arquivo inteiro.
      const inteiro = caminho.replace(/_parte\d{2,}\.[a-z]+$/i, "");
      let foto: { id: string } | null = null;
      // Leitura total da LISTA (partes de "<original>__lista"): só acrescenta as linhas à foto do original; os totais
      // continuam os do relatório inteiro (número conferido não muda).
      const listaDe = /__lista$/.test(inteiro) ? inteiro.replace(/__lista$/, "") : null;
      if (listaDe) {
        const { data: orig } = await admin.from("loja_estoque_foto").select("id").eq("portal_id", cx.portal).like("arquivo", `${listaDe}.%`).order("criado_em", { ascending: false }).limit(1).maybeSingle();
        foto = orig ? { id: orig.id as string } : null;
      } else if (inteiro !== caminho) {
        // Parte de relatório grande: soma no inteiro por uma função do banco que trava o inteiro enquanto soma
        // (duas partes lidas ao mesmo tempo não perdem a soma uma da outra). O rodapé (última página) fica guardado.
        const rodape = porCodigo?.e.total_da_planilha ?? null;
        const { data: id, error: erroSoma } = await admin.rpc("estoque_parte_somar", {
          p_portal: cx.portal, p_loja: loja, p_data: dataFoto, p_inteiro: inteiro, p_parte: caminho, p_custo: custo, p_venda: venda, p_pecas: pecas,
          p_produtos: e.produtos.length, p_lido_por: porCodigo ? "codigo" : "modelo", p_rodape_custo: rodape?.custo ?? null, p_rodape_venda: rodape?.venda ?? null,
        });
        if (erroSoma) throw new Error(`soma da parte: ${erroSoma.message}`);
        foto = id ? { id: id as string } : null;
      } else {
        await admin.from("loja_estoque_foto").delete().eq("arquivo", caminho);
        foto = (await admin.from("loja_estoque_foto").insert({ portal_id: cx.portal, loja, data: dataFoto, arquivo: caminho, produtos: e.produtos.length, valor_custo: custo, valor_venda: venda, pecas, lido_por: porCodigo ? "codigo" : "modelo", ...(porCodigo?.e.total_da_planilha ? { total_relatorio_custo: porCodigo.e.total_da_planilha.custo, total_relatorio_venda: porCodigo.e.total_da_planilha.venda } : {}) }).select("id").single()).data;
      }
      if (foto) {
        // Lido por código: a lista inteira entra (é o que dá a análise completa); pelo modelo, até 600.
        const rows = e.produtos.slice(0, porCodigo ? e.produtos.length : MAX_POSICAO).filter((p) => p.produto?.trim()).map((p) => ({ foto_id: foto!.id, parte: inteiro !== caminho ? caminho : null, portal_id: cx.portal, produto: p.produto.trim().slice(0, 200), codigo: p.codigo?.trim() || null, quantidade: p.quantidade, custo: p.custo, venda: p.venda, ultima_entrada: /^\d{4}-\d{2}-\d{2}$/.test(p.ultima_entrada) ? p.ultima_entrada : null, marca: p.marca?.trim() || null, categoria: p.categoria?.trim() || null }));
        for (let i = 0; i < rows.length; i += 500) await admin.from("loja_estoque_posicao").insert(rows.slice(i, i + 500));
        linhas = rows.length || 1;
        // Arquivo inteiro com a lista incompleta (o leitor não trouxe todas as linhas): pede a leitura total em partes.
        // Até ela terminar, parados e marcas ficam "aguardando a leitura completa" (nunca número de amostra).
        const listadas = rows.reduce((t, x) => t + Math.max(0, Number(x.quantidade ?? 0)), 0);
        if (total && !listaDe && inteiro === caminho && (pecas ?? 0) > 0 && listadas < 0.98 * Number(pecas)) {
          await admin.rpc("estoque_pedir_lista_completa", { p_foto: foto.id });
        }
      }
    } else if (l.tipo === "crediario" && (l.crediario.a_receber != null || l.crediario.atrasados.length)) {
      const c = l.crediario;
      await admin.from("loja_crediario_foto").delete().eq("arquivo", caminho);
      await admin.from("loja_crediario_foto").insert({ portal_id: cx.portal, loja, data: dataFoto, arquivo: caminho, a_receber: c.a_receber, vencido_1_30: c.vencido_1_30, vencido_31_60: c.vencido_31_60, vencido_60: c.vencido_60, recebido_semana: c.recebido_semana, atrasados: c.atrasados.slice(0, 300) });
      linhas = c.atrasados.length || 1;
    }
    // Carteira viva: só na primeira leitura do arquivo (reler não conta a compra duas vezes).
    if (!ja && l.vendas.length) linhas += await atualizarCarteira(admin, cx.portal, loja, l.vendas, cx.dia ?? hoje(), caminho);
  }
  // O que não deu para ler (ou o que a loja mandou como estoque/crediário e não era) vira pendência da Claudia.
  const naoServe = !l.legivel || (cx.esperado && cx.esperado !== l.tipo && !(cx.esperado === "clientes" && l.vendas.length));
  await admin.from("loja_relatorios_lidos").upsert({ arquivo: caminho, portal_id: cx.portal, tipo: l.tipo, legivel: !naoServe, motivo: l.motivo || (naoServe ? `A loja mandou como ${cx.esperado}, mas o arquivo parece ${l.tipo}.` : null), linhas, lido_em: new Date().toISOString() });
  if (naoServe && !ja) {
    const nome = (caminho.split("/").pop() ?? "").replace(/^[a-z_0-9]+__\d{13}-|^\d{13}-[a-z_0-9]+__/, "");
    await admin.from("demandas").insert({
      portal_id: cx.portal, tipo: "informacao", titulo: `Relatório não legível: ${nome}`.slice(0, 200),
      detalhe: `${l.motivo || "O Hub não conseguiu ler os números deste arquivo."} Peça à loja para mandar de novo (planilha, PDF ou print inteiro) ou lance o número à mão.`,
      dono: "claudia", prazo: somaDias(hoje(), 2), origem: "arquivo", link: `/equipe/loja?id=${cx.portal}`,
    });
  }
  return { tipo: l.tipo, legivel: !naoServe, linhas };
}

// Relê só a lista de produtos de uma foto de estoque (do jeito de sempre: até 600, os de maior valor parado),
// sem mudar os totais conferidos do relatório nem o registro da leitura. Uma leitura por arquivo.
async function relerLista_(admin: SupabaseClient, caminho: string) {
  const { data: foto } = await admin.from("loja_estoque_foto").select("id, portal_id").eq("arquivo", caminho).maybeSingle();
  if (!foto) return { erro: "foto de estoque não encontrada" };
  const blocos = await blocosDoArquivo(admin, caminho);
  if (typeof blocos === "string") return { erro: blocos };
  const l = await ler(blocos, "relatório de estoque (só a lista de produtos)", false);
  const rows = (l.estoque?.produtos ?? []).slice(0, MAX_POSICAO).filter((p) => p.produto?.trim()).map((p) => ({ foto_id: foto.id, portal_id: foto.portal_id, produto: p.produto.trim().slice(0, 200), codigo: p.codigo?.trim() || null, quantidade: p.quantidade, custo: p.custo, venda: p.venda, ultima_entrada: /^\d{4}-\d{2}-\d{2}$/.test(p.ultima_entrada) ? p.ultima_entrada : null, marca: p.marca?.trim() || null, categoria: p.categoria?.trim() || null }));
  if (!rows.length) return { erro: "o leitor não trouxe produtos" };
  await admin.from("loja_estoque_posicao").delete().eq("foto_id", foto.id);
  for (let i = 0; i < rows.length; i += 500) await admin.from("loja_estoque_posicao").insert(rows.slice(i, i + 500));
  return { ok: true, linhas: rows.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(URL_SB, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: cfg } = await admin.rpc("push_config");
    const doBanco = !!cfg?.aviso_chave && req.headers.get("x-aviso") === cfg.aviso_chave;
    if (!doBanco) {
      const usuario = createClient(URL_SB, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: equipe } = await usuario.rpc("is_equipe");
      if (!equipe) return json({ erro: "Só a equipe relê relatórios." }, 403);
    }
    const b = await req.json().catch(() => ({}));
    const caminho = String(b?.caminho ?? "");
    if (!caminho) return json({ erro: "falta o caminho" }, 400);
    // Conferência da extração por código sem gravar nada (aceite da regra 1): devolve os totais calculados e a nota.
    // Ver o texto de um PDF como o script lê (sem modelo), para escrever o leitor do formato do sistema.
    if (b?.pdf_linhas) {
      const { data: arq } = await admin.storage.from(BALDE).download(caminho);
      if (!arq) return json({ erro: "o arquivo não abriu" });
      const ls = await linhasDoPdf(new Uint8Array(await arq.arrayBuffer()), Number(b?.paginas ?? 2));
      return json({ linhas: ls.slice(0, 80).map((l) => `${l.pagina}| ${l.partes.join(" ¦ ")}`), fim: ls.slice(-25).map((l) => `${l.pagina}| ${l.partes.join(" ¦ ")}`) });
    }
    // Ver as primeiras linhas de cada aba (cabeçalho), sem modelo e sem gravar: para reconhecer coluna nova.
    if (b?.ver_cabecalho) {
      const { data: arq } = await admin.storage.from(BALDE).download(caminho);
      if (!arq) return json({ erro: "o arquivo não abriu" });
      const wb = XLSX.read(new Uint8Array(await arq.arrayBuffer()), { type: "array", cellDates: false });
      const ate = Math.min(80, Number(b?.ate ?? 4));
      return json(wb.SheetNames.map((nome) => { const ls = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: "" }) as unknown[][];
        return { nome, total: ls.length, linhas: ls.slice(0, ate), fim: b?.ate ? ls.slice(-12) : [] }; }));
    }
    if (b?.simular) {
      const r = await comLoja(caminho.split("/")[0], () => (/\.pdf$/i.test(caminho) ? estoqueDoPdf(admin, caminho) : estoqueDaPlanilha(admin, caminho)));
      if (!r) return json({ erro: "o script não achou as colunas de estoque nesta planilha" });
      const { produtos, ...resumo } = r.e;
      return json({ ...resumo, ia_no_mapa: r.ia, nota: notaDaExtracao(r.e, r.ia), maiores: b?.curto ? [] : produtos.slice(0, 5) });
    }
    if (b?.so_lista) {
      if (doBanco && !b?.esperar) {
        // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
        EdgeRuntime.waitUntil(relerLista(admin, caminho).catch((e) => console.error("relatorio-ler lista", caminho, e)));
        return json({ ok: true }, 202);
      }
      return json(await relerLista(admin, caminho));
    }
    if (doBanco && !b?.esperar) {
      // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
      EdgeRuntime.waitUntil(processar(admin, caminho, !!b?.reler, /^\d{4}-\d{2}-\d{2}$/.test(String(b?.data ?? "")) ? String(b.data) : null, !!b?.fila).catch((e) => console.error("relatorio-ler", caminho, e)));
      return json({ ok: true }, 202);
    }
    return json(await processar(admin, caminho, !!b?.reler, /^\d{4}-\d{2}-\d{2}$/.test(String(b?.data ?? "")) ? String(b.data) : null, !!b?.fila));
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
