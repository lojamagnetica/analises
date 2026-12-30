import assert from "node:assert/strict";
import { arrumarSlides, comoResposta, type ModeloIA } from "./montador-ia-calculo.ts";
const foto = (chave: string) => ({ chave, rotulo: chave, tipo: "foto", valor: "" }), txt = (chave: string, valor = "exemplo") => ({ chave, rotulo: chave, tipo: "texto", valor });
const M: ModeloIA[] = [{ id: "a", nome: "Capa", campos: [foto("foto"), txt("titulo")] }, { id: "b", nome: "Duas", campos: [foto("foto"), foto("foto2"), txt("titulo"), txt("pecas")] }];
const s = arrumarSlides({ legenda: "", aviso: "", slides: [
  { modelo: "Capa", fotos: [{ foto: 1, x: 30, y: 400 }], textos: [{ chave: "titulo", valor: " um look " }, { chave: "inventado", valor: "x" }] },
  { modelo: "Não existe", fotos: [], textos: [] },
  { modelo: "Duas", fotos: [{ foto: 9, x: 0, y: 0 }, { foto: 2, x: 50, y: 50 }], textos: [{ chave: "titulo", valor: "praia" }] },
  { modelo: "Capa", fotos: [], textos: [] },
] }, M, 3);
assert.equal(s.length, 2, "sai o modelo que não existe e o slide que ficou sem foto");
assert.deepEqual(s[0], { modeloId: "a", textos: { titulo: "um look" }, fotos: { foto: { foto: 0, ajuste: "30,100,1" } } }, "texto limpo, campo inventado fora, foco dentro de 0 a 100");
assert.deepEqual([s[1].fotos.foto.foto, s[1].fotos.foto2.foto], [2, 1], "número de foto que não existe vira a foto que ainda não entrou");
assert.equal(s[1].textos.pecas, "", "campo esquecido fica vazio, nunca com o texto de exemplo");
assert.deepEqual(comoResposta(s, M)[1], { modelo: "Duas", fotos: [3, 2], textos: { titulo: "praia", pecas: "" } });
console.log("montador-ia-calculo: ok");
