// A equipe lança o caixa de uma loja com o relatório que a loja mandou por fora (WhatsApp, e-mail):
// guarda o arquivo na pasta do dia, igual a loja faria no Fechamento de caixa, para o agente do caixa e o pós-venda lerem.
// Só pelo banco (chave x-aviso): { caminho: "<portal>/gestao/<pasta-da-loja>/<dia>/caixa_N__<nome>", base64, tipo }.
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cfg } = await admin.rpc("push_config");
  if (!cfg?.aviso_chave || req.headers.get("x-aviso") !== cfg.aviso_chave) return json({ erro: "Só pelo banco." }, 403);
  const { caminho, base64, tipo } = await req.json().catch(() => ({}));
  if (typeof caminho !== "string" || !/^[0-9a-f-]{36}\/gestao\/[a-z0-9-]+\/\d{4}-\d{2}-\d{2}\/caixa_\d__[\w.\-]+$/.test(caminho) || typeof base64 !== "string")
    return json({ erro: "caminho ou arquivo inválido" }, 400);
  const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const { error } = await admin.storage.from("relatorios").upload(caminho, bin, { contentType: tipo || "application/pdf", upsert: false });
  return error ? json({ erro: error.message }, 500) : json({ ok: true, caminho });
});
