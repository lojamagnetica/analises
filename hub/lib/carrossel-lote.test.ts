import assert from "node:assert/strict";
import { comDiferenca, destinos, diferenca, type LugarDeFoto } from "./carrossel-lote.ts";
const f = (chave: string, rotulo: string, estado: LugarDeFoto["estado"] = "exemplo", peca = false): LugarDeFoto => ({ chave, rotulo, estado, peca });
const slides = [
  { fotos: [f("foto", "Foto de fundo")] },
  { fotos: [f("fundo", "Foto de fundo (se quiser trocar)"), f("f1", "Foto 1"), f("f2", "Foto 2", "sua")] },
  { fotos: [f("foto", "Foto do cenário (a mesma da capa)"), f("item1", "Bolsa", "exemplo", true), f("logo", "Logo ou foto da loja (bolinha)"), f("foto", "Fundo com o laço")] },
  { fotos: [f("foto", "Foto", "fora"), f("foto2", "Foto 2", "vazia")] },
];
const d = destinos(slides);
assert.deepEqual(d.livres.map((x) => `${x.slide}:${x.chave}`), ["0:foto", "1:f1", "3:foto2"], "na ordem, sem fundo, cenário repetido, peça solta, logo nem o que saiu");
assert.deepEqual(d.todos.map((x) => `${x.slide}:${x.chave}`), ["0:foto", "1:f1", "1:f2", "3:foto2"]);
const base = { a: "1", b: "2", z: "9" };
assert.deepEqual(diferenca(base, { a: "1", b: "3", c: "4" }), { b: "3", c: "4", z: null });
assert.deepEqual(comDiferenca(base, diferenca(base, { a: "1", b: "3", c: "4" })), { a: "1", b: "3", c: "4" });
assert.deepEqual(diferenca(base, { ...base }), {});
console.log("carrossel-lote: tudo certo");
