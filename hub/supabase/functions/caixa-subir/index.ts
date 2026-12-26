// A equipe lança um relatório de uma loja que chegou por fora (WhatsApp, e-mail, Drive):
// guarda o arquivo na pasta do dia, igual a loja faria no Fechamento, para o pipeline ler
// (caixa_N → porteiro arquivo-recebido; estoque_linha, lista_vendas, crediario_semana, mais_vendidos, vendas_cliente → relatorio-ler).
// Só pelo banco (chave x-aviso). Corpo: { caminho: "<portal>/gestao/<pasta-da-loja>/<dia>/<slot>__<nome>", e
//   base64 + tipo  (o arquivo vem junto), ou
//   drive_id       (o Hub baixa do Drive com a conta de serviço, só leitura; o arquivo tem de estar na pasta interna
//                   da loja do caminho, e o documento "Acessos" é recusado), ou
//   link: true     (devolve um link de envio de uso único para o caminho; o arquivo vai por PUT nesse link), ou
//   baixar: true   (devolve um link de leitura de 10 minutos de um arquivo já guardado em <portal>/gestao/) }.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { "Content-Type": "application/json" } });
// Pasta do dia (AAAA-MM-DD) para tudo; pasta do mês (AAAA-MM) só para relatório de vendas por produto do mês inteiro.
const CAMINHO = /^([0-9a-f-]{36})\/gestao\/[a-z0-9-]+\/(?:\d{4}-\d{2}-\d{2}\/(?:caixa_\d|estoque_linha|lista_vendas|crediario_semana|mais_vendidos|vendas_cliente)|\d{4}-\d{2}\/mais_vendidos)__[\w.\-]+$/;
const MAX = 20 * 1024 * 1024;

const b64url = (x: string | ArrayBuffer) => {
  const bytes = typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x);
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** Acesso de leitura ao Drive com a conta de serviço do Hub (a mesma da Agenda e da drive-importar). */
async function acessoDrive(admin: SupabaseClient) {
  let segredo = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (!segredo) segredo = (await admin.from("chaves_internas").select("valor").eq("nome", "google_agenda").maybeSingle()).data?.valor ?? undefined;
  if (!segredo) throw new Error("Falta a chave do Google do Hub.");
  const conta = JSON.parse(segredo) as { client_email: string; private_key: string };
  const agora = Math.floor(Date.now() / 1000);
  const cab = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = b64url(JSON.stringify({ iss: conta.client_email, scope: "https://www.googleapis.com/auth/drive.readonly", aud: "https://oauth2.googleapis.com/token", iat: agora, exp: agora + 3600 }));
  const pem = conta.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const chave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const assinatura = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(`${cab}.${corpo}`));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cab}.${corpo}.${b64url(assinatura)}` }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(j.error_description ?? "O Google não liberou o acesso.");
  return { token: j.access_token as string, email: conta.client_email };
}

type Meta = { id: string; name: string; mimeType: string; size?: string; parents?: string[] };
async function meta(token: string, id: string): Promise<Meta> {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,name,mimeType,size,parents&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message ?? "Arquivo não encontrado no Drive.");
  return j as Meta;
}

/** Baixa do Drive só se o arquivo estiver dentro da pasta interna da loja (até 6 níveis). */
async function baixarDoDrive(admin: SupabaseClient, portal: string, driveId: string) {
  const { data: ficha } = await admin.from("fichas").select("pasta_interna").eq("portal_id", portal).maybeSingle();
  const pasta = String(ficha?.pasta_interna ?? "").match(/folders\/([A-Za-z0-9_-]+)/)?.[1];
  if (!pasta) throw new Error("Esta loja não tem a pasta interna do Drive na ficha.");
  const { token } = await acessoDrive(admin);
  const arq = await meta(token, driveId);
  if (/acessos/i.test(arq.name)) throw new Error("Arquivo recusado.");
  if (arq.mimeType.startsWith("application/vnd.google-apps.")) throw new Error("Documento nativo do Google: mande em PDF ou planilha.");
  if (Number(arq.size ?? 0) > MAX) throw new Error("O arquivo passa de 20 MB.");
  let atual = arq.parents ?? [], achou = false;
  for (let nivel = 0; nivel < 6 && atual.length && !achou; nivel++) {
    if (atual.includes(pasta)) { achou = true; break; }
    atual = (await meta(token, atual[0])).parents ?? [];
  }
  if (!achou) throw new Error("O arquivo não está na pasta interna desta loja.");
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${driveId}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error("O Drive não liberou o download.");
  return { bin: new Uint8Array(await r.arrayBuffer()), tipo: arq.mimeType };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cfg } = await admin.rpc("push_config");
  if (!cfg?.aviso_chave || req.headers.get("x-aviso") !== cfg.aviso_chave) return json({ erro: "Só pelo banco." }, 403);
  const { caminho, base64, tipo, drive_id, link, baixar } = await req.json().catch(() => ({}));
  const m = typeof caminho === "string" ? CAMINHO.exec(caminho) : null;
  // baixar: link de leitura (10 minutos) de um arquivo já guardado na pasta da gestão, para a equipe conferir o que o Hub leu.
  if (typeof caminho === "string" && /^[0-9a-f-]{36}\/gestao\//.test(caminho) && baixar === true) {
    const { data, error } = await admin.storage.from("relatorios").createSignedUrl(caminho, 600);
    return error ? json({ erro: error.message }, 404) : json({ ok: true, baixar_em: data.signedUrl });
  }
  // link: devolve um link de envio de uso único (vale 2 horas) só para este caminho, para arquivo grande que não cabe no corpo.
  if (m && link === true) {
    const { data, error } = await admin.storage.from("relatorios").createSignedUploadUrl(caminho);
    return error ? json({ erro: error.message }, 500) : json({ ok: true, caminho, enviar_em: data.signedUrl });
  }
  if (!m || (typeof base64 !== "string" && typeof drive_id !== "string")) return json({ erro: "caminho ou arquivo inválido" }, 400);
  let bin: Uint8Array, contentType = tipo || "application/pdf";
  if (typeof base64 === "string") bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  else {
    try { const d = await baixarDoDrive(admin, m[1], drive_id); bin = d.bin; contentType = d.tipo || contentType; }
    catch (e) { return json({ erro: (e as Error).message }, 400); }
  }
  const { error } = await admin.storage.from("relatorios").upload(caminho, bin, { contentType, upsert: false });
  return error ? json({ erro: error.message }, 500) : json({ ok: true, caminho });
});
