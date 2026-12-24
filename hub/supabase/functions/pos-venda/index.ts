// Pós-venda do dia: lê a lista de vendas que a loja anexou no caixa e deixa, na área de cada vendedora,
// as clientes que compraram com ela, com a mensagem pronta (carimbo de conexão: sem oferecer nada, pedindo para salvar o número).
// Roda 3 vezes por dia (7h40, 13h e 23h30 de Recife) e olha os ÚLTIMOS 7 DIAS: o relatório mandado atrasado também vira pós-venda.
// Cada dia lido fica em loja_pos_venda_lido com os arquivos que tinha; só relê se a loja trocar ou subir arquivo novo.
// Dia com caixa e sem a lista de vendas (e sem "Quem comprou hoje") vira um lembrete para a equipe.
// De manhã ({ resgate: true }) também completa as 10 clientes de resgate de cada vendedora (chamar_resgate_do_dia).
// Pelo agendamento (chave x-aviso): { } = todas as lojas; { portal_id, dia } = uma loja e um dia (relê se o arquivo mudou);
// { portal_id, dia, reler: true } = relê mesmo com os mesmos arquivos (pedido da equipe).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import * as XLSX from "npm:xlsx@0.18.5";
import { comLoja, registrarCusto } from "../_shared/custo.ts";
import { chamarComPiloto, reserva } from "../_shared/modelo.ts";
// A loja da análise vai junto no registro de custo (regra 5).
const posVendaDia = (...a: Parameters<typeof posVendaDia_>) => comLoja(a[1].id, () => posVendaDia_(...a));

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const MODELO = "claude-opus-5-5";
const BALDE = "relatorios";
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { "Content-Type": "application/json" } });
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(new Date());
const soma = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const pastaDaLoja = (loja: string) => (loja.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "geral");
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const primeiro = (s: string) => sem(s).split(" ")[0] ?? "";
// mesma vendedora no relatório e no time: tira o prefixo do login ("loja.ana"), as letras dobradas e aceita o começo do nome ("Ana" = "Anabel")
const raiz = (s: string) => primeiro(s.replace(/^[^\s]*\./, "")).replace(/(.)\1+/g, "$1");
const mesma = (time: string, relatorio: string) => { const a = raiz(time), b = raiz(relatorio); return !!a && !!b && (a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)))); };
const cap = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

type Venda = { cliente: string; vendedora: string; produtos: string };
const ESQUEMA = { type: "object", additionalProperties: false, required: ["vendas"], properties: { vendas: { type: "array", items: {
  type: "object", additionalProperties: false, required: ["cliente", "vendedora", "produtos"],
  properties: { cliente: { type: "string" }, vendedora: { type: "string" }, produtos: { type: "string" } } } } } };
const INSTRUCOES = `Você lê os relatórios de vendas de UM dia de uma loja de moda (lista de vendas do sistema, cupons, planilhas).
Liste cada venda que tem o NOME da cliente: o nome como está escrito, a vendedora que fez a venda e, em poucas palavras, o que levou
(ex.: "vestido midi e sandália"). Junte as vendas da mesma cliente no mesmo dia. Ignore vendas sem nome de cliente (consumidor final, cliente padrão, sem nome)
e vendas pagas só com vale-troca. Não invente nada que não esteja no arquivo. Se não houver nenhuma venda com nome, devolva a lista vazia.`;

async function arquivos(admin: SupabaseClient, portal: string, loja: string, dia: string) {
  const base = `${portal}/gestao/${pastaDaLoja(loja)}/${dia}`;
  const { data } = await admin.storage.from(BALDE).list(base);
  const blocos: unknown[] = [];
  for (const f of (data ?? []).filter((x) => x.id && x.name.startsWith("caixa_"))) {
    if (Number(f.metadata?.size ?? 0) > 15 * 1024 * 1024) continue;
    const { data: b } = await admin.storage.from(BALDE).download(`${base}/${f.name}`);
    if (!b) continue;
    const nome = f.name.toLowerCase(), tipo = b.type || "";
    const buf = new Uint8Array(await b.arrayBuffer());
    const b64 = () => { let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s); };
    if (tipo === "application/pdf" || nome.endsWith(".pdf")) blocos.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64() } });
    else if (/^image\/(png|jpe?g|webp|gif)$/.test(tipo) || /\.(png|jpe?g|webp|gif)$/.test(nome)) {
      const mt = tipo.startsWith("image/") ? tipo.replace("image/jpg", "image/jpeg") : `image/${nome.endsWith(".png") ? "png" : nome.endsWith(".webp") ? "webp" : "jpeg"}`;
      blocos.push({ type: "image", source: { type: "base64", media_type: mt, data: b64() } });
    } else if (/\.(xlsx|xls|ods|csv)$/.test(nome)) {
      const wb = XLSX.read(buf, { type: "array" });
      blocos.push({ type: "text", text: `Planilha ${f.name}:\n${wb.SheetNames.map((s) => `# ${s}\n${XLSX.utils.sheet_to_csv(wb.Sheets[s])}`).join("\n\n").slice(0, 60000)}` });
    }
  }
  return blocos;
}

async function lerVendas(blocos: unknown[], dia: string): Promise<Venda[]> {
  if (!CHAVE || !blocos.length) return [];
  const client = new Anthropic({ apiKey: CHAVE });
  const r = await chamarComPiloto({ analise: "pos_venda", etapa: dia, padrao: MODELO, chamar: (modelo) => client.beta.messages.stream({
    model: modelo, max_tokens: 4000, ...reserva(modelo),
    output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } },
    system: INSTRUCOES,
    messages: [{ role: "user", content: [...blocos, { type: "text", text: `Dia das vendas: ${dia}. Responda só com o JSON pedido.` }] as never }],
  } as never).finalMessage() });
  await registrarCusto({ analise: "pos_venda", etapa: dia, modelo: r.model, uso: r.usage });
  const b = r.content.find((x) => x.type === "text");
  return b && b.type === "text" ? ((JSON.parse(b.text) as { vendas: Venda[] }).vendas ?? []) : [];
}

const ddmm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const POR = "Pós-venda automático";

/** Os arquivos do caixa de cada dia da janela, por loja: { dia: "nomes dos arquivos" }. */
async function diasComArquivo(admin: SupabaseClient, portal: string, loja: string, de: string, ate: string) {
  const base = `${portal}/gestao/${pastaDaLoja(loja)}`;
  const { data: dias } = await admin.storage.from(BALDE).list(base, { limit: 1000 });
  const r: Record<string, string> = {};
  for (const d of (dias ?? []).map((x) => x.name).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && x >= de && x <= ate)) {
    const { data } = await admin.storage.from(BALDE).list(`${base}/${d}`);
    const nomes = (data ?? []).filter((x) => x.id && x.name.startsWith("caixa_")).map((x) => x.name).sort();
    if (nomes.length) r[d] = nomes.join("|");
  }
  return r;
}

/** Uma loja num dia: cria o pós-venda de cada cliente na área da vendedora (sem repetir). */
async function posVendaDia_(admin: SupabaseClient, portal: { id: string; loja: string }, loja: string, dia: string, equipe: { id: string; nome: string; loja: string | null }[]) {
  const vendas = await lerVendas(await arquivos(admin, portal.id, loja, dia), dia);
  const h = hoje();
  // Aparece para a vendedora no dia da compra (janela de 24 horas do método); relatório atrasado aparece hoje.
  const mostrar = dia > h ? dia : h;
  const deHoje = dia >= h;
  let feitos = 0;
  for (const v of vendas) {
    if (!v.cliente?.trim()) continue;
    const doTime = equipe.filter((e) => !loja || !e.loja || e.loja === loja);
    const pessoa = doTime.find((e) => mesma(e.nome, v.vendedora)) ?? equipe.find((e) => mesma(e.nome, v.vendedora));
    if (!pessoa) { console.log("pós-venda sem vendedora no time", portal.id, dia, v.vendedora); continue; }
    // O WhatsApp vem do cadastro de clientes (nome igual; ou nome e sobrenome iguais).
    const { data: cads } = await admin.from("loja_clientes").select("nome, whatsapp").eq("portal_id", portal.id).ilike("nome", `${v.cliente.trim().split(/\s+/)[0]}%`).limit(50);
    const alvo = sem(v.cliente);
    const cad = (cads ?? []).find((c) => sem(c.nome) === alvo) ?? (cads ?? []).find((c) => { const a = sem(c.nome).split(" "), b = alvo.split(" "); return a[0] === b[0] && a.length > 1 && b.length > 1 && a[1] === b[1]; });
    const nome = cap(v.cliente.trim().split(/\s+/).slice(0, 2).join(" "));
    // A mesma compra não entra duas vezes (nem pelo caixa digitado com "Quem comprou hoje").
    const { data: ja } = await admin.from("loja_chamar").select("id").eq("pessoa_id", pessoa.id).eq("tipo", "pos_venda").ilike("nome", nome)
      .or(`dia.eq.${dia},dia.eq.${soma(dia, 1)},resumo.ilike.%${ddmm(dia)}%`).limit(1);
    if ((ja ?? []).length) continue;
    const marca = loja || portal.loja;
    // A mensagem pronta da loja (a que a lojista ajustou na Área da equipe, ou o modelo do método).
    const { data: daLoja } = await admin.rpc("mensagem_da_loja", { p_portal: portal.id, p_tipo: "pos_venda", p_cliente: nome, p_consultora: pessoa.nome, p_loja: marca });
    const mensagem = (daLoja as string | null) || `Oi, ${nome.split(" ")[0]}! Aqui é a ${pessoa.nome.split(" ")[0]}, da ${marca}. Foi um prazer te receber. Salva o meu número que eu te aviso das novidades e te ajudo no que precisar :)`;
    const { error } = await admin.from("loja_chamar").insert({ portal_id: portal.id, pessoa_id: pessoa.id, nome, whatsapp: cad?.whatsapp ?? "", resumo: deHoje ? `Comprou hoje (${ddmm(dia)})` : `Comprou em ${ddmm(dia)}`, comprou: v.produtos ?? "", mensagem, ordem: feitos, tipo: "pos_venda", dia: mostrar });
    if (error) { console.error("pós-venda", portal.id, nome, error.message); continue; }
    feitos++;
  }
  return { vendas: vendas.length, feitos };
}

/** Uma loja: lê todo dia da janela com relatório novo e avisa a equipe do dia com caixa sem lista de vendas. */
async function posVenda(admin: SupabaseClient, portal: { id: string; loja: string; lojas: string[] | null }, de: string, ate: string, forcar: string | null, reler = false) {
  // Portal de uma loja só guarda os arquivos na pasta "geral" (como o caixa-arquivos).
  const lojas = (portal.lojas ?? []).length > 1 ? portal.lojas! : [""];
  const { data: equipe } = await admin.from("loja_equipe").select("id, nome, loja").eq("portal_id", portal.id).eq("ativo", true).not("vez_token", "is", null);
  if (!(equipe ?? []).length) return 0;
  const { data: lidos } = await admin.from("loja_pos_venda_lido").select("loja, dia, assinatura").eq("portal_id", portal.id).gte("dia", de);
  let feitos = 0;
  const semLista: string[] = [];
  let temSistema = false;
  for (const loja of lojas) {
    const comArquivo = await diasComArquivo(admin, portal.id, loja, de, ate);
    if (Object.keys(comArquivo).length) temSistema = true;
    for (const [dia, assinatura] of Object.entries(comArquivo).sort()) {
      if (forcar && dia !== forcar) continue;
      if (!reler && (lidos ?? []).some((l) => l.loja === pastaDaLoja(loja) && l.dia === dia && l.assinatura === assinatura)) continue;
      // Dois arquivos subidos juntos chamam o pós-venda duas vezes para o mesmo dia: confere de novo no banco e marca
      // "lendo" antes de chamar o modelo, para a segunda chamada não ler (e pagar) o mesmo dia outra vez.
      if (!reler) {
        const { data: agora } = await admin.from("loja_pos_venda_lido").select("assinatura").eq("portal_id", portal.id).eq("loja", pastaDaLoja(loja)).eq("dia", dia).maybeSingle();
        if (agora?.assinatura === assinatura) continue;
      }
      await admin.from("loja_pos_venda_lido").upsert({ portal_id: portal.id, loja: pastaDaLoja(loja), dia, assinatura, vendas: 0, criados: 0, erro: "lendo", lido_em: new Date().toISOString() });
      try {
        const r = await posVendaDia(admin, portal, loja, dia, equipe!);
        feitos += r.feitos;
        await admin.from("loja_pos_venda_lido").upsert({ portal_id: portal.id, loja: pastaDaLoja(loja), dia, assinatura, vendas: r.vendas, criados: r.feitos, erro: null, lido_em: new Date().toISOString() });
      } catch (e) {
        // Sem loop que gera custo (regra 6): falhou, fica registrado como lido com o erro e não tenta de novo sozinho.
        // Relê só se a loja trocar os arquivos do dia ou se a equipe pedir o dia de novo ({ dia, reler: true }).
        console.error("pós-venda", portal.id, loja, dia, (e as Error).message);
        await admin.from("loja_pos_venda_lido").upsert({ portal_id: portal.id, loja: pastaDaLoja(loja), dia, assinatura, vendas: 0, criados: 0, erro: (e as Error).message.slice(0, 500), lido_em: new Date().toISOString() });
      }
    }
    // Dia com caixa lançado, com venda, sem relatório e sem "Quem comprou hoje": o pós-venda não tem de onde sair.
    let q = admin.from("loja_caixa").select("dia, loja, vendas, vendedoras").eq("portal_id", portal.id).gte("dia", soma(hoje(), -3)).lte("dia", soma(hoje(), -1)).gt("vendas", 0);
    if (loja) q = q.eq("loja", loja);
    const { data: caixas } = await q;
    // Pós-venda que já saiu daquele dia (ex.: a equipe lançou pelo relatório que a loja mandou por fora) também vale.
    const { data: feitosJa } = await admin.from("loja_chamar").select("resumo").eq("portal_id", portal.id).eq("tipo", "pos_venda")
      .gte("created_at", `${soma(hoje(), -10)}T00:00:00Z`).ilike("mensagem", `%da ${loja || portal.loja}.%`);
    for (const c of caixas ?? []) {
      const clientes = Array.isArray(c.vendedoras) && c.vendedoras.some((v: { clientes?: unknown[] }) => Array.isArray(v?.clientes) && v.clientes.length);
      const saiu = (feitosJa ?? []).some((f) => (f.resumo ?? "").includes(ddmm(c.dia)));
      if (!comArquivo[c.dia] && !clientes && !saiu) semLista.push(`${ddmm(c.dia)}${loja ? ` (${loja})` : ""}`);
    }
  }
  // Lembrete para a equipe só de loja que manda relatório do sistema (quem digita o caixa à mão usa "Quem comprou hoje").
  if (temSistema && semLista.length) {
    const texto = `${portal.loja}: falta a lista de vendas do sistema no caixa de ${semLista.sort().join(", ")}. Sem ela, o pós-venda das vendedoras não sai.`;
    const { data: aberto } = await admin.from("equipe_lembretes").select("id, texto").eq("portal_id", portal.id).eq("criado_por", POR).eq("feito", false).limit(1);
    if (aberto?.[0]) { if (aberto[0].texto !== texto) await admin.from("equipe_lembretes").update({ texto, quando: hoje() }).eq("id", aberto[0].id); }
    else await admin.from("equipe_lembretes").insert({ portal_id: portal.id, texto, quando: hoje(), criado_por: POR, link: "/gestao/caixa" });
  }
  return feitos;
}

async function rodada(admin: SupabaseClient, portalId?: string, dia?: string, resgate = false, reler = false) {
  const forcar = dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : null;
  const de = forcar ?? soma(hoje(), -7), ate = forcar ?? hoje();
  let q = admin.from("portais").select("id, loja, lojas").eq("ativo", true);
  if (portalId) q = q.eq("id", portalId);
  const { data: portais } = await q;
  let total = 0;
  for (const p of portais ?? []) {
    try { total += await posVenda(admin, p as { id: string; loja: string; lojas: string[] | null }, de, ate, forcar, reler); } catch (e) { console.error(p.id, (e as Error).message); }
    if (resgate) await admin.rpc("chamar_resgate_do_dia", { p_portal: p.id });
  }
  return total;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cfg } = await admin.rpc("push_config");
  if (!cfg?.aviso_chave || req.headers.get("x-aviso") !== cfg.aviso_chave) return json({ erro: "Só o agendamento roda o pós-venda." }, 403);
  const corpo = await req.json().catch(() => ({}));
  // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
  EdgeRuntime.waitUntil(rodada(admin, corpo?.portal_id, corpo?.dia, !!corpo?.resgate, !!corpo?.reler).then((n) => console.log("pós-venda criados", n)).catch((e) => console.error(e)));
  return json({ ok: true }, 202);
});
