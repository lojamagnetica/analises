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
