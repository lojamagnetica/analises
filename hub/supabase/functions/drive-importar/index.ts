// Traz para o Hub os documentos da pasta da mentorada no Drive (fichas.pasta_interna), para os agentes lerem.
// Usa a conta de serviço do Google do Hub (a mesma da Agenda), só leitura: a pasta precisa estar compartilhada com ela.
// Planilha do Google vira Excel, documento e apresentação viram PDF; vídeo, áudio e a pasta de fotos ficam de fora.
// Os arquivos entram em relatorios/<portal>/drive-<id>-<nome> e não se repetem numa nova importação. Só quem monta (Camilla e CS) chama.
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument } from "npm:pdf-lib@1.17.1";
import * as XLSX from "npm:xlsx@0.18.5";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MAX = 9 * 1024 * 1024;

const b64url = (x: string | ArrayBuffer) => {
  const bytes = typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x);
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** Troca a chave da conta de serviço por um acesso de leitura do Drive (vale 1 hora). */
async function acessoDrive(conta: { client_email: string; private_key: string }) {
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
  return j.access_token as string;
}

type ArquivoDrive = { id: string; name: string; mimeType: string; size?: string; caminho: string };

/** Lista os arquivos da pasta e das subpastas (até 3 níveis). */
async function listar(token: string, pasta: string, caminho = "", nivel = 0): Promise<ArquivoDrive[]> {
  const saida: ArquivoDrive[] = [];
  let pagina = "";
  do {
    const q = encodeURIComponent(`'${pasta}' in parents and trashed = false`);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,mimeType,size)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true${pagina ? `&pageToken=${pagina}` : ""}`, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message ?? "Não deu para ler a pasta do Drive.");
    for (const f of j.files ?? []) {
      // A pasta de fotos e vídeos da loja fica de fora: pesa e não ajuda o diagnóstico.
      if (f.mimeType === "application/vnd.google-apps.folder") { if (nivel < 3 && !/fotos|v[ií]deos/i.test(f.name)) saida.push(...await listar(token, f.id, `${caminho}${f.name}/`, nivel + 1)); }
      else saida.push({ ...f, caminho });
    }
    pagina = j.nextPageToken ?? "";
  } while (pagina);
  return saida;
}

const EXPORTA: Record<string, { mime: string; ext: string }> = {
  "application/vnd.google-apps.spreadsheet": { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: "xlsx" },
  "application/vnd.google-apps.document": { mime: "application/pdf", ext: "pdf" },
  "application/vnd.google-apps.presentation": { mime: "application/pdf", ext: "pdf" },
};
const LIDOS = /\.(pdf|docx|xlsx|xls|csv|txt|ods|png|jpe?g|webp|gif)$/i;
const limpar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").slice(0, 90);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  // Registro escolhido a dedo (equipe técnica, pelo banco com a chave interna "diagnostico"): cada arquivo vai para o destino certo
  // (pasta da semana ou do mês, para virar dado na data do relatório; contrato/ para o contrato). Nunca sobrescreve.
  // { registrar: [{ id, destino }] } traz do Drive; { copiar: [{ de, para }] } copia um arquivo que já está no Hub.
  const interno = req.headers.get("x-hub-interno");
  if (interno) {
    const { data: k } = await admin.from("chaves_internas").select("valor").eq("nome", "diagnostico").maybeSingle();
    if (!k?.valor || k.valor.length < 32 || k.valor !== interno) return json({ erro: "chave interna inválida" }, 403);
    const corpo = await req.json().catch(() => ({})) as { registrar?: { id: string; destino: string }[]; copiar?: { de: string; para: string }[]; texto?: string;
      dividir?: { id?: string; de?: string; destino: string; paginas?: number; linhas?: number; lista?: boolean; data?: string } };
    const valido = (c: string) => /^[0-9a-f-]{36}\/[^.]/.test(c) && !c.includes("..");
    // { texto: caminho }: devolve o conteúdo de uma planilha CSV/TXT já guardada (para importar a carteira com conferência).
    if (corpo.texto) {
      if (!valido(corpo.texto) || !/\.(csv|txt)$/i.test(corpo.texto)) return json({ erro: "só CSV ou TXT" }, 400);
      const { data: blob, error } = await admin.storage.from("relatorios").download(corpo.texto);
      if (error || !blob) return json({ erro: error?.message ?? "arquivo não encontrado" }, 404);
      return json({ ok: true, texto: (await blob.text()).slice(0, 1_500_000) });
    }
    const feitos: string[] = [], erros: string[] = [];
    // { dividir: { id | de, destino, paginas?, linhas? } }: arquivo grande demais (mais de 9 MB ou pesado para o leitor) entra em partes.
    // PDF: blocos de páginas; planilha: blocos de linhas (CSV com o cabeçalho em cada parte). Cada parte vai para destino_parteNN.
    // As partes entram na fila de leitura (loja_relatorios_lidos com motivo "fila: …"): o banco lê poucas por vez (relatorios_fila_andar).
    if (corpo.dividir) {
      const d = corpo.dividir;
      if (!valido(d.destino)) return json({ erro: "destino inválido" }, 400);
      let buf: Uint8Array; let nomeOrig = d.destino;
      if (d.de) {
        if (!valido(d.de)) return json({ erro: "origem inválida" }, 400);
        const { data: blob, error } = await admin.storage.from("relatorios").download(d.de);
        if (error || !blob) return json({ erro: error?.message ?? "arquivo não encontrado" }, 404);
        buf = new Uint8Array(await blob.arrayBuffer()); nomeOrig = d.de;
      } else {
        let segredoD = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
        if (!segredoD) segredoD = (await admin.from("chaves_internas").select("valor").eq("nome", "google_agenda").maybeSingle()).data?.valor ?? undefined;
        if (!segredoD || !d.id || !/^[A-Za-z0-9_-]{10,}$/.test(d.id)) return json({ erro: "falta o arquivo do Drive" }, 400);
        const tk = await acessoDrive(JSON.parse(segredoD));
        const r = await fetch(`https://www.googleapis.com/drive/v3/files/${d.id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${tk}` } });
        if (!r.ok) return json({ erro: "o Drive não liberou o download" }, 502);
        buf = new Uint8Array(await r.arrayBuffer());
      }
      const base = d.destino.replace(/\.[^./]+$/, "");
      const parte = (i: number, ext: string) => `${base}_parte${String(i + 1).padStart(2, "0")}.${ext}`;
      const portalId = d.destino.split("/")[0];
      const naFila = (c: string) => admin.from("loja_relatorios_lidos").upsert({ arquivo: c, portal_id: portalId, tipo: "outro", legivel: true, motivo: `fila: aguardando leitura${d.data ? ` · data ${d.data}` : ""}`, linhas: 0, lido_em: new Date().toISOString() }, { onConflict: "arquivo", ignoreDuplicates: !d.lista });
      // O original fica marcado como "lido em partes" (sai da fila de cortes).
      // Leitura total da LISTA de estoque (arquivo virtual "__lista"): o original continua como foi lido (os totais valem).
      const cortado = () => d.lista
        ? admin.from("loja_relatorios_lidos").upsert({ arquivo: d.destino, portal_id: portalId, tipo: "estoque", legivel: true, motivo: "Lista do estoque em leitura total (partes _parteNN).", linhas: 0, lido_em: new Date().toISOString() })
        : d.de ? admin.from("loja_relatorios_lidos").upsert({ arquivo: d.de, portal_id: portalId, tipo: "outro", legivel: true, motivo: "Grande demais para ler de uma vez: lido em partes (arquivos _parteNN).", linhas: 0, lido_em: new Date().toISOString() }) : Promise.resolve();
      if (/\.pdf$/i.test(nomeOrig) || (buf[0] === 0x25 && buf[1] === 0x50)) {
        const doc = await PDFDocument.load(buf, { updateMetadata: false, ignoreEncryption: true });
        const total = doc.getPageCount(), passo = Math.max(5, Math.min(200, d.paginas ?? 40));
        for (let i = 0, k = 0; i < total; i += passo, k++) {
          const novo = await PDFDocument.create();
          const pags = await novo.copyPages(doc, Array.from({ length: Math.min(passo, total - i) }, (_, j) => i + j));
          pags.forEach((pg) => novo.addPage(pg));
          const bytes = await novo.save();
          await naFila(parte(k, "pdf"));
          const { error } = await admin.storage.from("relatorios").upload(parte(k, "pdf"), bytes, { contentType: "application/pdf", upsert: !!d.lista });
          if (error) erros.push(`${parte(k, "pdf")}: ${error.message}`); else feitos.push(parte(k, "pdf"));
        }
        await cortado();
        return json({ ok: true, paginas: total, feitos, erros });
      }
      const wb = XLSX.read(buf, { type: "array" });
      const passo = Math.max(50, Math.min(5000, d.linhas ?? 400));
      let k = 0;
      for (const aba of wb.SheetNames) {
        const linhas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba], { header: 1, blankrows: false }) as unknown[][];
        if (!linhas.length) continue;
        const [cab, ...resto] = linhas;
        for (let i = 0; i < Math.max(1, resto.length); i += passo, k++) {
          const folha = XLSX.utils.aoa_to_sheet([cab, ...resto.slice(i, i + passo)]);
          const csv = `# ${aba}\n${XLSX.utils.sheet_to_csv(folha)}`;
          await naFila(parte(k, "csv"));
          const { error } = await admin.storage.from("relatorios").upload(parte(k, "csv"), new TextEncoder().encode(csv), { contentType: "text/csv", upsert: !!d.lista });
          if (error) erros.push(`${parte(k, "csv")}: ${error.message}`); else feitos.push(parte(k, "csv"));
        }
      }
      await cortado();
      return json({ ok: true, feitos, erros });
    }
    for (const c of corpo.copiar ?? []) {
      if (!valido(c.de) || !valido(c.para)) { erros.push(`${c.para}: caminho inválido`); continue; }
      const { error } = await admin.storage.from("relatorios").copy(c.de, c.para);
      if (error) erros.push(`${c.para}: ${error.message}`); else feitos.push(c.para);
    }
    if ((corpo.registrar ?? []).length) {
      let segredoI = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
      if (!segredoI) segredoI = (await admin.from("chaves_internas").select("valor").eq("nome", "google_agenda").maybeSingle()).data?.valor ?? undefined;
      if (!segredoI) return json({ erro: "Falta a chave do Google do Hub (a mesma da Agenda).", feitos, erros }, 500);
      let tk: string;
      try { tk = await acessoDrive(JSON.parse(segredoI)); } catch (e) { return json({ erro: `Google: ${(e as Error).message}`, feitos, erros }, 502); }
      for (const a of corpo.registrar ?? []) {
        if (!/^[A-Za-z0-9_-]{10,}$/.test(a.id) || !valido(a.destino)) { erros.push(`${a.destino}: id ou destino inválido`); continue; }
        const m = await fetch(`https://www.googleapis.com/drive/v3/files/${a.id}?fields=name,mimeType,size&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${tk}` } });
        const meta = await m.json();
        if (!m.ok) { erros.push(`${a.destino}: o Drive não mostrou o arquivo (${meta.error?.message ?? m.status})`); continue; }
        const exp = EXPORTA[meta.mimeType];
        const url = exp
          ? `https://www.googleapis.com/drive/v3/files/${a.id}/export?mimeType=${encodeURIComponent(exp.mime)}`
          : `https://www.googleapis.com/drive/v3/files/${a.id}?alt=media&supportsAllDrives=true`;
        const r = await fetch(url, { headers: { Authorization: `Bearer ${tk}` } });
        if (!r.ok) { erros.push(`${a.destino}: o Drive não liberou o download`); continue; }
        const buf = new Uint8Array(await r.arrayBuffer());
        if (buf.length > MAX) { erros.push(`${a.destino}: maior que 9 MB`); continue; }
        const { error } = await admin.storage.from("relatorios").upload(a.destino, buf, { contentType: exp?.mime ?? meta.mimeType, upsert: false });
        if (error) erros.push(`${a.destino}: ${error.message}`); else feitos.push(a.destino);
      }
    }
    return json({ ok: true, feitos, erros });
  }
  const usuario = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: monta } = await usuario.rpc("pode_montar");
  if (monta !== true) return json({ erro: "Só a Camilla e a CS importam do Drive." }, 403);

  let segredo = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (!segredo) segredo = (await admin.from("chaves_internas").select("valor").eq("nome", "google_agenda").maybeSingle()).data?.valor ?? undefined;
  if (!segredo) return json({ erro: "Falta a chave do Google do Hub (a mesma da Agenda)." }, 500);
  const conta = JSON.parse(segredo);

  const { portal_id } = await req.json().catch(() => ({}));
  const { data: ficha } = await admin.from("fichas").select("pasta_interna").eq("portal_id", String(portal_id ?? "")).maybeSingle();
  const pasta = String(ficha?.pasta_interna ?? "").match(/folders\/([A-Za-z0-9_-]+)/)?.[1];
  if (!pasta) return json({ erro: "Esta loja não tem a pasta interna do Drive na ficha (Editar portal › Pasta interna)." }, 400);

  let token: string;
  try { token = await acessoDrive(conta); } catch (e) { return json({ erro: `Google: ${(e as Error).message}`, email: conta.client_email }, 502); }

  let arquivos: ArquivoDrive[];
  try { arquivos = await listar(token, pasta); }
  catch (e) {
    const msg = (e as Error).message;
    return json({ erro: /not found|File not found/i.test(msg) ? `A pasta não está compartilhada com o Hub. Compartilhe a pasta (como Leitor) com ${conta.client_email} e tente de novo.` : `Drive: ${msg}`, email: conta.client_email }, 400);
  }

  const { data: ja } = await admin.storage.from("relatorios").list(portal_id, { limit: 1000 });
  const existentes = new Set((ja ?? []).map((x) => x.name.match(/^drive-([A-Za-z0-9_-]+)-/)?.[1]).filter(Boolean));
  const importados: string[] = [], pulados: string[] = [];
  for (const f of arquivos) {
    const rotulo = `${f.caminho}${f.name}`;
    if (existentes.has(f.id)) { pulados.push(`${rotulo} (já estava no Hub)`); continue; }
    const exp = EXPORTA[f.mimeType];
    const nome = exp ? `${f.name.replace(/\.[^.]+$/, "")}.${exp.ext}` : f.name;
    if (!exp && !LIDOS.test(nome)) { pulados.push(`${rotulo} (${/video|audio/.test(f.mimeType) ? "vídeo ou áudio" : "formato que o agente não lê"})`); continue; }
    if (!exp && Number(f.size ?? 0) > MAX) { pulados.push(`${rotulo} (maior que 9 MB)`); continue; }
    const url = exp
      ? `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=${encodeURIComponent(exp.mime)}`
      : `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) { pulados.push(`${rotulo} (o Drive não liberou o download)`); continue; }
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length > MAX) { pulados.push(`${rotulo} (maior que 9 MB)`); continue; }
    const destino = `${portal_id}/drive-${f.id}-${limpar(`${f.caminho.replace(/\//g, " - ")}${nome}`)}`;
    const { error } = await admin.storage.from("relatorios").upload(destino, buf, { contentType: exp?.mime ?? f.mimeType, upsert: false });
    if (error) pulados.push(`${rotulo} (${error.message})`); else importados.push(rotulo);
  }
  return json({ ok: true, importados, pulados, email: conta.client_email });
});
