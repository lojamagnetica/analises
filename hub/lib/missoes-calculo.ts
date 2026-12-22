// Missão da semana por vendedora (aprovada pela Camilla em 22/12/2026). Contas puras, sem banco (entram no teste).
// A missão nasce do resultado: o Hub sugere uma para cada vendedora, sempre com o motivo em segunda pessoa
// (linha de gestão), e quem decide é a gestão. Na semana, cada vendedora tem UMA missão: a individual vale; sem ela, a do time.

export type ResultadoVendedora = {
  id: string; nome: string;
  /** Lista da vez na semana que passou. */ atendimentos: number; vendas: number; conversao: number | null;
  /** Pós-venda: clientes que compraram com ela e as que receberam a mensagem. */ posvendaPara: number; posvendaFeitas: number;
  /** Mês até ontem: o que ela vendeu e a meta proporcional dela até aqui (sem meta, null). */ vendido: number; metaAteAqui: number | null;
};
export type Sugestao = { pessoaId: string; foco: string | null; motivo: string; indicador: string };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** Conversão da loja na semana (todas as vendedoras juntas), em %. */
export function conversaoDaLoja(lista: Pick<ResultadoVendedora, "atendimentos" | "vendas">[]) {
  const at = lista.reduce((s, v) => s + v.atendimentos, 0);
  return at ? Math.round((100 * lista.reduce((s, v) => s + v.vendas, 0)) / at) : null;
}

/** As regras aprovadas, nesta ordem. foco null = sem nada fora do normal: vale a missão do time. */
export function sugerirMissao(v: ResultadoVendedora, conversaoLoja: number | null, primeiraSemanaDoMes: boolean): Sugestao {
  const base = { pessoaId: v.id };
  if (primeiraSemanaDoMes) return { ...base, foco: "aniversario", motivo: "Primeira semana do mês: o convite das aniversariantes do mês vai para todas as clientes.", indicador: "" };
  const semVenda = v.atendimentos - v.vendas;
  if (v.atendimentos >= 5 && v.conversao != null && conversaoLoja != null && semVenda > 0 && v.conversao <= conversaoLoja * 0.75)
    return { ...base, foco: "retomar", motivo: `Você converteu ${v.conversao}% dos seus atendimentos na semana; a loja está em ${conversaoLoja}%. Você atendeu ${semVenda} ${semVenda === 1 ? "cliente que não comprou" : "clientes que não compraram"}: é com elas que você retoma.`, indicador: `conversão ${v.conversao}% · loja ${conversaoLoja}% · ${semVenda} sem venda` };
  if (v.posvendaPara >= 3 && v.posvendaFeitas * 2 < v.posvendaPara)
    return { ...base, foco: "posvenda", motivo: `Você mandou o pós-venda para ${v.posvendaFeitas} de ${v.posvendaPara} clientes que compraram com você. Sem o pós-venda, a cliente não salva o seu número.`, indicador: `pós-venda ${v.posvendaFeitas} de ${v.posvendaPara}` };
  if (v.metaAteAqui && v.vendido < v.metaAteAqui * 0.85)
    return { ...base, foco: "vip", motivo: `Você vendeu ${brl(v.vendido)} no mês; a sua meta até aqui é ${brl(v.metaAteAqui)} (${Math.round((100 * v.vendido) / v.metaAteAqui)}%). Quem mais compra é quem responde mais rápido.`, indicador: `${brl(v.vendido)} de ${brl(v.metaAteAqui)} até aqui` };
  return { ...base, foco: null, motivo: "Sem nada fora do normal na semana: a missão do time.", indicador: "" };
}

/** A missão que vale para a pessoa na semana e na loja: a individual dela; sem ela, a do time. */
export function missaoDaPessoa<M extends { semana: string; loja?: string | null; pessoa_id?: string | null }>(pessoaId: string, missoes: M[], semana: string, loja = "") {
  const da = missoes.filter((m) => m.semana === semana && (m.loja ?? "") === loja);
  return da.find((m) => m.pessoa_id === pessoaId) ?? da.find((m) => !m.pessoa_id) ?? null;
}

/** Primeira semana do mês: a segunda-feira cai entre o dia 1 e o dia 7. */
export const primeiraSemana = (segunda: string) => Number(segunda.slice(8, 10)) <= 7;
