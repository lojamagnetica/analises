// Foto do card com manequim invisível: recebe a foto comum da peça e devolve a peça com volume, como se estivesse
// vestida num manequim invisível, no fundo de produto da marca da loja. Três passos:
//   1) confere se a foto serve (peça inteira, uma peça ou conjunto) e descreve os detalhes que não podem mudar;
//   2) gera a imagem no Google (Gemini);
//   3) compara a gerada com a original e devolve as diferenças que achou, para a loja ver antes de aprovar.
// Nada é publicado aqui: quem aprova é a loja, na prévia. Precisa de GEMINI_API_KEY; sem ela, o Hub segue com a foto original.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const GOOGLE = Deno.env.get("GEMINI_API_KEY");
const MODELO = "claude-opus-5-5";
const MODELO_FOTO = Deno.env.get("FOTO_MODELO") || "gemini-3-pro-image";
const CREME = "#FEFAF1";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

const imagem = (data: string, tipo = "image/jpeg") => ({ type: "image", source: { type: "base64", media_type: tipo, data } });

async function perguntar(schema: unknown, conteudo: unknown[]) {
  const client = new Anthropic({ apiKey: CHAVE });
  const r = await client.beta.messages.stream({
    model: MODELO, max_tokens: 3000,
    betas: ["server-side-fallback-2026-07-01"],
    // @ts-ignore: fallbacks "default" ainda pode não estar no tipo do SDK
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: conteudo as never }],
  }).finalMessage();
  const b = r.content.find((x) => x.type === "text");
  if (!b || b.type !== "text") throw new Error("A conferência da foto não respondeu.");
  return JSON.parse(b.text);
}

const ESQUEMA_ANTES = {
  type: "object", additionalProperties: false, required: ["serve", "motivo", "tipo", "detalhes"],
  properties: { serve: { type: "boolean" }, motivo: { type: "string" }, tipo: { type: "string", enum: ["roupa", "acessorio"] }, detalhes: { type: "string" } },
};
const ESQUEMA_DEPOIS = {
  type: "object", additionalProperties: false, required: ["diferencas"],
  properties: { diferencas: { type: "array", items: { type: "string" } } },
};

function pedido(tipo: string, detalhes: string, fundo: string, corrigir: string[]) {
  const efeito = tipo === "roupa"
    ? `Create a professional e-commerce GHOST MANNEQUIN (invisible mannequin) photo of this exact clothing. It must look worn by an invisible body: real 3D volume in shoulders, bust, waist and hips, natural drape, hollow neckline and sleeves showing the inside of the garment where it would be visible. If the photo has a full outfit, keep all its pieces.`
    : `Create a professional e-commerce product photo of this exact accessory, with its natural 3D shape.`;
  return `${efeito}
Remove any person, skin, hair, hanger, visible mannequin, hand, furniture and props.
THE PRODUCT MUST NOT CHANGE. Same color and tone, same print with the same motifs, scale and placement, same neckline shape, sleeves, length, closures, seams, trims, fabric and texture. Never add, remove, restyle or improve anything. Do not invent labels, tags, logos or text.
Details to preserve: ${detalhes}
Front view, straight, centered, the whole product visible with even margins, soft even studio light.
Background: one single flat solid color, exactly ${fundo}, edge to edge: no gradient, no vignette, no floor, no cast shadow.
${corrigir.length ? `A previous attempt got these points wrong. Match the source photo on them:\n- ${corrigir.join("\n- ")}` : ""}`;
}

/** A cota de fotos automáticas (hub_config `fotos_tratadas`): por loja no mês, com exceção por loja, e o teto do Hub inteiro.
 *  Refazer conta: cada imagem gerada custa. O mês vira à meia-noite de Recife (UTC-3). */
// deno-lint-ignore no-explicit-any
async function cotaDoMes(admin: any, portalId: string) {
  const { data: cfg, error: e0 } = await admin.from("hub_config").select("valor").eq("chave", "fotos_tratadas").maybeSingle();
  const v = (cfg?.valor ?? {}) as { por_loja?: number; lojas?: Record<string, number>; teto?: number };
  const limite = Number(v.lojas?.[portalId] ?? v.por_loja ?? 30), teto = Number(v.teto ?? 810);
  const agora = new Date(Date.now() - 3 * 36e5);
  const inicio = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1, 3)).toISOString();
  const contar = () => admin.from("loja_fotos_peca_uso").select("id", { count: "exact", head: true }).gte("created_at", inicio);
  const [loja, hub] = await Promise.all([contar().eq("portal_id", portalId), contar()]);
  // Sem conseguir contar, não gera: o gasto nunca corre sem controle.
  if (e0 || loja.error || hub.error) throw new Error("não contou a cota");
  const sobra = Math.min(limite - (loja.count ?? 0), teto - (hub.count ?? 0));
  return { restam: Math.max(0, sobra), passou: sobra < 0 };
}
const SEM_COTA = "As fotos automáticas deste mês acabaram.";

/** A imagem final da resposta do Google (as dos passos de rascunho ficam de fora). */
// deno-lint-ignore no-explicit-any
function imagemDaResposta(r: any): { data: string; tipo: string } | null {
  if (r?.output_image?.data) return { data: r.output_image.data, tipo: r.output_image.mime_type ?? "image/png" };
  for (const p of [...(r?.steps ?? [])].reverse()) {
    if (p?.type !== "model_output") continue;
    for (const c of [...(p.content ?? [])].reverse()) if (c?.type === "image" && c.data) return { data: c.data, tipo: c.mime_type ?? "image/png" };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const usuario = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const corpo = await req.json().catch(() => ({}));
  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  if (corpo.consulta) {
    if (!GOOGLE || !CHAVE) return json({ ligado: false });
    const { data: pode } = await usuario.rpc("pode_ver", { p: corpo.portal_id ?? null });
    if (pode !== true) return json({ ligado: false });
    try { return json({ ligado: true, restam: (await cotaDoMes(admin, String(corpo.portal_id))).restam }); }
    catch { return json({ ligado: true, restam: 0 }); }
  }
  if (!GOOGLE || !CHAVE) return json({ erro: "O tratamento da foto ainda não está ligado." }, 412);

  // A linha só vem se quem chamou pode ver esta loja (RLS).
  const { data: foto } = await usuario.from("loja_fotos_peca").select("id, portal_id").eq("id", String(corpo.foto_id ?? "")).maybeSingle();
  if (!foto) return json({ erro: "Foto não encontrada." }, 404);
  const original = String(corpo.imagem ?? "");
  if (!original || original.length > 8_000_000) return json({ erro: "A foto está grande demais." }, 413);
  const corrigir = (Array.isArray(corpo.corrigir) ? corpo.corrigir : []).slice(0, 6).map((x: unknown) => String(x).slice(0, 200));

  const { data: kit } = await admin.from("loja_marca_kit").select("identidade").eq("portal_id", foto.portal_id).maybeSingle();
  const cor = String((kit?.identidade as { fundo_produto?: string } | null)?.fundo_produto ?? "");
  const fundo = /^#[0-9a-f]{6}$/i.test(cor) ? cor.toUpperCase() : CREME;

  try {
    if ((await cotaDoMes(admin, foto.portal_id)).restam < 1) return json({ erro: SEM_COTA, sem_cota: true }, 429);
    const antes = await perguntar(ESQUEMA_ANTES, [
      imagem(original),
      { type: "text", text: `Esta foto foi enviada por uma loja de moda para virar foto de produto com efeito manequim invisível, sem mudar nada na peça.
"serve": false quando não há uma peça de roupa, calçado ou acessório como assunto, quando há várias peças soltas sem formar um look, ou quando uma parte importante está cortada, coberta ou fora da foto (barra, manga, decote, lateral): completar seria inventar. Em pessoa vestindo a peça, serve se a peça aparece inteira.
"motivo": se não serve, uma frase curta em português para a lojista, dizendo como tirar a foto certa. Se serve, vazio.
"tipo": roupa ou acessorio (bolsa, calçado, óculos, joia, chapéu).
"detalhes": em inglês, tudo o que não pode mudar: cor exata, estampa e onde ficam os motivos, formato do decote, mangas, comprimento, fechamentos, botões (quantos), costuras, aplicações, tecido.` },
    ]);
    if (!antes.serve) return json({ ok: false, recusa: antes.motivo || "Tire a foto com a peça inteira aparecendo." });

    // Reserva a vaga antes de gerar e confere de novo: duas fotos ao mesmo tempo não passam da cota.
    const { data: vaga, error: erroVaga } = await admin.from("loja_fotos_peca_uso").insert({ portal_id: foto.portal_id, foto_id: foto.id, modelo: MODELO_FOTO }).select("id").single();
    if (erroVaga || !vaga) throw new Error("não reservou a vaga");
    const devolver = () => admin.from("loja_fotos_peca_uso").delete().eq("id", vaga.id);
    const cota = await cotaDoMes(admin, foto.portal_id);
    if (cota.passou) { await devolver(); return json({ erro: SEM_COTA, sem_cota: true }, 429); }

    const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": GOOGLE, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(100_000),
      body: JSON.stringify({
        model: MODELO_FOTO,
        input: [{ type: "text", text: pedido(antes.tipo, antes.detalhes, fundo, corrigir) }, { type: "image", mime_type: "image/jpeg", data: original }],
        response_format: { type: "image", aspect_ratio: "4:5", image_size: "2K" },
      }),
    });
    if (!resp.ok) {
      await devolver(); // não gerou: não gasta a cota
      console.error("google", resp.status, (await resp.text()).slice(0, 500));
      return json({ erro: "O serviço de imagem não respondeu. Tente de novo em alguns minutos ou use a original." }, 502);
    }
    const gerada = imagemDaResposta(await resp.json());
    if (!gerada) return json({ erro: "A imagem não saiu desta vez. Toque em Refazer ou use a original." }, 502);

    // A conferência que falha não derruba a foto: a loja é avisada de que precisa comparar sozinha.
    let diferencas: string[] = [], conferida = true;
    try {
      const depois = await perguntar(ESQUEMA_DEPOIS, [
        { type: "text", text: "Foto original:" }, imagem(original),
        { type: "text", text: "Foto tratada:" }, imagem(gerada.data, gerada.tipo),
        { type: "text", text: `A segunda foto deveria mostrar exatamente a mesma peça, só com outro fundo e com volume de manequim invisível. Liste em "diferencas" o que mudou NA PEÇA: cor, estampa (motivos, tamanho, posição), decote, mangas, comprimento, botões e fechamentos, costuras, aplicações, tecido, etiqueta ou texto inventado, parte que não aparecia na original. Uma frase curta por item, em português simples, para a lojista ("O decote era redondo e ficou em V"). Não liste luz, dobras, ângulo, fundo, cabide ou pessoa retirados. Se nada mudou, lista vazia.` },
      ]);
      diferencas = depois.diferencas.slice(0, 6);
    } catch (e) { console.error("conferência", (e as Error).message); conferida = false; }
    await admin.from("loja_fotos_peca").update({ fundo, diferencas, updated_at: new Date().toISOString() }).eq("id", foto.id);
    return json({ ok: true, imagem: gerada.data, tipo: gerada.tipo, fundo, diferencas, conferida, restam: cota.restam });
  } catch (e) {
    console.error("foto-manequim", (e as Error).message);
    return json({ erro: "Não consegui tratar a foto agora. Tente de novo ou use a original." }, 500);
  }
});
