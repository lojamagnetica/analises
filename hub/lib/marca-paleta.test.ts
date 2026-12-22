import assert from "node:assert/strict";
import { comPapeis, coresDosPapeis, paletaDasCoresAntigas } from "./marca-paleta.ts";

// A paleta da Pitanga (5 cores, sem papel): a regra aprovada pela Camilla.
const pitanga = ["#F5F0EB", "#D7BFA7", "#B08968", "#7A553A", "#3B2A22"].map((hex) => ({ nome: "", hex }));
assert.deepEqual(coresDosPapeis(pitanga), { fundo: "#F5F0EB", apoio: "#D7BFA7", destaque: "#B08968", texto: "#3B2A22" });
// A cor que sobra fica na paleta, sem papel.
assert.equal(comPapeis(pitanga).find((c) => c.hex === "#7A553A")?.papel, undefined);

// O papel escolhido pela loja vale; o resto completa pela regra.
const escolhida = pitanga.map((c) => (c.hex === "#7A553A" ? { ...c, papel: "destaque" as const } : c));
assert.equal(coresDosPapeis(escolhida)?.destaque, "#7A553A");
assert.equal(coresDosPapeis(escolhida)?.fundo, "#F5F0EB");

// Trocar uma cor da paleta muda o papel dela junto (uma fonte só).
const trocada = comPapeis(pitanga).map((c) => (c.papel === "fundo" ? { ...c, hex: "#FFFFFF" } : c));
assert.equal(coresDosPapeis(trocada)?.fundo, "#FFFFFF");

// Loja sem paleta: as 4 cores antigas viram a paleta, cada uma no seu papel (nada muda na tela).
const antigas = { fundo: "#111111", apoio: "#2A2620", destaque: "#C9A24B", texto: "#F5EFE3" };
const p = paletaDasCoresAntigas(antigas);
assert.equal(p.length, 4);
assert.deepEqual(coresDosPapeis(p), antigas);

// Sem cor nenhuma: sem papéis.
assert.equal(coresDosPapeis([]), null);
// Hex inválido não entra.
assert.equal(comPapeis([{ nome: "x", hex: "azul" }]).length, 0);

console.log("marca-paleta: ok");
