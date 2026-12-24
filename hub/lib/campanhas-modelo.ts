// Campanhas-modelo do varejo de moda (método da Camilla), com o CICLO DE 15 DIAS pré-montado:
// Despertar (5 dias) → Aquecer (5) → Contagem (4) → Dia D (abertura da oferta) e, depois do fim da oferta, o Pós-venda.
// Conta pura (sem banco), testada em campanhas-modelo.test.ts. O calendário anual nasce com elas; o Planejador abre
// cada uma já montada (?modelo=&ano=). Mês sem data forte não força campanha: mostra o foco de coleção/giro.

export type ModeloCampanha = {
  id: "verao" | "inverno" | "maes" | "namorados" | "pais" | "black" | "natal";
  nome: string;
  mes: number; // 1–12
  /** Dia D (abertura da oferta) no ano. */
  diaD: (ano: number) => string;
  /** Quantos dias a oferta fica aberta a partir do Dia D. */
  janela: number;
  /** A data forte (quando existe), para a mensagem. */
  data?: (ano: number) => string;
  ideia: string;
};

const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const dow = (a: number, m: number, d: number) => new Date(Date.UTC(a, m - 1, d)).getUTCDay();
export const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** n-ésimo dia da semana (0 = domingo) do mês. */
const enesimo = (a: number, m: number, semana: number, n: number) => { let d = 1; while (dow(a, m, d) !== semana) d++; return iso(a, m, d + 7 * (n - 1)); };
/** Primeiro dia da semana `semana` a partir do dia `de`. */
const primeiroApos = (a: number, m: number, de: number, semana: number) => { let d = de; while (dow(a, m, d) !== semana) d++; return iso(a, m, d); };
const ultimaSexta = (a: number, m: number) => { let d = new Date(Date.UTC(a, m, 0)).getUTCDate(); while (dow(a, m, d) !== 5) d--; return iso(a, m, d); };

export const MODELOS: ModeloCampanha[] = [
  { id: "verao", nome: "Verão", mes: 1, diaD: (a) => primeiroApos(a, 1, 2, 1), janela: 14, ideia: "Pós-Réveillon: o verão começa de verdade; linho, praia e leveza." },
  { id: "inverno", nome: "Inverno", mes: 5, diaD: (a) => primeiroApos(a, 5, 1, 1), janela: 14, ideia: "A coleção de inverno chega: a novidade puxa a cliente e o que sobrou do verão sai junto." },
  { id: "maes", nome: "Dia das Mães", mes: 5, data: (a) => enesimo(a, 5, 0, 2), diaD: (a) => somarDias(enesimo(a, 5, 0, 2), -6), janela: 6, ideia: "Presente para a mãe: kits, provador e embrulho." },
  { id: "namorados", nome: "Dia dos Namorados", mes: 6, data: (a) => iso(a, 6, 12), diaD: (a) => iso(a, 6, 5), janela: 7, ideia: "Presente a dois: lingerie, perfume, look para a noite." },
  { id: "pais", nome: "Dia dos Pais", mes: 8, data: (a) => enesimo(a, 8, 0, 2), diaD: (a) => somarDias(enesimo(a, 8, 0, 2), -6), janela: 6, ideia: "Presente para o pai: a loja escolhe junto com a cliente." },
  { id: "black", nome: "Black Friday", mes: 11, data: (a) => ultimaSexta(a, 11), diaD: (a) => ultimaSexta(a, 11), janela: 3, ideia: "Oferta de verdade, com data para acabar; lista VIP antes de todo mundo." },
  { id: "natal", nome: "Natal e fim de ano", mes: 12, data: (a) => iso(a, 12, 25), diaD: (a) => iso(a, 12, 10), janela: 15, ideia: "Presentes e looks de festa: Natal e Réveillon." },
];

/** Mês sem data forte: o foco de coleção/giro (nada de forçar campanha). */
export const FOCO_DO_MES: Record<number, string> = {
  2: "Giro: liquidação do verão e saída do que está parado.",
  3: "Coleção: chegada do outono; a novidade é a isca que puxa o antigo.",
  4: "Coleção outono-inverno e giro do verão que sobrou.",
  7: "Giro: liquidação de inverno e saída do que está parado.",
  9: "Coleção primavera: a novidade como isca.",
  10: "Coleção primavera-verão e giro do inverno que sobrou.",
};

export const FASES_CICLO = ["Despertar", "Aquecer", "Contagem", "Dia D", "Pós-venda"] as const;
/** As datas do ciclo de 15 dias (14 de antecipação + o Dia D) e do pós-venda. */
export function cicloDe(m: ModeloCampanha, ano: number) {
  const d = m.diaD(ano);
  const fim = somarDias(d, m.janela - 1);
  return {
    despertar: { de: somarDias(d, -14), ate: somarDias(d, -10) },
    aquecer: { de: somarDias(d, -9), ate: somarDias(d, -5) },
    contagem: { de: somarDias(d, -4), ate: somarDias(d, -1) },
    diaD: d, fim,
    posVenda: { de: somarDias(fim, 1), ate: somarDias(fim, 3) },
  };
}
export const modelosDoMes = (ano: number, mes: number) => MODELOS.filter((m) => m.mes === mes);
/** Para as semanas do plano: a janela da campanha-modelo (da antecipação até o fim da oferta). */
export function janelaDoModelo(m: ModeloCampanha, ano: number) {
  const c = cicloDe(m, ano);
  return { nome: m.nome, inicio: c.despertar.de, fim: c.fim, modelo: true as const };
}
