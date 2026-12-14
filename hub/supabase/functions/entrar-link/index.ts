// Abre o link fixo da vendedora (acesso_link): confere o link e devolve um código de entrada de uso único,
// que a página /entrar troca pela sessão. O link pessoal não vence; o código, sim (é gerado na hora do toque).
// Só vale para conta marcada como vendedora (ou gerente, o link gerencial) e ainda ligada ao mesmo portal. Não manda e-mail.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });
const NAO_VALE = "Este link não vale mais. Peça o seu link para a gestora.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const { t } = await req.json().catch(() => ({}));
  const token = String(t ?? "");
  if (!/^[0-9a-f-]{36}$/.test(token)) return json({ erro: NAO_VALE }, 400);

  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: link } = await admin.from("acesso_link").select("user_id, portal_id").eq("token", token).maybeSingle();
  if (!link) return json({ erro: NAO_VALE }, 404);
  const { data: perfil } = await admin.from("perfis").select("portal_id, vendedora, gerente, papel").eq("id", link.user_id).maybeSingle();
  if (!perfil || perfil.papel === "equipe" || !(perfil.vendedora || perfil.gerente) || perfil.portal_id !== link.portal_id) return json({ erro: NAO_VALE }, 403);

  const { data: u } = await admin.auth.admin.getUserById(link.user_id);
  const email = u?.user?.email;
  if (!email) return json({ erro: NAO_VALE }, 404);
  const r = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const hash = r.data?.properties?.hashed_token;
  if (!hash) return json({ erro: r.error?.message ?? "Não foi possível entrar agora. Tente de novo." }, 400);
  await admin.from("acesso_link").update({ usado_em: new Date().toISOString() }).eq("user_id", link.user_id);
  return json({ token_hash: hash });
});
