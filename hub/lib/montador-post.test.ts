import assert from "node:assert/strict";
import { MODELOS_DO_POST, conferirAgendamento, diaCurto, modeloServeAoPost, postDoModelo } from "./montador-post-calculo.ts";

// Correspondência aprovada: Atrair = novidade e desejo; Conectar = prova; Vender = vender.
assert.deepEqual(MODELOS_DO_POST.Atrair, ["novidade", "desejo"]);
assert.deepEqual(MODELOS_DO_POST.Conectar, ["prova"]);
assert.deepEqual(MODELOS_DO_POST.Vender, ["vender"]);
assert.equal(postDoModelo("prova"), "Conectar");
assert.equal(postDoModelo("vender"), "Vender");
assert.equal(postDoModelo("desejo"), "Atrair");
assert.equal(postDoModelo("novidade"), "Atrair");
assert.equal(postDoModelo(null), "Atrair");
assert.ok(modeloServeAoPost("Atrair", "desejo"));
assert.ok(!modeloServeAoPost("Atrair", "prova"));
assert.ok(modeloServeAoPost("Conectar", "prova"));
assert.ok(!modeloServeAoPost("Vender", null));

// Data = agendamento: sem data não entra na semana.
assert.match(conferirAgendamento("", ""), /data da postagem/);
assert.equal(conferirAgendamento("2026-12-24", ""), "");
assert.equal(conferirAgendamento("2026-12-24", "18:30"), "");
assert.match(conferirAgendamento("2026-12-24", "25:00"), /18:30/);
assert.match(conferirAgendamento("24/12/2026", ""), /não está certa/);

assert.equal(diaCurto("2026-12-24"), "qui, 24/12");

console.log("montador-post: ok");
