// Trava do Fechamento de caixa: as formas de pagamento (com o vale-troca) têm que somar o faturamento do dia.
// Só contas, sem banco (teste: caixa-trava.test.ts). A mesma regra está no banco, no gatilho caixa_trava_formas (migração 0370).
// Padronização da Camilla (26/12/2026): vale-troca SOMA no faturamento, sempre pela Lista de Vendas; só não é dinheiro em caixa.

export const AJUDA_VALE = "Some os pagamentos em VALE da Lista de Vendas do dia. Vale-troca soma no faturamento.";

/** "R$ 1.234,50", sempre com os centavos: diferença de centavos precisa aparecer na tela. */
export const reais = (v: number) => `R$ ${(Math.round(v * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const centavos = (n: number) => Math.round(n * 100);

/** O vale-troca guardado junto das formas (chave vale_troca). */
export const valeDe = (p: object | null | undefined) => Number((p as Record<string, unknown> | null | undefined)?.vale_troca) || 0;

/** null = bate. Senão, a frase que a loja vê, com os dois valores e a diferença. formas: a soma já com o vale. */
export function travaDasFormas(faturamento: number, formas: number, vale = 0): string | null {
  const dif = centavos(faturamento) - centavos(formas);
  if (!dif) return null;
  const base = `As formas somam ${reais(formas)} e o faturamento é ${reais(faturamento)} — ${dif > 0 ? "faltam" : "sobram"} ${reais(Math.abs(dif) / 100)}.`;
  // Sobra exatamente o vale: o faturamento digitado é o total líquido (o Fechamento de Caixa do sistema tira o vale do total).
  if (dif < 0 && vale > 0 && -dif === centavos(vale)) return `${base} O faturamento está sem o vale-troca: use o total da Lista de Vendas, com o vale dentro.`;
  return `${base} Confira o vale-troca.`;
}
