// node --experimental-strip-types --no-warnings lib/diagnostico-base.test.ts
import assert from "node:assert/strict";
import { dozeMeses, listaMeses, mesFechado, montarPainel, type ArquivoLido, type Entrada } from "./diagnostico-base.ts";

assert.equal(mesFechado("2026-12-18"), "2026-11");
assert.deepEqual(dozeMeses("2026-11").slice(0, 2), ["2025-12", "2026-01"]);
assert.equal(listaMeses(["2026-01"]), "janeiro/26");

const arq = (x: Partial<ArquivoLido> & { arquivo: string }): ArquivoLido => ({ insumo: null, meses: [], tem_produto: false, campos_ok: true, legivel: true, cortado: false, motivo: null, duplicado_de: null, estado: "lido", ...x });
const doze = dozeMeses("2026-11");
const base: Entrada = {
  ate: "2026-11",
  arquivos: [
    // Vendas de 11 meses: faltou janeiro.
    arq({ arquivo: "p/1700000000001-vendas_12m__a.pdf", insumo: "vendas", meses: doze.filter((m) => m !== "2026-01") }),
    // O mesmo arquivo de novo: duplicado, não conta.
    arq({ arquivo: "p/1700000000002-vendas_12m__a.pdf", insumo: "vendas", meses: ["2026-01"], duplicado_de: "p/1700000000001-vendas_12m__a.pdf" }),
    arq({ arquivo: "p/3-estoque__e.csv", insumo: "estoque" }),
    arq({ arquivo: "p/4-clientes__c.csv", insumo: "clientes", legivel: false, motivo: "arquivo cortado no meio" }),
  ],
  formulario: { faltam: [], enviado: true },
  transcricoes: { comercial: true, onboarding: false },
  instagram: true, mesesCaixa: [], manual: {}, naoSeAplica: [], classificacao: [],
};
let p = montarPainel(base);
const L = (i: string) => p.linhas.find((l) => l.insumo === i)!;
assert.equal(L("vendas").estado, "parcial");
assert.equal(L("vendas").falta, "enviou; faltou janeiro/26");
assert.equal(L("vendas").pedido, "o relatório de vendas de janeiro/26");
assert.equal(L("vendas").duplicados, 1);
assert.deepEqual(p.duplicados, ["a.pdf"]);
// Sem detalhe de produto: não conta como recebido.
assert.equal(L("vendas_produto").estado, "nao_enviado");
assert.match(L("vendas_produto").falta, /sem o produto/);
assert.equal(L("estoque").estado, "recebido");
assert.equal(L("clientes").estado, "parcial");
assert.match(L("clientes").falta, /cortado/);
assert.equal(L("crediario").estado, "nao_enviado");
assert.equal(L("transcricoes").falta, "falta a do onboarding");
assert.equal(p.completa, false);

// Completa: janeiro chegou, relatório por produto, crediário "não tem" (classificado pela Claudia), clientes de novo, onboarding colado.
p = montarPainel({
  ...base,
  arquivos: [...base.arquivos,
    arq({ arquivo: "p/5-faturamento__jan.pdf", insumo: "vendas", meses: ["2026-01"] }),
    arq({ arquivo: "p/6-x.pdf", insumo: "vendas_produto", meses: doze, tem_produto: true }),
    arq({ arquivo: "p/7-clientes__c2.csv", insumo: "clientes" }),
  ],
  transcricoes: { comercial: true, onboarding: true },
  classificacao: [{ insumo: "crediario", estado: "nao_tem", acao: "nao_tem", alternativa: "Vende só à vista e no cartão", pedido: null, nota: null }],
});
assert.equal(p.linhas.find((l) => l.insumo === "vendas")!.estado, "recebido");
assert.equal(p.linhas.find((l) => l.insumo === "crediario")!.estado, "nao_tem");
assert.equal(p.completa, true, JSON.stringify(p.linhas.filter((l) => l.estado !== "recebido")));

// Arquivo ainda em leitura segura a base.
p = montarPainel({ ...base, arquivos: [...base.arquivos, arq({ arquivo: "p/8-y.pdf", estado: "lendo" })] });
assert.equal(p.completa, false);

console.log("diagnostico-base: ok");

// Só anotações e conversas coladas: parcial, e o painel diz que elas são base.
{
  const p2 = montarPainel({ ...base, transcricoes: { comercial: false, onboarding: false, outras: true } });
  const t = p2.linhas.find((l) => l.insumo === "transcricoes")!;
  assert.equal(t.estado, "parcial");
  assert.equal(t.base, "anotações e conversas");
  console.log("diagnostico-base (anotações coladas): ok");
}
