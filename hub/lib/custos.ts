"use client";

// Custo das análises (regra 5 da Camilla, 23/12/2026): cada chamada de IA do Hub fica em analise_custos
// (loja, análise, modelo, tokens e custo estimado pela tabela modelo_precos, em dólar).
import { supabaseBrowser } from "@/lib/supabase/client";

export type LinhaCusto = {
  id: string; criado_em: string; portal_id: string | null; analise: string; etapa: string | null; modelo: string;
  entrada: number; saida: number; cache_leitura: number; cache_escrita: number; lote: boolean; custo_usd: number | null;
};

/** Nome que a Camilla lê para cada análise registrada. */
export const NOME_ANALISE: Record<string, string> = {
  relatorio_ler: "Leitura de relatórios (estoque, crediário, vendas)",
  caixa_do_dia: "Leitura do caixa do dia",
  pos_venda: "Lista do pós-venda",
  separar_caixa_por_loja: "Separar o caixa por loja",
  leitura_semana: "Leitura da semana",
  diagnostico: "Diagnóstico (etapas)",
  diagnostico_arquivos: "Leitura dos arquivos do Diagnóstico",
  contrato_de_foco: "Contrato de Foco",
  analise_instagram: "Análise do Instagram",
  modelo_converter: "Conversor de modelos",
  nossa_historia: "Nossa história",
};

export type Agrupado = { chave: string; rotulo: string; n: number; custo: number; entrada: number; saida: number; semPreco: number };

function agrupar(linhas: LinhaCusto[], chave: (l: LinhaCusto) => string, rotulo: (k: string) => string): Agrupado[] {
  const m = new Map<string, Agrupado>();
  for (const l of linhas) {
    const k = chave(l);
    const a = m.get(k) ?? { chave: k, rotulo: rotulo(k), n: 0, custo: 0, entrada: 0, saida: 0, semPreco: 0 };
    a.n += 1; a.entrada += Number(l.entrada) || 0; a.saida += Number(l.saida) || 0;
    if (l.custo_usd == null) a.semPreco += 1; else a.custo += Number(l.custo_usd);
    m.set(k, a);
  }
  return [...m.values()].sort((x, y) => y.custo - x.custo || y.n - x.n);
}

/** O mês (AAAA-MM) com tudo o que a tela mostra: total, por análise, por loja, por modelo e as últimas chamadas. */
export async function buscarCustos(mes: string) {
  const sb = supabaseBrowser();
  const de = `${mes}-01T03:00:00Z`; // meia-noite de Recife
  const [a, m] = mes.split("-").map(Number);
  const prox = `${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01T03:00:00Z`;
  const [{ data, error }, { data: portais }] = await Promise.all([
    sb.from("analise_custos").select("id, criado_em, portal_id, analise, etapa, modelo, entrada, saida, cache_leitura, cache_escrita, lote, custo_usd")
      .gte("criado_em", de).lt("criado_em", prox).neq("analise", "teste").order("criado_em", { ascending: false }).limit(20000),
    sb.from("portais").select("id, loja"),
  ]);
  if (error) throw new Error(error.message);
  const linhas = (data ?? []) as LinhaCusto[];
  const nomeLoja = new Map(((portais ?? []) as { id: string; loja: string }[]).map((p) => [p.id, p.loja]));
  const total = linhas.reduce((t, l) => t + (Number(l.custo_usd) || 0), 0);
  return {
    linhas, total, n: linhas.length, semPreco: linhas.filter((l) => l.custo_usd == null).length,
    porAnalise: agrupar(linhas, (l) => l.analise, (k) => NOME_ANALISE[k] ?? k),
    porLoja: agrupar(linhas, (l) => l.portal_id ?? "", (k) => (k ? nomeLoja.get(k) ?? "Loja" : "Sem loja (modelos e geral)")),
    porModelo: agrupar(linhas, (l) => l.modelo, (k) => k),
    nomeLoja: (id: string | null) => (id ? nomeLoja.get(id) ?? "Loja" : "—"),
  };
}

/** Dólar com 2 casas (centavos de dólar ainda contam: são muitas chamadas). */
export const dolar = (v: number) => `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 })}`;
export const milTokens = (v: number) => `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;

// ───── Piloto da regra 2: a mesma entrada nos dois modelos, lado a lado ─────
export type Comparacao = {
  id: string; criado_em: string; portal_id: string | null; analise: string; etapa: string | null;
  modelo_atual: string; modelo_novo: string; saida_atual: string | null; saida_nova: string | null; erro_novo: string | null;
  custo_atual: number | null; custo_novo: number | null; avaliacao: string | null;
};

/** Compara as duas saídas (JSON): iguais, ou quais campos mudaram. Texto livre: só diz se é igual. */
export function diferencas(a: string | null, b: string | null): { iguais: boolean; campos: string[] } {
  if (a == null || b == null) return { iguais: false, campos: ["sem saída do modelo novo"] };
  let ja: unknown, jb: unknown;
  try { ja = JSON.parse(a); jb = JSON.parse(b); } catch { return { iguais: a.trim() === b.trim(), campos: a.trim() === b.trim() ? [] : ["texto diferente"] }; }
  const campos: string[] = [];
  const andar = (x: unknown, y: unknown, caminho: string) => {
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (x && y && typeof x === "object" && typeof y === "object" && !Array.isArray(x) && !Array.isArray(y)) {
      for (const k of new Set([...Object.keys(x as object), ...Object.keys(y as object)])) andar((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], caminho ? `${caminho}.${k}` : k);
      return;
    }
    if (Array.isArray(x) && Array.isArray(y) && x.length !== y.length) { campos.push(`${caminho || "lista"} (${x.length} × ${y.length} itens)`); return; }
    campos.push(caminho || "resultado");
  };
  andar(ja, jb, "");
  return { iguais: !campos.length, campos };
}

export async function buscarComparacoes() {
  const sb = supabaseBrowser();
  const { data, error } = await sb.from("analise_comparacoes_custo").select("id, criado_em, portal_id, analise, etapa, modelo_atual, modelo_novo, saida_atual, saida_nova, erro_novo, custo_atual, custo_novo, avaliacao")
    .order("criado_em", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as Comparacao[];
}
