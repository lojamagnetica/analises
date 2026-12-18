// O que está vencido numa loja (sem banco, dá para testar): tarefas do Plano de Ação cujo mês já terminou,
// combinados abertos com prazo passado e reuniões que já passaram sem resumo liberado.
// Rode com: node --experimental-strip-types lib/vencidos-calculo.test.ts

export type TipoVencido = "plano" | "combinado" | "reuniao";
export type Vencido = { tipo: TipoVencido; id: string; texto: string; desde: string; detalhe?: string };

export type EntradaVencidos = {
  hoje: string; // "AAAA-MM-DD" no fuso da loja
  agora: string; // ISO, para comparar a hora da reunião
  plano: { id: string; mes: number; texto: string; feito: boolean; fim: string | null }[];
  combinados: { id: string; texto: string; prazo: string | null; status: string; quem: string }[];
  reunioes: { id: string; titulo: string; data: string; selecionar: string; ata: string | null; rascunho: boolean }[];
};

const QUEM: Record<string, string> = { loja: "a loja", claudia: "a Claudia", camilla: "a Camilla" };

export function calcularVencidos(e: EntradaVencidos): Vencido[] {
  const lista: Vencido[] = [];
  // Plano de Ação: a tarefa vence no último dia do mês do plano dela.
  for (const i of e.plano) {
    if (!i.feito && i.fim && i.fim < e.hoje) lista.push({ tipo: "plano", id: i.id, texto: i.texto, desde: i.fim, detalhe: `Plano de Ação · mês ${i.mes}` });
  }
  // Combinados liberados (rascunho ainda não vale) com prazo que já passou.
  for (const c of e.combinados) {
    if (c.status === "aberto" && c.prazo && c.prazo < e.hoje) lista.push({ tipo: "combinado", id: c.id, texto: c.texto, desde: c.prazo, detalhe: `com ${QUEM[c.quem] ?? c.quem}` });
  }
  // Reuniões que já passaram (menos as adiadas) e ainda não têm o resumo liberado para a loja.
  for (const r of e.reunioes) {
    if (r.selecionar === "Adiado" || r.data >= e.agora || (r.ata ?? "").trim()) continue;
    const det = r.rascunho ? "resumo em rascunho, falta liberar" : r.selecionar === "Realizado" ? "sem resumo" : "ainda marcada como pendente e sem resumo";
    lista.push({ tipo: "reuniao", id: r.id, texto: r.titulo, desde: r.data.slice(0, 10), detalhe: det });
  }
  return lista.sort((a, b) => a.desde.localeCompare(b.desde));
}

/** "18 tarefas do plano, 5 combinados e 6 reuniões". */
export function resumoVencidos(v: Vencido[]): string {
  const n = (t: TipoVencido) => v.filter((x) => x.tipo === t).length;
  const partes = [
    [n("plano"), "tarefa do plano", "tarefas do plano"],
    [n("combinado"), "combinado", "combinados"],
    [n("reuniao"), "reunião sem resumo", "reuniões sem resumo"],
  ].filter(([q]) => (q as number) > 0).map(([q, um, varios]) => `${q} ${q === 1 ? um : varios}`);
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/** A cor que a regra do termômetro pede pelos combinados atrasados (1 = Amarelo, 2 ou mais = Vermelho). */
export function termometroPelaRegra(v: Vencido[]): "Amarelo" | "Vermelho" | null {
  const n = v.filter((x) => x.tipo === "combinado").length;
  return n >= 2 ? "Vermelho" : n === 1 ? "Amarelo" : null;
}
