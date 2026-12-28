import assert from "node:assert/strict";
import { buscaJunta } from "./lote.ts";

const U = "https://x.supabase.co/rest/v1/";
const H = { Authorization: "Bearer eu", apikey: "k", Accept: "application/json" };
type P = { u: string; m: string; p: string | null };
let funcao: (pedidos: P[], o: RequestInit) => Response | Promise<Response>;
let idas: string[] = [];
let relogio = 0, tela = "/analises/portal/empresa/cs/";
const nova = () => { idas = []; return buscaJunta(async (e, o) => {
  const u = String(e); idas.push(`${o?.method ?? "GET"} ${u.replace("https://x.supabase.co", "")}`);
  if (u.endsWith("/functions/v1/leituras")) return funcao(JSON.parse(String(o?.body)).pedidos, o!);
  return new Response(`direto:${u.split("/rest/v1/")[1]}`);
}, { tela: () => tela, prazo: 60, agora: () => relogio }); };
const linha = (i: number, b: string, s = 200, n: string | null = null) => JSON.stringify({ i, s, t: "application/json", n, b }) + "\n";
const partes = (ps: string[]) => new Response(new ReadableStream({ async start(c) { for (const p of ps) { c.enqueue(new TextEncoder().encode(p)); await new Promise((r) => setTimeout(r, 2)); } c.close(); } }));
const quatro = (b: ReturnType<typeof nova>) => Promise.all(["a?select=id", "b", "c", "d"].map((t) => b(U + t, { headers: H }).then(async (r) => [r.status, await r.text(), r.headers.get("content-range")])));

// Juntas: um pedido só, com o acesso da pessoa; as respostas chegam fora de ordem e cortadas no meio, com acento.
let b = nova();
funcao = (ps, o) => {
  assert.deepEqual(ps.map((p) => p.u), ["a?select=id", "b", "c", "d"]);
  assert.equal(new Headers(o.headers).get("authorization"), "Bearer eu");
  const tudo = linha(2, "três é ção") + linha(0, "um", 200, "0-9/30") + linha(3, "proibido", 403) + linha(1, "dois");
  return partes([tudo.slice(0, 41), tudo.slice(41, 90), tudo.slice(90)]);
};
assert.deepEqual(await quatro(b), [[200, "um", "0-9/30"], [200, "dois", null], [200, "três é ção", null], [403, "proibido", null]]);
assert.deepEqual(idas, ["POST /functions/v1/leituras"], "um pedido só");

// Contagem (HEAD) volta sem corpo e com o total.
funcao = (ps) => { assert.equal(ps[0].m, "HEAD"); return partes([linha(0, "", 200, "*/7") + linha(1, "x") + linha(2, "y")]); };
const [h] = await Promise.all([b(U + "a", { method: "HEAD", headers: H }), b(U + "b", { headers: H }), b(U + "c", { headers: H })]);
assert.equal(h.headers.get("content-range"), "*/7"); assert.equal(await h.text(), "");

const diretos = [[200, "direto:a?select=id", null], [200, "direto:b", null], [200, "direto:c", null], [200, "direto:d", null]];
// Função fora do ar, resposta pela metade ou que não chega: as leituras seguem direto e a função descansa 10 minutos.
b = nova(); funcao = () => new Response("", { status: 500 });
assert.deepEqual(await quatro(b), diretos); idas = [];
assert.deepEqual(await quatro(b), diretos); assert.ok(!idas.some((i) => i.includes("leituras")), "não insiste na função que falhou");
relogio += 11 * 60_000; funcao = () => partes([linha(0, "um")]);
assert.deepEqual(await quatro(b), [[200, "um", null], ...diretos.slice(1)], "o que chegou vale; o resto vai direto");
b = nova(); funcao = (_p, o) => new Promise((_ok, no) => o.signal!.addEventListener("abort", () => no(new Error("abort"))));
assert.deepEqual(await quatro(b), diretos, "demorou demais: vai direto");
b = nova(); funcao = () => partes([linha(0, "", 0) + linha(1, "dois") + linha(2, "tres") + linha(3, "quatro")]);
assert.deepEqual((await quatro(b))[0], diretos[0], "leitura que não chegou ao banco vai direto");

// Gravação, função que grava, outras telas e poucas leituras: tudo direto.
b = nova(); funcao = () => { throw new Error("não devia"); };
await Promise.all([b(U + "a", { method: "PATCH", headers: H }), b(U + "a", { method: "POST", headers: H }), b(U + "rpc/liberar_area", { method: "POST", headers: H }), b(U + "a", { method: "DELETE", headers: H }), b(U + "b", { headers: H })]);
assert.equal(idas.length, 5); assert.ok(!idas.some((i) => i.includes("leituras")));
tela = "/analises/portal/inicio/"; idas = [];
assert.deepEqual(await quatro(b), diretos); assert.ok(!idas.some((i) => i.includes("leituras")), "só nas telas escolhidas");
console.log("lote: tudo certo");
