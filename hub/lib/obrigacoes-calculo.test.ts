// node --experimental-strip-types lib/obrigacoes-calculo.test.ts
import { montarObrigacoes, resumo, type Entrada } from "./obrigacoes-calculo.ts";

let falhas = 0;
const ok = (c: boolean, msg: string) => { if (c) console.log("✓", msg); else { falhas++; console.error("✗", msg); } };

// Semana de segunda 14/12/2026; hoje é quinta 17/12.
const base: Entrada = {
  hoje: "2026-12-17", segunda: "2026-12-14", mesFechado: "2026-11",
  dias: [
    { dia: "2026-12-14", lancado: true, passou: true, hoje: false, feriado: null },
    { dia: "2026-12-15", lancado: false, passou: true, hoje: false, feriado: null },
    { dia: "2026-12-16", lancado: true, passou: true, hoje: false, feriado: null, problemas: ["falta a venda por vendedora"] },
    { dia: "2026-12-17", lancado: false, passou: false, hoje: true, feriado: null },
    { dia: "2026-12-18", lancado: false, passou: false, hoje: false, feriado: null },
    { dia: "2026-12-19", lancado: false, passou: false, hoje: false, feriado: null },
  ],
  caixaFeito: { "2026-12-14": { em: "2026-12-14T22:00:00Z", por: "Ana (ADM)" } },
  semanais: [{ slot: "estoque_linha", titulo: "Estoque atualizado", dia: 6, quem: "operador" }, { slot: "crediario_semana", titulo: "Crediário atualizado", dia: 3, quem: "dono" }],
  mensais: [{ slot: "lista_vendas", titulo: "Lista de vendas do mês", quem: "operador" }],
  enviadosSemana: {}, enviadosMes: { lista_vendas: { em: "2026-12-03T10:00:00Z", por: "Ana (ADM)" } },
  quemCaixa: "operador",
};
const l = montarObrigacoes(base);
const por = (k: string) => l.find((x) => x.chave === k)!;
ok(!l.some((x) => x.chave === "caixa_2026-12-18"), "dia que ainda não chegou não entra");
ok(por("caixa_2026-12-14").estado === "feito" && por("caixa_2026-12-14").feitoPor === "Ana (ADM)", "caixa lançado: feito, com quem lançou");
ok(por("caixa_2026-12-15").estado === "atrasado", "caixa de dia que passou sem lançar: atrasado");
ok(por("caixa_2026-12-17").estado === "hoje", "caixa de hoje: vence hoje");
ok(por("caixa_2026-12-16").detalhe === "Lançado sem a venda por vendedora", "caixa sem venda por vendedora aparece no item");
ok(por("sem_estoque_linha").prazo === "2026-12-19" && por("sem_estoque_linha").estado === "pendente", "estoque no sábado: pendente na quinta");
ok(por("sem_crediario_semana").prazo === "2026-12-16" && por("sem_crediario_semana").estado === "atrasado", "crediário na quarta (dia da loja): atrasado na quinta");
ok(por("sem_crediario_semana").quem === "dono", "quem envia vem do item");
ok(por("mes_lista_vendas").estado === "feito" && por("mes_lista_vendas").prazo === "2026-12-05", "mensal: vence dia 5, feito");
const r = resumo(l);
ok(r.atrasados === 2 && r.hoje === 1 && r.feitos === 3, `resumo: 2 atrasados, 1 hoje, 3 feitos (veio ${JSON.stringify(r)})`);
const feriado = montarObrigacoes({ ...base, dias: [{ dia: "2026-12-15", lancado: false, passou: true, hoje: false, feriado: "Loja fechada" }] });
ok(!feriado.some((x) => x.frequencia === "diario"), "dia de loja fechada não cobra caixa");

// Dia só com o arquivo do caixa anexado (o Hub ainda não lançou): não vira "Feito" e diz que está aguardando lançar.
const soArq = montarObrigacoes({ ...base, dias: [{ dia: "2026-12-15", lancado: false, soArquivo: true, passou: true, hoje: false, feriado: null }] });
const d15 = soArq.find((x) => x.chave === "caixa_2026-12-15")!;
ok(d15.estado !== "feito" && !d15.feitoEm && /aguardando lançar/.test(d15.detalhe ?? ""), "arquivo anexado sem lançamento: não fica Feito, aparece como aguardando lançar");

if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1); }
