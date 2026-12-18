/** Nome da LOJA na tela: sempre em caixa alta, seja como for que foi cadastrado (pedido da Mila, 18/12/2026).
 *  É regra de exibição: o nome fica no banco exatamente como foi escrito. Nunca usar para gravar, comparar ou
 *  montar chave/filtro; só onde o nome aparece para alguém ler. Nome de pessoa não passa por aqui. */
export function exibirLoja(nome: string | null | undefined): string {
  return (nome ?? "").toLocaleUpperCase("pt-BR");
}
