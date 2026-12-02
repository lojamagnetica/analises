import assert from "node:assert/strict";
import { completarFaltando, ehNaoLido, ehVideo, grupos, naoLi } from "./leitura.ts";

assert.equal(ehNaoLido(naoLi("a.png", "imagem acima de 5 MB")), true);
assert.equal(ehNaoLido("a.png: ficou de fora"), false);
assert.equal(ehVideo("MP4"), true);
assert.equal(ehVideo("png"), false);

const avisos = [naoLi("video-loja.mp4", "vídeo"), naoLi("print grande.png", "imagem acima de 5 MB"), "x.xlsx: só as primeiras 10 letras couberam"];
const s = completarFaltando({ faltando: [{ item: "Relatório de pagamentos", para_que: "forma de pagamento" }, { item: "Conferir print grande.png", para_que: "já citado" }] }, avisos);
assert.equal(s.faltando.length, 3);
assert.equal(s.faltando[2].item, "Não li o arquivo video-loja.mp4; pode ter este dado");
assert.equal(completarFaltando({}, []).faltando.length, 0);

assert.deepEqual(grupos([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
console.log("leitura.test.ts ok");
