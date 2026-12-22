// Conta pura das semanas do método (sem banco, testada em plano-semanas.test.ts).
/** As 4 semanas do plano: 1–7, 8–14, 15–21 e 22 até o fim (as mesmas do Planeje). */
const fimDoMes = (mes: string) => { const [a, m] = mes.split("-").map(Number); return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`; };
const semanasDoMes = (mes: string) => { const fim = Number(fimDoMes(mes).slice(8)); return [[1, 7], [8, 14], [15, 21], [22, fim]].map(([de, ate], i) => ({ n: i + 1, de, ate })); };

export type AcaoSemana = "CAMPANHA" | "PARADO" | "NOVIDADE" | "VENDA/CARTEIRA";
export const ACOES_SEMANA: AcaoSemana[] = ["CAMPANHA", "PARADO", "NOVIDADE", "VENDA/CARTEIRA"];
export type SemanaMetodo = { n: number; de: string; ate: string; acao: AcaoSemana; foco: string; categorias: string[] };
export type SemanasDaLoja = { semanas: SemanaMetodo[]; editado_em: string; liberada_em?: string | null; liberada_por?: string | null };

/** Que frente do plano cada ação move (para a semana virar item do Plano Mensal). */
export const FRENTE_DA_ACAO: Record<AcaoSemana, "estoque" | "pessoas" | "clientes" | "conteudo"> = { CAMPANHA: "conteudo", PARADO: "estoque", NOVIDADE: "estoque", "VENDA/CARTEIRA": "clientes" };

type Entrada = {
  campanhas: { nome: string; inicio: string; fim: string }[];
  parados: { categoria: string; diasParado: number | null }[];
  novidades: { categoria: string }[];
  campeoes: { categoria: string }[];
};
const MOV = (dias: number | null) => (dias == null || dias <= 90 ? "exposição" : dias <= 150 ? "desejo" : "oferta");
const unicos = (xs: string[]) => [...new Set(xs.filter(Boolean))];

/** O rascunho que o sistema prepara (função pura, testada): campanha onde há campanha; nas outras semanas,
 *  novidade (isca), parado (por categoria, com o movimento) e venda/carteira (o que mais vendeu no ano passado). */
export function proporSemanas(mes: string, e: Entrada): SemanaMetodo[] {
  const parados = [...e.parados];
  const campeoes = unicos(e.campeoes.map((c) => c.categoria)).slice(0, 3);
  const novas = unicos(e.novidades.map((n) => n.categoria)).slice(0, 3);
  const fila: AcaoSemana[] = [];
  if (novas.length) fila.push("NOVIDADE");
  if (parados.length) fila.push("PARADO");
  fila.push("VENDA/CARTEIRA");
  if (parados.length > 1) fila.push("PARADO");
  let k = 0;
  return semanasDoMes(mes).map(({ n, de, ate }) => {
    const d1 = `${mes}-${String(de).padStart(2, "0")}`, d2 = n === 4 ? fimDoMes(mes) : `${mes}-${String(ate).padStart(2, "0")}`;
    const camp = e.campanhas.find((c) => c.inicio <= d2 && c.fim >= d1);
    if (camp) return { n, de: d1, ate: d2, acao: "CAMPANHA", foco: `Campanha ${camp.nome}`, categorias: campeoes };
    const acao = fila[k++ % fila.length];
    if (acao === "NOVIDADE") return { n, de: d1, ate: d2, acao, foco: `Lançar o que chegou (${novas.join(", ")}) como isca e puxar o antigo junto`, categorias: novas };
    if (acao === "PARADO") {
      const p = parados.shift() ?? e.parados[0];
      return { n, de: d1, ate: d2, acao, foco: `Girar ${p.categoria}: ${MOV(p.diasParado)}`, categorias: [p.categoria] };
    }
    return { n, de: d1, ate: d2, acao, foco: campeoes.length ? `Carteira: chamar quem comprou ${campeoes.join(", ")} no ano passado` : "Carteira: chamar as clientes da base com a novidade da semana", categorias: campeoes };
  });
}

/** O texto da semana no Plano Mensal (é o que aparece na Sua semana). */
export const textoDaSemana = (s: SemanaMetodo) => `Semana ${s.n} · ${s.acao}: ${s.foco}${s.categorias.length ? ` (categorias: ${s.categorias.join(", ")})` : ""}`;

/** O caminho de volta do texto do item da semana (Plano Mensal) para o tipo, o foco e as categorias. */
export function lerTextoDaSemana(texto: string): { acao: AcaoSemana; foco: string; categorias: string[] } | null {
  const m = texto.match(/^Semana \d+ · (CAMPANHA|PARADO|NOVIDADE|VENDA\/CARTEIRA): ([\s\S]*?)(?: \(categorias: ([^)]*)\))?$/);
  if (!m) return null;
  return { acao: m[1] as AcaoSemana, foco: m[2].trim(), categorias: m[3] ? m[3].split(",").map((x) => x.trim()).filter(Boolean) : [] };
}

/** Que objetivo de post cada tipo de semana pede no "Montar a minha semana" (Conteúdo da semana).
 *  NOVIDADE = o que chegou (Atrair); PARADO = exposição → desejo → oferta; CAMPANHA = vender a campanha;
 *  VENDA/CARTEIRA = Vender e prova (cliente real, no objetivo Conectar). */
export const OBJETIVOS_DA_ACAO: Record<AcaoSemana, ("Atrair" | "Conectar" | "Vender")[]> = {
  NOVIDADE: ["Atrair"], PARADO: ["Atrair", "Vender"], CAMPANHA: ["Vender", "Atrair"], "VENDA/CARTEIRA": ["Vender", "Conectar"],
};

