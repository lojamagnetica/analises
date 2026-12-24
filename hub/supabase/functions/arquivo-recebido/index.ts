// O porteiro dos arquivos do caixa: roda na hora em que a loja sobe um arquivo de caixa (gatilho no banco, migração 0268).
// 1) Loja com mais de uma marca: confere pelas vendedoras do arquivo se ele está na loja certa; se não, passa para a pasta certa.
// 2) Lança o caixa do dia pelo arquivo (caixa-arquivos) e gera o pós-venda das vendedoras (pos-venda), sem esperar as rodadas fixas.
// 3) Lê os números do arquivo (relatorio-ler): produtos vendidos e clientes que compraram (Carteira viva).
// Só o banco chama (chave x-aviso). Corpo: { caminho } = caminho do arquivo no balde "relatorios".
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { comLoja, registrarCusto } from "../_shared/custo.ts";
import { chamarComPiloto, reserva } from "../_shared/modelo.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const MODELO = "claude-opus-5-5";
const BALDE = "relatorios";
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { "Content-Type": "application/json" } });
const pastaDaLoja = (loja: string) => (loja.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "geral");
const raiz = (s: string) => (s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^[^\s]*\./, "").trim().split(/\s+/)[0] ?? "").replace(/(.)\1+/g, "$1");
const mesma = (a: string, b: string) => { const x = raiz(a), y = raiz(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x)))); };

/** As vendedoras que aparecem no arquivo (para saber de qual loja ele é). */
async function vendedorasDoArquivo(admin: SupabaseClient, caminho: string): Promise<string[]> {
  if (!CHAVE) return [];
  const { data: b } = await admin.storage.from(BALDE).download(caminho);
  if (!b) return [];
  const nome = caminho.toLowerCase(), tipo = b.type || "";
  const buf = new Uint8Array(await b.arrayBuffer());
  if (buf.length > 15 * 1024 * 1024) return [];
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  let bloco: unknown;
  if (tipo === "application/pdf" || nome.endsWith(".pdf")) bloco = { type: "document", source: { type: "base64", media_type: "application/pdf", data: btoa(s) } };
  else if (/\.(png|jpe?g|webp|gif)$/.test(nome) || tipo.startsWith("image/")) bloco = { type: "image", source: { type: "base64", media_type: tipo.startsWith("image/") ? tipo.replace("image/jpg", "image/jpeg") : nome.endsWith(".png") ? "image/png" : "image/jpeg", data: btoa(s) } };
  else return [];
  const client = new Anthropic({ apiKey: CHAVE });
  const r = await chamarComPiloto({ analise: "separar_caixa_por_loja", portal_id: caminho.split("/")[0], padrao: MODELO, chamar: (modelo) => client.beta.messages.stream({
    model: modelo, max_tokens: 800, ...reserva(modelo),
    output_config: { effort: "low", format: { type: "json_schema", schema: { type: "object", additionalProperties: false, required: ["vendedoras"], properties: { vendedoras: { type: "array", items: { type: "string" } } } } } },
    system: "Você lê um relatório de vendas de loja de moda. Liste os nomes das vendedoras (ou logins de vendedor) que fizeram vendas, sem repetir. Não invente.",
    messages: [{ role: "user", content: [bloco, { type: "text", text: "Responda só com o JSON pedido." }] as never }],
  } as never).finalMessage() });
  await registrarCusto({ portal_id: caminho.split("/")[0], analise: "separar_caixa_por_loja", etapa: null, modelo: r.model, uso: r.usage });
  const t = r.content.find((x) => x.type === "text");
  return t && t.type === "text" ? ((JSON.parse(t.text) as { vendedoras: string[] }).vendedoras ?? []) : [];
}

async function receber(admin: SupabaseClient, caminho: string, chave: string) {
  const m = /^([0-9a-f-]{36})\/gestao\/([^/]+)\/(\d{4}-\d{2}-\d{2})\/(caixa_[^/]+)$/.exec(caminho);
  if (!m) return;
  const [, portalId, pasta, dia, arquivo] = m;
  const { data: portal } = await admin.from("portais").select("id, lojas").eq("id", portalId).single();
  if (!portal) return;
  let final = caminho;
  const lojas: string[] = portal.lojas ?? [];
  if (lojas.length > 1) {
    // Conferência da loja: o arquivo é da loja da pasta? Pelas vendedoras que têm loja definida no time.
    const { data: equipe } = await admin.from("loja_equipe").select("nome, loja").eq("portal_id", portalId).eq("ativo", true).not("loja", "is", null);
    const nomes = await vendedorasDoArquivo(admin, caminho).catch((e) => { console.error("ler vendedoras", (e as Error).message); return [] as string[]; });
    const conta: Record<string, number> = {};
    for (const n of nomes) { const p = (equipe ?? []).find((e) => mesma(e.nome, n)); if (p?.loja) conta[p.loja] = (conta[p.loja] ?? 0) + 1; }
    const daPasta = lojas.find((l) => pastaDaLoja(l) === pasta);
    const outras = Object.keys(conta).filter((l) => l !== daPasta);
    // Só muda de pasta quando NENHUMA vendedora do arquivo é da loja da pasta e todas são de uma única outra loja.
    if (daPasta && !conta[daPasta] && outras.length === 1) {
      const destino = `${portalId}/gestao/${pastaDaLoja(outras[0])}/${dia}/${arquivo}`;
      const { error } = await admin.storage.from(BALDE).move(caminho, destino);
      if (error) console.error("mover", caminho, error.message);
      else { final = destino; console.log("arquivo passou para a loja certa", caminho, "→", outras[0]); }
    }
  }
  console.log("arquivo recebido", final);
  const chamar = (fn: string, corpo: unknown) => fetch(`${URL}/functions/v1/${fn}`, { method: "POST", headers: { "Content-Type": "application/json", "x-aviso": chave }, body: JSON.stringify(corpo) }).catch((e) => console.error(fn, e));
  // Caixa do dia (cria o dia só com arquivo ou completa o que falta) e pós-venda do dia (relê o dia mesmo se já leu).
  // Os números do arquivo (produtos vendidos, clientes da Carteira): relatorio-ler, com o caminho final (depois de mudar de loja).
  await Promise.all([chamar("caixa-arquivos", { rodada: true, portal_id: portalId, desde: dia }), chamar("pos-venda", { portal_id: portalId, dia }), chamar("relatorio-ler", { caminho: final })]);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cfg } = await admin.rpc("push_config");
  if (!cfg?.aviso_chave || req.headers.get("x-aviso") !== cfg.aviso_chave) return json({ erro: "Só o Hub chama o porteiro." }, 403);
  const corpo = await req.json().catch(() => ({}));
  const caminho = String(corpo?.caminho ?? "");
  // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
  EdgeRuntime.waitUntil(receber(admin, caminho, cfg.aviso_chave).catch((e) => console.error(e)));
  return json({ ok: true }, 202);
});
