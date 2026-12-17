"use client";

// Busca no banco o que está vencido numa loja (Plano de Ação, combinados e reuniões sem resumo). As contas ficam em vencidos-calculo.ts.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { fimDoMesPlano } from "@/lib/periodo-plano";
import { calcularVencidos, type Vencido } from "@/lib/vencidos-calculo";

export type { Vencido } from "@/lib/vencidos-calculo";

export async function buscarVencidos(portalId: string): Promise<Vencido[]> {
  const sb = supabaseBrowser();
  const [{ data: portal }, { data: plano }, { data: combinados }, { data: reunioes }, { data: rascunhos }] = await Promise.all([
    sb.from("portais").select("inicio, plano_inicio").eq("id", portalId).maybeSingle(),
    sb.from("plano_itens").select("id, mes, texto, feito").eq("portal_id", portalId),
    sb.from("loja_combinados").select("id, texto, prazo, status, quem").eq("portal_id", portalId).eq("status", "aberto"),
    sb.from("reunioes").select("id, titulo, data, selecionar, ata").eq("portal_id", portalId),
    sb.from("reunioes_rascunho").select("reuniao_id, resumo").eq("portal_id", portalId),
  ]);
  const comRascunho = new Set(((rascunhos ?? []) as { reuniao_id: string; resumo: string | null }[]).filter((r) => (r.resumo ?? "").trim()).map((r) => r.reuniao_id));
  const p = (portal ?? {}) as { inicio?: string | null; plano_inicio?: string | null };
  return calcularVencidos({
    hoje: hoje(),
    agora: new Date().toISOString(),
    plano: ((plano ?? []) as { id: string; mes: number; texto: string; feito: boolean }[]).map((i) => ({ ...i, fim: fimDoMesPlano(i.mes, p.plano_inicio, p.inicio) })),
    combinados: (combinados ?? []) as Parameters<typeof calcularVencidos>[0]["combinados"],
    reunioes: ((reunioes ?? []) as { id: string; titulo: string; data: string; selecionar: string; ata: string | null }[]).map((r) => ({ ...r, rascunho: comRascunho.has(r.id) })),
  });
}
