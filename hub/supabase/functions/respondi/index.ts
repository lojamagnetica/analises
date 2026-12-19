// Recebimento do Respondi (webhook nativo, sem Zapier).
// Endereço: .../functions/v1/respondi?f=<funil>&k=<chave>. O Respondi manda um POST com JSON (form + respondent + answers).
// O Respondi não assina o envio, então a chave vai no próprio endereço (hub_config 'respondi_webhook_chave').
// Toda a regra (lead na etapa certa, sem duplicar pelo WhatsApp, tarefa do dono, temperatura) fica no banco: respondi_receber().
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const u = new URL(req.url);
  if (req.method === "GET") return json({ ok: true, mensagem: "Endereço do Respondi no Hub. O formulário manda as respostas por POST." });
  if (req.method !== "POST") return json({ ok: false }, 405);

  const { data: cfg } = await sb.from("hub_config").select("valor").eq("chave", "respondi_webhook_chave").maybeSingle();
  const chave = typeof cfg?.valor === "string" ? cfg.valor : "";
  if (!chave || u.searchParams.get("k") !== chave) return json({ ok: false, erro: "chave inválida" }, 401);

  const funil = (u.searchParams.get("f") ?? "").trim();
  let corpo: unknown;
  try {
    const texto = await req.text();
    corpo = texto.trim().startsWith("{") ? JSON.parse(texto) : Object.fromEntries(new URLSearchParams(texto));
  } catch { return json({ ok: false, erro: "corpo não é JSON" }, 400); }

  const { data, error } = await sb.rpc("respondi_receber", { p: corpo, p_funil: funil });
  if (error) { console.error("respondi_receber", error.message); return json({ ok: false, erro: error.message }, 500); }
  return json(data);
});
