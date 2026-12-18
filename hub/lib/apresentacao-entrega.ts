"use client";

// Apresentação da entrega: tudo o que a equipe montou para a loja, contado direto do banco,
// para a CS mostrar o tamanho do que foi preparado e como a loja usa cada área.
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Campanha, MaterialCampanha } from "@/lib/campanha";

const sb = () => supabaseBrowser();

export type Aviso = { dia: string; titulo: string; texto: string };
export type Entrega = {
  id: string; loja: string; responsavel: string;
  oculto: string[]; trancado: string[]; areaCampanhas: boolean;
  campanhas: Campanha[];
  posts: number; reels: number; avisos: number; stories: number;
  conteudos: number; carrosseis: number; artes: number; modelos: number;
  plano: { mes: number; n: number; titulo: string; inicio: string | null }[];
  analise: string | null; clientes: number;
  bio: { slug: string; publicada: boolean } | null;
  materiais: (MaterialCampanha & { campanha: string; capaUrl?: string })[];
  vitrine: string[]; // até 8 artes prontas do calendário, para a abertura
  avisosPrimeira: Aviso[];
  /** Páginas prontas entregues em O que você recebeu (material com anexo .html). */
  paginas: { id: string; titulo: string; liberado: boolean }[];
};

const ehData = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k);
/** O texto que vai para o grupo, sem as notas para a loja. */
export const semNotas = (t: string) => t.split(/\n\n/).filter((b) => !/^(Foto|Observação|Cole no grupo)/.test(b.trim())).join("\n\n").trim();

export async function buscarEntregaCompleta(id: string): Promise<Entrega | null> {
  const [{ data: p }, { data: cs }, { data: ps }, { data: pi }, { data: an }, { count: cli }, { count: mods }, { data: bio }, { data: pgs }] = await Promise.all([
    sb().from("portais").select("id, loja, responsavel, menu_oculto, menu_trancado, area_campanhas, plano_titulos, plano_inicio").eq("id", id).maybeSingle(),
    sb().from("loja_campanhas").select("*").eq("portal_id", id).order("inicio"),
    sb().from("loja_posts").select("id, data, formato, imagens").eq("portal_id", id).order("data"),
    sb().from("plano_itens").select("mes").eq("portal_id", id),
    sb().from("loja_analise_perfil").select("status").eq("portal_id", id).maybeSingle(),
    sb().from("loja_clientes").select("id", { count: "exact", head: true }).eq("portal_id", id),
    sb().from("loja_modelos").select("id", { count: "exact", head: true }).eq("portal_id", id),
    sb().from("bio_paginas").select("slug, publicada").eq("portal_id", id).maybeSingle(),
    sb().from("consultoria_materiais").select("id, titulo, arquivo, liberado").eq("portal_id", id).ilike("arquivo", "%.html").order("created_at"),
  ]);
  if (!p) return null;
  const campanhas = (cs ?? []) as Campanha[];
  const itens = campanhas.flatMap((c) => Object.entries(c.dias ?? {}).filter(([k]) => ehData(k)).flatMap(([d, v]) => (v?.itens ?? []).map((it) => ({ c, d, it }))));
  const conta = (re: RegExp) => itens.filter(({ it }) => re.test(it.titulo)).length;
  const primeira = campanhas[0];
  const avisosPrimeira: Aviso[] = !primeira ? [] : itens.filter(({ c, it }) => c.id === primeira.id && /^aviso/i.test(it.titulo) && /grupo vip/i.test(it.titulo))
    .sort((a, b) => a.d.localeCompare(b.d)).map(({ d, it }) => ({ dia: d, titulo: it.titulo.replace(/^Aviso (\d+) do Grupo VIP · /i, "Mensagem $1 · "), texto: semNotas(it.texto ?? "") }));

  const posts = (ps ?? []) as { id: string; data: string; formato: string | null; imagens: { path: string }[] | null }[];
  const caminhos = posts.map((x) => x.imagens?.[0]?.path).filter((x): x is string => !!x).slice(0, 8);
  const assinadas = caminhos.length ? (await sb().storage.from("relatorios").createSignedUrls(caminhos, 3600)).data ?? [] : [];

  const materiais = campanhas.flatMap((c) => (c.materiais ?? []).map((m) => ({ ...m, campanha: c.nome })));
  const capas = materiais.map((m) => m.capa).filter((x): x is string => !!x && !/^https?:/.test(x));
  const capasUrl = capas.length ? (await sb().storage.from("relatorios").createSignedUrls(capas, 3600)).data ?? [] : [];
  const urlCapa = (c?: string) => (!c ? undefined : /^https?:/.test(c) ? c : (capasUrl.find((u) => u.path === c)?.signedUrl ?? undefined));

  const meses = new Map<number, number>();
  for (const x of (pi ?? []) as { mes: number }[]) meses.set(x.mes, (meses.get(x.mes) ?? 0) + 1);
  const titulos = (p.plano_titulos ?? {}) as Record<string, string>;

  return {
    id: p.id, loja: p.loja ?? "", responsavel: p.responsavel ?? "",
    oculto: p.menu_oculto ?? [], trancado: p.menu_trancado ?? [], areaCampanhas: !!p.area_campanhas,
    campanhas,
    posts: conta(/^post/i), reels: conta(/reels/i) + posts.filter((x) => /reels/i.test(x.formato ?? "")).length, avisos: conta(/^aviso/i), stories: conta(/stor(y|ies)/i),
    conteudos: posts.length, carrosseis: posts.filter((x) => /carrossel/i.test(x.formato ?? "")).length, artes: posts.reduce((s, x) => s + (x.imagens?.length ?? 0), 0), modelos: mods ?? 0,
    plano: [...meses.entries()].sort((a, b) => a[0] - b[0]).map(([mes, n]) => ({ mes, n, titulo: titulos[String(mes)] ?? "", inicio: p.plano_inicio ?? null })),
    analise: (an as { status?: string } | null)?.status ?? null, clientes: cli ?? 0,
    bio: (bio as { slug: string; publicada: boolean } | null) ?? null,
    materiais: materiais.map((m) => ({ ...m, capaUrl: urlCapa(m.capa) })),
    vitrine: assinadas.map((a) => a.signedUrl).filter(Boolean) as string[],
    avisosPrimeira,
    paginas: ((pgs ?? []) as { id: string; titulo: string; liberado: boolean }[]).map(({ id: pid, titulo, liberado }) => ({ id: pid, titulo, liberado })),
  };
}
