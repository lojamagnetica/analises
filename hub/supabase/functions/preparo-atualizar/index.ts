// Atualizar a preparação do Diagnóstico com a base nova, sem refazer (decisão da Camilla, 23/12/2026).
// Arquitetura de custo combinada: o CÓDIGO lê os relatórios e o caixa e monta o resumo calculado; o modelo intermediário
// só recebe esse resumo, as correções pedidas e o texto de UMA parte (raiox, guia, solucao, plano ou hub) e devolve a
// mesma parte com os números corrigidos. O código confere: a estrutura é a mesma (chaves e tamanhos), nenhuma data foi
// mudada (redatar é da Camilla) e a conferência de "número sem fonte" roda de novo. Passou: grava (a versão anterior fica
// em diagnostico_preparo_versoes); não passou: não grava e devolve o motivo. Nada é liberado: a preparação segue rascunho.
// As instruções específicas da loja chegam no pedido (nunca no código: o repositório é público).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
import { comLoja, registrarCusto } from "../_shared/custo.ts";
import { estoqueUnicoDe } from "../_shared/estoque-unico.ts";
import { conferir as conferirTexto, termosDaLoja, type Conta, type OutraLoja } from "../_shared/diagnostico-conferencia.ts";
import { resumoClientes, resumoPedidos, resumoProdutos, resumoReceber, resumoSaldo, resumoVendedoras } from "../_shared/resumo-planilhas.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
// Corrigir números de um texto pronto é tarefa mecânica: modelo intermediário (regra 2).
const MODELO = "claude-sonnet-5-6";
const PARTES = ["raiox", "guia", "solucao", "plano", "hub"] as const;
type Parte = (typeof PARTES)[number];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-aviso", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function planilha(admin: SupabaseClient, caminho: string) {
  const { data } = await admin.storage.from("relatorios").download(caminho);
  if (!data) throw new Error(`o arquivo não abriu: ${caminho.split("/").pop()}`);
  const wb = XLSX.read(new Uint8Array(await data.arrayBuffer()), { type: "array", cellDates: false, dense: true });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" }) as unknown[][];
}

/** O resumo calculado por código: caixa do período (por pessoa, com os nomes em dobro juntos), estoque vigente,
 *  crediário, clientes e produtos vendidos. Cada número leva a fonte. */
async function resumo(admin: SupabaseClient, portal: string, b: Record<string, unknown>) {
  const arq = (b.arquivos ?? {}) as Record<string, string>;
  const de = String(b.caixa_de ?? ""), ate = String(b.caixa_ate ?? "");
  const [cx, foto, cred] = await Promise.all([
    de && ate ? admin.from("loja_caixa").select("dia, faturamento, vendas, pecas, vendedoras").eq("portal_id", portal).gte("dia", de).lte("dia", ate) : Promise.resolve({ data: [] }),
    admin.from("loja_estoque_foto").select("data, valor_custo, valor_venda, pecas, arquivo, lido_por, total_relatorio_custo, total_relatorio_venda").eq("portal_id", portal).order("data", { ascending: false }).order("criado_em", { ascending: false }).limit(1).maybeSingle(),
    admin.from("loja_crediario_foto").select("data, a_receber").eq("portal_id", portal).order("data", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const hoje = String(b.data_base ?? new Date().toISOString().slice(0, 10));
  // Uma planilha por vez: abrir várias juntas estoura a memória da função.
  const ler = async <T,>(k: string, f: (l: unknown[][]) => T) => (arq[k] ? f(await planilha(admin, arq[k])) : null);
  const cli = await ler("clientes", resumoClientes);
  const fiado = await ler("fiado", resumoSaldo);
  const prod = await ler("produtos", resumoProdutos);
  const ped = await ler("pedidos", resumoPedidos);
  const rec = await ler("receber", (l) => resumoReceber(l, hoje));
  const ven = await ler("vendedoras", resumoVendedoras);
  const nomeDe = (k: string) => String(arq[k]).split("/").pop()?.replace(/^\d{13}-/, "");
  const dias = (cx.data ?? []) as { dia: string; faturamento: number; vendas: number; pecas: number; vendedoras: { nome: string; pessoa_id: string | null; faturamento: number; vendas: number; pecas: number }[] | null }[];
  const por = new Map<string, { nomes: Set<string>; faturamento: number; vendas: number; pecas: number }>();
  for (const d of dias) for (const v of d.vendedoras ?? []) {
    const k = v.pessoa_id ?? `sem:${v.nome}`;
    const x = por.get(k) ?? { nomes: new Set<string>(), faturamento: 0, vendas: 0, pecas: 0 };
    x.nomes.add(v.nome); x.faturamento += Number(v.faturamento ?? 0); x.vendas += Number(v.vendas ?? 0); x.pecas += Number(v.pecas ?? 0);
    por.set(k, x);
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const tot = { faturamento: r2(dias.reduce((s, d) => s + Number(d.faturamento ?? 0), 0)), vendas: dias.reduce((s, d) => s + Number(d.vendas ?? 0), 0), pecas: dias.reduce((s, d) => s + Number(d.pecas ?? 0), 0) };
  const f = foto.data as Record<string, unknown> | null;
  // Fonte única do estoque (regra de 26/12/2026) só depois da ativação; antes, a foto de sempre (o Diagnóstico vai para a loja).
  const unico = await estoqueUnicoDe(admin, portal, true);
  return {
    caixa: dias.length ? {
      fonte: `Fechamento de caixa do Hub, ${dias.length} dias lançados de ${de.split("-").reverse().join("/")} a ${ate.split("-").reverse().join("/")}`,
      ...tot, pecas_por_venda: tot.vendas ? r2(tot.pecas / tot.vendas) : null, ticket: tot.vendas ? r2(tot.faturamento / tot.vendas) : null, preco_medio: tot.pecas ? r2(tot.faturamento / tot.pecas) : null,
      por_pessoa: [...por.values()].map((x) => ({ nomes: [...x.nomes], faturamento: r2(x.faturamento), vendas: x.vendas, pecas: x.pecas })).sort((a, c) => c.faturamento - a.faturamento),
    } : null,
    estoque: unico ? (unico.estoque ? { fonte: `relatório de estoque de ${String(unico.estoque.data).split("-").reverse().join("/")}, ${unico.estoque.leitura}`, pecas: unico.estoque.pecas, custo: unico.estoque.valor_custo, venda: unico.estoque.valor_venda, por_estoque: unico.estoque.lojas, parados: unico.parados } : null) : f ? { fonte: `relatório de estoque de ${String(f.data).split("-").reverse().join("/")} (${String(f.arquivo ?? "").split("/").pop()}), lido ${f.lido_por === "codigo" ? "por código, o arquivo inteiro" : "pelo leitor do Hub"}`,
      pecas: Number(f.pecas), custo: Number(f.total_relatorio_custo ?? f.valor_custo), venda: f.valor_venda != null ? Number(f.total_relatorio_venda ?? f.valor_venda) : null } : null,
    crediario: cred.data ? { fonte: `relatório de crediário de ${String(cred.data.data).split("-").reverse().join("/")}`, a_receber: Number(cred.data.a_receber), ...(fiado ? { clientes_no_relatorio: fiado.clientes, clientes_com_saldo: fiado.com_saldo, saldo_somado: fiado.saldo_total } : {}) } : null,
    clientes: cli ? { fonte: `cadastro de clientes (${String(arq.clientes).split("/").pop()}), contado por código`, ...cli } : null,
    vendas: ped ? { fonte: `relatório de pedidos (${nomeDe("pedidos")}), somado por código, uma linha por venda`, ...ped } : null,
    a_receber: rec ? { fonte: `relatório de contas a receber (${nomeDe("receber")}), somado por código, atraso contado até ${hoje.split("-").reverse().join("/")}`, ...rec } : null,
    vendedoras: ven ? { fonte: `relatório de vendas por colaborador (${nomeDe("vendedoras")}), lido por código`, ...ven } : null,
    produtos: prod ? { fonte: `relatório de produtos vendidos (${String(arq.produtos).split("/").pop()}), somado por código${b.periodo_produtos ? `, período ${b.periodo_produtos}` : ""}`, ...prod } : null,
  };
}

/** A forma do texto: chaves de cada objeto e tamanho de cada lista (o conteúdo pode mudar, a estrutura não). */
function forma(x: unknown): unknown {
  if (Array.isArray(x)) return ["[]", x.length, ...x.map(forma)];
  if (x && typeof x === "object") return Object.keys(x as object).sort().map((k) => [k, forma((x as Record<string, unknown>)[k])]);
  return typeof x;
}
const datas = (t: string) => (t.match(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g) ?? []);
function contar(l: string[]) { const m = new Map<string, number>(); for (const d of l) m.set(d, (m.get(d) ?? 0) + 1); return m; }

/** Datas: toda data do texto antigo continua (nenhuma redatada); data nova só se estiver no resumo calculado.
 *  Exceção: a data de um RELATÓRIO trocado pelo novo (ex.: "Estoque (11/12)" → o relatório de 23/12) pode sair, só nas
 *  vezes em que aparece perto da palavra do assunto (ex.: estoque). Data de missão, decisão ou mês continua travada. */
function conferirDatas(antes: string, depois: string, resumoTexto: string, deRelatorio: { data: string; perto: string }[] = []) {
  const a = contar(datas(antes)), d = contar(datas(depois));
  // Cada vez que a data aparece, olha 60 letras antes e depois: só conta a que está perto da palavra do assunto.
  const podeSair = (k: string) => deRelatorio.filter((x) => x.data === k).reduce((n, x) => {
    const perto = new RegExp(x.perto, "i");
    let i = antes.indexOf(k), c = 0;
    while (i >= 0) { if (perto.test(antes.slice(Math.max(0, i - 60), i + k.length + 60))) c++; i = antes.indexOf(k, i + k.length); }
    return n + c;
  }, 0);
  const sumiram = [...a].filter(([k, n]) => (d.get(k) ?? 0) < n - podeSair(k)).map(([k]) => k);
  const novas = [...d.keys()].filter((k) => !a.has(k) && !resumoTexto.includes(k));
  return { sumiram, novas };
}

async function outrasLojas(admin: SupabaseClient, portalId: string): Promise<OutraLoja[]> {
  const [{ data: portais }, { data: equipe }] = await Promise.all([
    admin.from("portais").select("id, loja, responsavel").neq("id", portalId),
    admin.from("loja_equipe").select("portal_id, nome").neq("portal_id", portalId),
  ]);
  return (portais ?? []).filter((p) => String(p.loja ?? "").trim()).map((p) => ({
    loja: String(p.loja), termos: termosDaLoja(String(p.loja), [String(p.responsavel ?? ""), ...(equipe ?? []).filter((e) => e.portal_id === p.id).map((e) => String(e.nome ?? ""))]), numeros: [],
  }));
}
async function lastro(admin: SupabaseClient, portal: string, parte: Parte) {
  for (const p of [parte, "raiox"]) {
    const { data } = await admin.storage.from("relatorios").download(`${portal}/_texto/_lastro-${p}.txt`);
    if (data) { const t = await data.text(); return t.replace(/^@@SEM_TEXTO@@ .*\n/, ""); }
  }
  return "";
}

const TAREFA = [
  "Você corrige os NÚMEROS de uma parte já escrita da preparação do Diagnóstico de uma loja. A estrutura, os temas, o gargalo, a alavanca, os nomes e as datas foram decididos pela Camilla e NÃO mudam.",
  "Regras:",
  "1. Devolva SÓ o JSON da parte, com exatamente as mesmas chaves e o mesmo número de itens em cada lista. Não acrescente nem tire item.",
  "2. Troque um número só quando o RESUMO CALCULADO trouxer o número certo do mesmo assunto, ou quando uma CORREÇÃO pedir. Ao trocar, atualize junto o que depende dele no mesmo trecho (percentual da meta, peças por venda, ticket) com a conta feita sobre o resumo, e cite a fonte do resumo onde houver campo de fonte.",
  "3. Número que não tem correspondente no resumo fica como está. Não invente número.",
  "4. Não mude nenhuma data (dd/mm) de missão, decisão, reunião ou mês. Data vencida continua como está: quem redata é a Camilla. Só a data de um relatório trocado pelo novo muda junto com o número dele.",
  "5. Mantenha o tom e o tamanho de cada frase; mude só o necessário.",
  "6. Português do Brasil, linguagem simples da cliente.",
].join("\n");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const admin = createClient(URL_SB, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cfg } = await admin.rpc("push_config");
  const doBanco = !!cfg?.aviso_chave && req.headers.get("x-aviso") === cfg.aviso_chave;
  if (!doBanco) {
    const usuario = createClient(URL_SB, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: aprova } = await usuario.rpc("pode_aprovar");
    if (aprova !== true) return json({ erro: "Só a Camilla atualiza a preparação." }, 403);
  }
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  const portal = String(b.portal_id ?? "");
  if (!/^[0-9a-f-]{36}$/.test(portal)) return json({ erro: "Informe a loja." }, 400);
  // Só leitura: procura cada número nos textos que o Hub leu desta loja (_texto/), com o trecho em volta.
  // Serve para conferir número por número se ele tem fonte, sem modelo e sem custo.
  if (Array.isArray(b.procurar)) {
    const termos = (b.procurar as unknown[]).map(String).filter(Boolean).slice(0, 200);
    const { data: lista } = await admin.storage.from("relatorios").list(`${portal}/_texto`, { limit: 1000 });
    const nomes = (lista ?? []).map((x) => x.name).filter((n) => n.endsWith(".txt") && !n.startsWith("_lastro-"));
    const achados: Record<string, { arquivo: string; trecho: string }[]> = Object.fromEntries(termos.map((t) => [t, []]));
    for (const n of nomes) {
      const { data } = await admin.storage.from("relatorios").download(`${portal}/_texto/${n}`);
      if (!data) continue;
      const tx = await data.text();
      for (const t of termos) {
        let i = tx.indexOf(t), c = 0;
        while (i >= 0 && c < 3) { achados[t].push({ arquivo: n, trecho: tx.slice(Math.max(0, i - 90), i + t.length + 90).replace(/\s+/g, " ") }); c++; i = tx.indexOf(t, i + t.length); }
      }
    }
    return json({ arquivos: nomes.length, nomes, achados });
  }
  try {
    const r = await resumo(admin, portal, b);
    if (b.so_resumo) return json(r);
    // Guarda o resumo calculado para o agente do Diagnóstico ler no lugar dos relatórios (regra 1). A base que a equipe
    // validou fora do Hub chega no pedido (nunca no código) e vai junto, com a fonte escrita.
    if (b.gravar_resumo) {
      // Uma planilha grande por chamada (memória da função): cada chamada junta a sua parte ao que já foi guardado.
      const caminhoJson = `${portal}/_texto/_resumo-calculado.json`;
      const { data: ant } = b.juntar ? await admin.storage.from("relatorios").download(caminhoJson) : { data: null };
      const antes = ant ? JSON.parse(await ant.text()) as Record<string, unknown> : {};
      const junto: Record<string, unknown> = { ...antes, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)) };
      // Com o relatório de contas a receber lido por código, a foto antiga do crediário não entra (não compete com ele).
      if (junto.a_receber) delete junto.crediario;
      await admin.storage.from("relatorios").upload(caminhoJson, new Blob([JSON.stringify(junto)], { type: "application/json" }), { upsert: true });
      const texto = [JSON.stringify(junto, null, 1), b.base_validada ? `BASE VALIDADA PELA EQUIPE (${String(b.fonte_validada ?? "fora do Hub")}):\n${String(b.base_validada)}` : ""].filter(Boolean).join("\n\n");
      const { error } = await admin.storage.from("relatorios").upload(`${portal}/_texto/_resumo-calculado.txt`, new Blob([texto], { type: "text/plain" }), { upsert: true });
      if (error) throw new Error(error.message);
      return json({ ok: true, letras: texto.length, partes: Object.keys(junto) });
    }
    const parte = String(b.parte ?? "") as Parte;
    if (!PARTES.includes(parte)) return json({ erro: "Informe a parte (raiox, guia, solucao, plano ou hub)." }, 400);
    if (!CHAVE) return json({ erro: "Falta a chave do Claude no Supabase." }, 412);
    const { data: prep } = await admin.from("diagnostico_preparo").select(parte).eq("portal_id", portal).maybeSingle();
    const antes = (prep as Record<string, unknown> | null)?.[parte];
    if (!antes) return json({ erro: `A preparação não tem a parte ${parte}.` }, 404);
    const correcoes = ((b.correcoes ?? []) as string[]).map((c, i) => `${i + 1}. ${c}`).join("\n");
    const resumoTexto = JSON.stringify(r, null, 1);
    const trabalho = async () => {
      const cliente = new Anthropic({ apiKey: CHAVE });
      const pedido = `RESUMO CALCULADO (por código, a base que vale):\n${resumoTexto}\n\nCORREÇÕES PEDIDAS PELA CAMILLA:\n${correcoes || "(nenhuma além do resumo)"}\n\nPARTE "${parte}" (JSON):\n${JSON.stringify(antes)}`;
      const msg = await comLoja(portal, () => cliente.messages.stream({ model: MODELO, max_tokens: 32000, system: TAREFA, messages: [{ role: "user", content: pedido }] }).finalMessage());
      await registrarCusto({ portal_id: portal, analise: "diagnostico_preparo_atualizar", etapa: parte, modelo: msg.model ?? MODELO, uso: msg.usage, detalhe: { motivo: String(b.motivo ?? "") } });
      const txt = (msg.content.find((x: { type: string }) => x.type === "text") as { text?: string } | undefined)?.text ?? "";
      let depois: unknown;
      try { depois = JSON.parse(txt.replace(/^```(?:json)?\s*|\s*```\s*$/g, "").trim()); } catch { throw new Error("o modelo não devolveu JSON válido"); }
      const motivos: string[] = [];
      if (msg.stop_reason === "max_tokens") motivos.push("a resposta foi cortada (limite de tamanho)");
      if (JSON.stringify(forma(antes)) !== JSON.stringify(forma(depois))) motivos.push("a estrutura mudou (chaves ou número de itens)");
      const dt = conferirDatas(JSON.stringify(antes), JSON.stringify(depois), resumoTexto, (b.datas_de_relatorio ?? []) as { data: string; perto: string }[]);
      if (dt.sumiram.length) motivos.push(`datas mudadas ou tiradas: ${dt.sumiram.join(", ")}`);
      if (dt.novas.length) motivos.push(`datas novas que não estão no resumo: ${dt.novas.join(", ")}`);
      const corpus = `${await lastro(admin, portal, parte)}\n${resumoTexto}\n${correcoes}`;
      const outras = await outrasLojas(admin, portal);
      const conf = conferirTexto(depois, { corpus, outras, contas: ((depois as { contas?: Conta[] })?.contas ?? []) as Conta[] });
      // Só bloqueia o problema NOVO: o que a conferência já achava na versão aprovada (ex.: a mesma frase em dois campos)
      // não é desta atualização e fica como estava.
      const antesConf = conferirTexto(antes, { corpus, outras, contas: ((antes as { contas?: Conta[] })?.contas ?? []) as Conta[] });
      const chave = (x: { texto: string; valor?: string }) => `${x.texto}|${x.valor ?? ""}`;
      const jaTinha = new Set(antesConf.bloqueios.map(chave));
      const novos = conf.bloqueios.filter((x) => !jaTinha.has(chave(x)));
      if (novos.length) motivos.push(`a conferência bloqueou: ${novos.map((x) => x.texto).slice(0, 5).join(" · ")}`);
      const gravar = !!b.salvar && !motivos.length;
      const semFonte = conf.semLastro.map((x) => ({ valor: x.valor, onde: x.onde }));
      await admin.from("diagnostico_preparo_versoes").insert({ portal_id: portal, parte, motivo: String(b.motivo ?? ""), antes, depois, estado: gravar ? "gravada" : motivos.length ? "recusada" : "simulada", recusa: motivos, sem_fonte: semFonte, resumo: r });
      if (gravar) {
        const { data: up, error } = await admin.from("diagnostico_preparo").update({ [parte]: depois }).eq("portal_id", portal).select("portal_id");
        if (error || !up?.length) throw new Error(error?.message ?? "nada mudou no banco");
        // O resumo calculado vira lastro da parte: a próxima conferência acha a fonte dos números novos.
        await admin.storage.from("relatorios").upload(`${portal}/_texto/_lastro-${parte}.txt`, new Blob([corpus], { type: "text/plain" }), { upsert: true });
      }
    };
    // Parte grande demora: roda em segundo plano e o resultado fica em diagnostico_preparo_versoes.
    if (doBanco && !b.esperar) {
      // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
      EdgeRuntime.waitUntil(trabalho().catch(async (e) => {
        // Falhou: para e registra (sem tentar de novo sozinho, regra 6).
        await admin.from("diagnostico_preparo_versoes").insert({ portal_id: portal, parte, motivo: String(b.motivo ?? ""), antes, estado: "erro", recusa: [(e as Error).message] });
      }));
      return json({ ok: true, parte }, 202);
    }
    await trabalho();
    return json({ ok: true, parte });
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
