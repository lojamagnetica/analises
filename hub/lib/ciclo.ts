"use client";

// Ciclo de 90 dias da loja (novo modelo): placar de marcos, missão de cada semana e ritual de segunda.
// A Camilla monta e libera; a loja marca os marcos e o ritual. Marco com "abre" tira a área do cadeado.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";

export type Marco = { id: string; titulo: string; ate: number; abre?: string; feito_em?: string };
export type Missao = { semana: number; titulo: string; oque: string; link?: string };
export type Ciclo = {
  portal_id: string; inicio: string; semanas: number; marcos: Marco[]; missoes: Missao[];
  ritual: Record<string, string[]>; liberado: boolean;
  /** O número que se acompanha toda semana (checklist do Placar): nome, meta e o valor de cada semana (chave = início da semana). */
  numero_semana?: { nome?: string; meta?: string; unidade?: string; valores?: Record<string, string> } | null;
  /** Meta de cada vendedora no ciclo. */
  /** Cópia antiga: as metas por vendedora vêm do Plano do mês (metasDasPessoas). Fica vazia. */
  metas_vendedora?: { pessoa: string; meta: string }[] | null;
  /** Quem responde pelo Placar na loja. */
  responsavel?: string | null;
};

/** Os passos do ritual de segunda (30 minutos), iguais para todas as lojas. */
export const RITUAL: { chave: string; titulo: string; oque: string; link: string }[] = [
  { chave: "numeros", titulo: "Números", oque: "A semana contra a meta e, se vende no crediário, quanto vendeu a prazo e quanto recebeu.", link: "/gestao/caixa" },
  { chave: "pessoas", titulo: "Pessoas", oque: "O checklist da semana e um feedback para alguém do time.", link: "/pessoas" },
  { chave: "clientes", titulo: "Clientes", oque: "A lista de quem chamar nesta semana, por vendedora.", link: "/clientes" },
  { chave: "conteudo", titulo: "Conteúdo", oque: "O que vai ao ar nesta semana e quem grava.", link: "/conteudo" },
  { chave: "estoque", titulo: "Estoque", oque: "Só na última segunda do mês: o que parou e o que precisa repor.", link: "/gestao/estoque-loja" },
  { chave: "leitura", titulo: "Sua leitura da semana", oque: "Em 3 linhas: o que deu certo, o que não deu e o que muda. A Camilla corrige.", link: "/leitura" },
];

const sb = () => supabaseBrowser();

export async function buscarCiclo(portalId: string) {
  const { data } = await sb().from("loja_ciclo").select("*").eq("portal_id", portalId).maybeSingle();
  return (data ?? null) as Ciclo | null;
}

/** Semana do ciclo em que estamos (1 a N; 0 antes de começar). */
export function semanaDoCiclo(c: Pick<Ciclo, "inicio" | "semanas">, dia = hoje()) {
  const dias = Math.floor((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${c.inicio}T12:00:00Z`)) / 86400000);
  if (dias < 0) return 0;
  return Math.min(c.semanas, Math.floor(dias / 7) + 1);
}

/** A segunda-feira da semana do dia (chave do ritual). */
export function segundaDoDia(dia = hoje()) {
  const dow = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return somarDias(dia, -(dow === 0 ? 6 : dow - 1));
}

export const missaoDaSemana = (c: Ciclo, semana: number) => c.missoes.find((m) => m.semana === semana) ?? null;
export const feitos = (c: Ciclo) => c.marcos.filter((m) => m.feito_em).length;
/** Marcos atrasados: a semana limite já passou e não foram marcados. */
export const atrasados = (c: Ciclo, semana: number) => c.marcos.filter((m) => !m.feito_em && m.ate < semana);

export async function marcarMarco(portalId: string, marco: string, feito: boolean) {
  const { error } = await sb().rpc("ciclo_marcar", { p: portalId, marco, feito });
  if (error) throw new Error("Não deu para salvar. Confira a internet e tente de novo.");
}

export async function salvarRitual(portalId: string, segunda: string, itens: string[]) {
  const { error } = await sb().rpc("ciclo_ritual", { p: portalId, segunda, itens });
  if (error) throw new Error("Não deu para salvar. Confira a internet e tente de novo.");
}

/** Só a equipe: grava o ciclo (marcos, missões, início, número da semana, metas e responsável).
 *  "A loja vê" não passa por aqui: é a liberação pelo checklist (lib/liberacoes). */
export async function salvarCiclo(c: Omit<Ciclo, "ritual" | "liberado"> & { ritual?: Ciclo["ritual"] }) {
  const { error } = await sb().from("loja_ciclo").upsert({ ...c, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

// Edição em texto (equipe): uma linha por item.
// Marco: "semana | título | área que abre (opcional)". Missão: "semana | título | o que fazer | link (opcional)".
export const marcosEmTexto = (ms: Marco[]) => ms.map((m) => [m.ate, m.titulo, m.abre].filter((x) => x != null && x !== "").join(" | ")).join("\n");
export function textoEmMarcos(t: string, antes: Marco[]): Marco[] {
  return t.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const [ate, titulo, abre] = l.split("|").map((x) => x.trim());
    const velho = antes.find((m) => m.titulo === titulo);
    return { id: velho?.id ?? `m${Date.now().toString(36)}${i}`, ate: Number(ate) || 1, titulo: titulo || ate, ...(abre ? { abre } : {}), ...(velho?.feito_em ? { feito_em: velho.feito_em } : {}) };
  });
}
export const missoesEmTexto = (ms: Missao[]) => ms.map((m) => [m.semana, m.titulo, m.oque, m.link].filter((x) => x != null && x !== "").join(" | ")).join("\n");
export const textoEmMissoes = (t: string): Missao[] =>
  t.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [semana, titulo, oque, link] = l.split("|").map((x) => x.trim());
    return { semana: Number(semana) || 1, titulo: titulo ?? "", oque: oque ?? "", ...(link ? { link } : {}) };
  });

/** O início de cada semana do ciclo até hoje (a mesma conta do checklist no banco). */
export function semanasPassadas(c: Pick<Ciclo, "inicio" | "semanas">, dia = hoje()) {
  const n = Math.min(c.semanas, Math.max(0, Math.floor((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${c.inicio}T12:00:00Z`)) / (7 * 86400000))));
  return Array.from({ length: n }, (_, i) => somarDias(c.inicio, i * 7));
}
export const metasEmTexto = (ms: { pessoa: string; meta: string }[]) => ms.map((m) => `${m.pessoa} | ${m.meta}`).join("\n");
export const textoEmMetas = (t: string) => t.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter(([p, m]) => p && m).map(([pessoa, meta]) => ({ pessoa, meta }));
