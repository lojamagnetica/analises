// Lembretes agrupados (item 9 da revisão da área da empresa, 23/12/2026): lembretes do mesmo assunto, data e
// responsável viram UM item com a contagem ("Turma nova da Mentoria: 151 leads para chamar · 05/01").
// Cada lembrete continua no banco do jeito que é; só a tela junta. Teste: lib/lembretes-grupo.test.ts.

type Base = { id: string; texto: string; quando: string | null; responsavel: string | null; tipo?: string | null };

/** O assunto: o começo do texto até os dois-pontos, sem emoji nem espaço sobrando. Sem dois-pontos, o texto inteiro. */
export function assuntoDe(texto: string) {
  const i = texto.indexOf(":");
  const cabeca = i > 0 ? texto.slice(0, i) : texto;
  return cabeca.replace(/^[^\p{L}\p{N}]+/u, "").trim();
}

export type Grupo<T extends Base> = { chave: string; assunto: string; quando: string | null; responsavel: string | null; itens: T[] };
export type Linha<T extends Base> = { um: T } | { grupo: Grupo<T> };

/** Junta a partir de `minimo` lembretes iguais (assunto, dia e responsável); o resto fica como está, na mesma ordem. */
export function agruparLembretes<T extends Base>(lista: T[], minimo = 3): Linha<T>[] {
  const chave = (l: T) => `${assuntoDe(l.texto).toLowerCase()}|${l.quando?.slice(0, 10) ?? ""}|${l.responsavel ?? ""}`;
  const por = new Map<string, T[]>();
  for (const l of lista) por.set(chave(l), [...(por.get(chave(l)) ?? []), l]);
  const feitos = new Set<string>();
  const out: Linha<T>[] = [];
  for (const l of lista) {
    const k = chave(l);
    const iguais = por.get(k)!;
    if (iguais.length < minimo) { out.push({ um: l }); continue; }
    if (feitos.has(k)) continue;
    feitos.add(k);
    out.push({ grupo: { chave: k, assunto: assuntoDe(l.texto), quando: l.quando, responsavel: l.responsavel, itens: iguais } });
  }
  return out;
}

/** O título do grupo: "Turma nova da Mentoria: 151 leads para chamar". */
export function tituloDoGrupo<T extends Base>(g: Grupo<T>) {
  const n = g.itens.length;
  const leads = g.itens.every((l) => l.tipo === "lead_novo") || /chamar/i.test(g.itens[0]?.texto ?? "");
  return `${g.assunto}: ${n} ${leads ? "leads para chamar" : "lembretes"}`;
}
