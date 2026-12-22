// Meta do mês de cada vendedora: UMA conta para todas as telas (Início, Placar, Mural, Caixa, Reunião semanal,
// Planeje e o aplicativo da Lista da vez). Recebe o time ativo como está no cadastro (com a loja de cada pessoa) e
// decide sozinha quem vende: quemVende (dono, administrativo e financeiro ficam fora) mais quem tem meta combinada no
// plano. A divisão é a do plano (metasDasPessoas): a meta da loja dela, entre as vendedoras daquela loja, com os
// ajustes do plano; quem não tem loja no cadastro só tem meta combinada.
import { quemVende } from "@/lib/pessoas";
import { metasDasPessoas, type DadosPlano } from "@/lib/plano-mes";

export function metasDasVendedoras<T extends { id: string; funcao: string | null; loja?: string | null }>(d: Partial<DadosPlano>, equipe: T[]): Record<string, number> {
  const combinadas = Object.entries(d.metas ?? {}).filter(([, v]) => Number(v) > 0).map(([id]) => id);
  return metasDasPessoas(d, quemVende(equipe, combinadas));
}
