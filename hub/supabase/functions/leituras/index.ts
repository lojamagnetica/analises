// Várias leituras do banco num pedido só (Meu dia e Lojas; ver hub/lib/supabase/lote.ts).
// Só repassa: cada leitura vai ao banco com o acesso da própria pessoa (o token dela), então as permissões são as mesmas
// de sempre. Não usa a chave de serviço, não grava nada e não guarda nada. Sai uma linha por leitura, na ordem em que ficam prontas.
const BASE = `${Deno.env.get("SUPABASE_URL")}/rest/v1/`;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "7200",
};
/** As mesmas de RPC_DE_LEITURA em lib/supabase/pedidos.ts. */
const RPC = ["rpc/lojas_situacao", "rpc/relatorios_por_loja"];
const MAXIMO = 90;

type Pedido = { u: string; m: string; a?: string | null; p?: string | null; r?: string | null; c?: string | null };
const valido = (p: Pedido) => typeof p?.u === "string" && ((/^[a-z_][a-z0-9_]*(\?|$)/.test(p.u) && (p.m === "GET" || p.m === "HEAD")) || (p.m === "POST" && RPC.includes(p.u)));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const erro = (status: number, texto: string) => new Response(JSON.stringify({ erro: texto }), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  const auth = req.headers.get("authorization"), apikey = req.headers.get("apikey");
  if (req.method !== "POST" || !auth || !apikey) return erro(401, "Entre no Hub.");
  const pedidos = ((await req.json().catch(() => null)) as { pedidos?: Pedido[] } | null)?.pedidos;
  if (!Array.isArray(pedidos) || !pedidos.length || pedidos.length > MAXIMO || !pedidos.every(valido)) return erro(400, "Pedido inválido.");

  const txt = new TextEncoder();
  const corpo = new ReadableStream({
    async start(saida) {
      await Promise.all(pedidos.map(async (p, i) => {
        let linha: Record<string, unknown>;
        try {
          const h: Record<string, string> = { Authorization: auth, apikey };
          if (p.a) h.Accept = p.a;
          if (p.p) h.Prefer = p.p;
          if (p.r) h.Range = p.r;
          if (p.m === "POST") h["Content-Type"] = "application/json";
          const r = await fetch(BASE + p.u, { method: p.m, headers: h, body: p.m === "POST" ? p.c ?? "{}" : undefined });
          linha = { i, s: r.status, t: r.headers.get("content-type"), n: r.headers.get("content-range"), b: await r.text() };
        } catch { linha = { i, s: 0, t: null, n: null, b: "" }; }
        try { saida.enqueue(txt.encode(JSON.stringify(linha) + "\n")); } catch { /* a pessoa saiu da tela */ }
      }));
      try { saida.close(); } catch { /* já fechou */ }
    },
  });
  return new Response(corpo, { headers: { ...CORS, "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
});
