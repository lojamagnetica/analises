import assert from "node:assert/strict";
import { buscaSemRepetir, JANELA_MS } from "./pedidos.ts";

const U = "https://x.supabase.co/rest/v1/portais?select=id";
let n = 0, relogio = 0, status = 200;
const b = buscaSemRepetir(async () => new Response(JSON.stringify({ n: ++n }), { status }), () => relogio);
const ler = async (u = U, o?: RequestInit) => (await (await b(u, o)).json()).n as number;

assert.deepEqual(await Promise.all([ler(), ler(), ler()]), [1, 1, 1], "três blocos juntos: um pedido só");
assert.equal(await ler(), 1, "logo em seguida: a mesma resposta");
assert.equal(await ler(U + ",loja"), 2, "outra consulta: outro pedido");
assert.equal(await ler(U, { headers: { Authorization: "outra pessoa" } }), 3, "outra pessoa nunca recebe a resposta alheia");
relogio += JANELA_MS + 1;
assert.equal(await ler(), 4, "passou o tempo: busca de novo");
await b(U, { method: "PATCH" });
assert.equal(await ler(), 6, "depois de gravar: busca de novo");
{ // leitura antiga ainda a caminho quando a gravação termina
  let soltar = () => {}; let k = 0;
  const c = buscaSemRepetir(async (_u, o) => { if (o?.method === "POST") return new Response("{}"); const m = ++k; if (m === 1) await new Promise<void>((r) => { soltar = r; }); return new Response(String(m)); });
  const antiga = c(U); await c(U, { method: "POST" }); const nova = await (await c(U)).text(); soltar();
  assert.equal(nova, "2", "a leitura de antes da gravação não é reaproveitada"); await antiga;
  assert.equal(await (await c(U)).text(), "2");
}
status = 500; relogio += JANELA_MS + 1; const a1 = await ler(); assert.notEqual(await ler(), a1, "erro não fica guardado");
status = 200; const l1 = await ler("https://x.supabase.co/auth/v1/user"); assert.notEqual(await ler("https://x.supabase.co/auth/v1/user"), l1, "login segue direto");
{ // função do banco que só lê: divide a resposta e não limpa as outras; a que grava limpa
  let k = 0; const c = buscaSemRepetir(async () => new Response(String(++k)), () => 0);
  const S = "https://x.supabase.co/rest/v1/rpc/lojas_situacao", t = async (u: string, o?: RequestInit) => (await c(u, o)).text();
  assert.equal(await t(U), "1"); assert.equal(await t(S, { method: "POST", body: "{}" }), "2"); assert.equal(await t(S, { method: "POST", body: "{}" }), "2");
  assert.equal(await t(S, { method: "POST", body: '{"x":1}' }), "3", "outros parâmetros: outro pedido"); assert.equal(await t(U), "1", "a leitura guardada continua");
  await t("https://x.supabase.co/rest/v1/rpc/liberar_area", { method: "POST", body: "{}" }); assert.equal(await t(U), "5", "gravou: busca de novo");
}
console.log("pedidos: tudo certo");
