"use client";

// Envio dos dados da entrada: o que a cliente já mandou e o que falta (vídeo de boas-vindas, Dados da loja e equipe),
// para a CS ver rápido sem abrir o portal. Mandou tudo: o Diagnóstico sai na quarta-feira depois de 5 dias úteis.
import { supabaseBrowser } from "@/lib/supabase/client";
import { ETAPAS } from "@/lib/conteudo";
import { prazoDiagnostico } from "@/lib/entrada";

export type EnvioDados = {
  video: boolean;
  etapas: { numero: number; titulo: string; feita: boolean }[];
  /** null = loja sem equipe (o passo não existe para ela). */
  equipe: boolean | null;
  enviadoEm: string | null;
  prazo: string | null;
  diagnostico: boolean;
};

/** O envio de cada portal (ou dos portais pedidos). */
export async function buscarEnvios(ids?: string[]): Promise<Map<string, EnvioDados>> {
  const sb = supabaseBrowser();
  let qp = sb.from("portais").select("id, sem_equipe, tipo").eq("ativo", true);
  let qe = sb.from("portal_entrada").select("portal_id, video_visto_em, dados_enviados_em");
  let qs = sb.from("personalizacao").select("portal_id, etapa, concluida");
  let qq = sb.from("loja_equipe").select("portal_id").eq("ativo", true);
  let qd = sb.from("loja_diagnostico").select("portal_id").eq("status", "liberada");
  if (ids) { qp = qp.in("id", ids); qe = qe.in("portal_id", ids); qs = qs.in("portal_id", ids); qq = qq.in("portal_id", ids); qd = qd.in("portal_id", ids); }
  const [{ data: portais }, { data: entrada }, { data: pers }, { data: equipe }, { data: diag }] = await Promise.all([qp, qe, qs.limit(10000), qq.limit(10000), qd]);
  const out = new Map<string, EnvioDados>();
  for (const p of (portais ?? []) as { id: string; sem_equipe: boolean | null; tipo: string | null }[]) {
    if (p.tipo === "Curso") continue;
    const e = (entrada ?? []).find((x) => x.portal_id === p.id) as { video_visto_em: string | null; dados_enviados_em: string | null } | undefined;
    const feitas = new Set((pers ?? []).filter((x) => x.portal_id === p.id && x.concluida).map((x) => x.etapa as number));
    out.set(p.id, {
      video: !!e?.video_visto_em,
      etapas: ETAPAS.map((x) => ({ numero: x.numero, titulo: x.titulo, feita: feitas.has(x.numero) })),
      equipe: p.sem_equipe ? null : (equipe ?? []).some((x) => x.portal_id === p.id),
      enviadoEm: e?.dados_enviados_em ?? null,
      prazo: e?.dados_enviados_em ? prazoDiagnostico(e.dados_enviados_em) : null,
      diagnostico: (diag ?? []).some((x) => x.portal_id === p.id),
    });
  }
  return out;
}

/** O que ainda falta, em palavras ("Vídeo de boas-vindas", "Dados da loja: Time de vendas", "Cadastrar a equipe"). */
export function faltasDoEnvio(e: EnvioDados): string[] {
  if (e.enviadoEm) return [];
  const f: string[] = [];
  if (!e.video) f.push("Vídeo de boas-vindas");
  const etapas = e.etapas.filter((x) => !x.feita).map((x) => x.titulo);
  if (etapas.length) f.push(`Dados da loja: ${etapas.join(", ")}`);
  if (e.equipe === false) f.push("Cadastrar a equipe");
  return f;
}

/** "5 de 8 etapas" dos Dados da loja. */
export const etapasFeitas = (e: EnvioDados) => `${e.etapas.filter((x) => x.feita).length} de ${e.etapas.length} etapas`;
