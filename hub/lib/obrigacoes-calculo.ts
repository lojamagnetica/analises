// Lista de obrigações da loja (sem banco, com teste): o que tem de ser enviado, com o dia de cada item,
// e o estado de cada um (feito: quando e por quem; pendente; atrasado). Diário: o caixa de cada dia de loja.
// Semanal: os relatórios da semana, cada um no dia da loja (padrão sábado). Mensal: os do mês que fechou, até o dia 5.
// É a mesma lista nos dois espelhos: o operador (Envios e caixa) FAZ; a dona vê como STATUS.

export type Estado = "feito" | "pendente" | "atrasado" | "hoje";
export type Frequencia = "diario" | "semanal" | "mensal";
export type Obrigacao = {
  chave: string; frequencia: Frequencia; titulo: string; prazo: string; estado: Estado;
  feitoEm?: string | null; feitoPor?: string | null; detalhe?: string | null; quem: "dono" | "operador"; slot?: string; dia?: string;
};

export type DiaCaixa = { dia: string; lancado: boolean; soArquivo?: boolean; passou: boolean; hoje: boolean; feriado: string | null; problemas?: string[] };
export type Feito = { em: string; por: string | null };
export type Entrada = {
  hoje: string; segunda: string; mesFechado: string;
  dias: DiaCaixa[];
  /** Quem lançou cada dia de caixa (dia → feito). */
  caixaFeito: Record<string, Feito>;
  /** Relatórios da semana: chave, título e o dia da semana em que vencem (1 = segunda … 7 = domingo). */
  semanais: { slot: string; titulo: string; dia: number; quem: "dono" | "operador" }[];
  mensais: { slot: string; titulo: string; quem: "dono" | "operador" }[];
  /** Os relatórios já enviados (slot → feito), da semana e do mês fechado. */
  enviadosSemana: Record<string, Feito>;
  enviadosMes: Record<string, Feito>;
  quemCaixa: "dono" | "operador";
};

const somar = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const estadoDe = (feito: boolean, prazo: string, hoje: string): Estado => (feito ? "feito" : prazo < hoje ? "atrasado" : prazo === hoje ? "hoje" : "pendente");

export function montarObrigacoes(e: Entrada): Obrigacao[] {
  const out: Obrigacao[] = [];
  for (const d of e.dias) {
    if (d.feriado || d.dia > e.hoje) continue;
    const f = e.caixaFeito[d.dia];
    const semVendedora = (d.problemas ?? []).some((p) => p.includes("venda por vendedora"));
    out.push({
      chave: `caixa_${d.dia}`, frequencia: "diario", titulo: "Fechamento do caixa, com a venda por vendedora", prazo: d.dia, dia: d.dia,
      estado: estadoDe(d.lancado, d.dia, e.hoje), feitoEm: f?.em ?? null, feitoPor: f?.por ?? null, quem: e.quemCaixa,
      detalhe: d.lancado && semVendedora ? "Lançado sem a venda por vendedora" : !d.lancado && d.soArquivo ? "Arquivo enviado, aguardando lançar: os números ainda não entraram no Hub" : null,
    });
  }
  for (const r of e.semanais) {
    const prazo = somar(e.segunda, r.dia - 1);
    const f = e.enviadosSemana[r.slot];
    out.push({ chave: `sem_${r.slot}`, frequencia: "semanal", titulo: r.titulo, prazo, estado: estadoDe(!!f, prazo, e.hoje), feitoEm: f?.em ?? null, feitoPor: f?.por ?? null, quem: r.quem, slot: r.slot });
  }
  const prazoMes = `${e.hoje.slice(0, 7)}-05`;
  for (const r of e.mensais) {
    const f = e.enviadosMes[r.slot];
    out.push({ chave: `mes_${r.slot}`, frequencia: "mensal", titulo: r.titulo, prazo: prazoMes, estado: estadoDe(!!f, prazoMes, e.hoje), feitoEm: f?.em ?? null, feitoPor: f?.por ?? null, quem: r.quem, slot: r.slot });
  }
  return out;
}

/** Resumo para o topo: quantos atrasados, quantos para hoje, quantos feitos. */
export function resumo(l: Obrigacao[]) {
  return { atrasados: l.filter((x) => x.estado === "atrasado").length, hoje: l.filter((x) => x.estado === "hoje").length,
    pendentes: l.filter((x) => x.estado === "pendente").length, feitos: l.filter((x) => x.estado === "feito").length, total: l.length };
}
