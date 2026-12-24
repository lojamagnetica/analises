// Meta do mês de cada vendedora: UMA conta para todas as telas (Início, Placar, Mural, Caixa, Reunião semanal,
// Planeje e o aplicativo da Lista da vez). Recebe o time ativo como está no cadastro (com a loja de cada pessoa) e
// decide sozinha quem vende: quemVende (dono, administrativo e financeiro ficam fora) mais quem tem meta no plano.
// Meta individual (aprovada em 23/12/2026): o valor é o GRAVADO no plano para cada pessoa (`dados.metas[id]`).
// Quem não tem valor gravado fica sem meta ("sem meta no plano"); a tela nunca divide a meta da loja sozinha.
import { quemVende } from "@/lib/pessoas";
import { metasDasPessoas, type DadosPlano } from "@/lib/plano-mes";

type Pessoa = { id: string; funcao: string | null; loja?: string | null };

export function metasDasVendedoras<T extends Pessoa>(d: Partial<DadosPlano>, equipe: T[]): Record<string, number> {
  const gravadas = d.metas ?? {};
  const combinadas = Object.entries(gravadas).filter(([, v]) => Number(v) > 0).map(([id]) => id);
  const out: Record<string, number> = {};
  for (const p of quemVende(equipe, combinadas)) if (gravadas[p.id] != null) out[p.id] = Number(gravadas[p.id]);
  return out;
}

/** Só para o Planeje: a sugestão (meta da loja dividida entre as vendedoras dela), gravada uma vez ou em "Refazer". */
export function sugestaoDeMetas<T extends Pessoa>(d: Partial<DadosPlano>, equipe: T[]): Record<string, number> {
  return metasDasPessoas({ ...d, metas: {} }, quemVende(equipe, []));
}
