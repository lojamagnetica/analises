"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { BASE } from "@/lib/config";

// Foto da loja (pele 2026): topo do Início, Leitura da semana e cabeçalho da vendedora.
// Fica no bucket público "marcas", na pasta da loja; sem foto, o Hub usa a seda bordô (var --seda).
const sb = () => supabaseBrowser();

/** O endereço público da foto (ou null). */
export const urlCapa = (caminho: string | null | undefined) => {
  if (!caminho) return null;
  // "padrao:<segmento>": a foto oficial que vem com o Hub (public/segmentos), enquanto a equipe não sobe outra.
  if (caminho.startsWith("padrao:")) { const seg = caminho.slice(7); return (PADRAO as readonly string[]).includes(seg) ? `${BASE}/segmentos/${seg}.jpg` : null; }
  return sb().storage.from("marcas").getPublicUrl(caminho).data.publicUrl;
};

/** Segmentos que já têm foto oficial dentro do Hub (public/segmentos/<segmento>.jpg). */
const PADRAO = ["feminino", "moda_intima", "masculino", "infantil", "calcados"] as const;

/** O caminho da foto do topo de um segmento: a que a equipe subiu ou a padrão do Hub. */
export const fotoDoSegmento = (fotos: FotosSegmento | null | undefined, seg: Segmento) => fotos?.[seg] ?? `padrao:${seg}`;

/** O estilo que põe a foto na camada de fundo (a seda bordô fica quando não tem foto). */
export const estiloCapa = (caminho: string | null | undefined): React.CSSProperties => {
  const url = urlCapa(caminho);
  return url ? ({ ["--foto-loja" as string]: `url("${url}")` } as React.CSSProperties) : {};
};

// Foto do topo do Início e do cabeçalho da vendedora: foto oficial por segmento, escolhida pela equipe
// (Empresa › Marca). Fica na pasta "segmentos" do bucket "marcas"; os caminhos ficam em hub_config "fotos_segmento".
export const SEGMENTOS = [
  { id: "feminino", nome: "Moda feminina" },
  { id: "moda_intima", nome: "Moda íntima" },
  { id: "masculino", nome: "Moda masculina" },
  { id: "infantil", nome: "Infantil" },
  { id: "calcados", nome: "Calçados" },
  { id: "acessorios", nome: "Acessórios" },
] as const;
export type Segmento = (typeof SEGMENTOS)[number]["id"];
export type FotosSegmento = Partial<Record<Segmento, string>>;

/** O segmento da foto da loja: o que a equipe escolheu; sem escolha, deduz pelo segmento e pelo nome (igual à função segmento_capa_de do banco). */
export function segmentoDaLoja(p: { segmento_capa?: string | null; segmento?: string | null; loja?: string | null }): Segmento {
  if (p.segmento_capa && SEGMENTOS.some((s) => s.id === p.segmento_capa)) return p.segmento_capa as Segmento;
  const t = `${p.segmento ?? ""} ${p.loja ?? ""}`;
  if (/(lingerie|[ií]ntima)/i.test(t)) return "moda_intima";
  if (/(kids|baby|infantil|crian)/i.test(t)) return "infantil";
  if (/(cal[cç]ad|sapat)/i.test(t)) return "calcados";
  if (/mascul/i.test(p.segmento ?? "")) return "masculino";
  return "feminino";
}

/** Os segmentos da loja (multimarca vende mais de um), o principal primeiro. O principal é o da foto (segmentoDaLoja);
 *  os outros valem para tudo o que filtra por segmento (Montador, Pautas). Sem lista, só o principal. */
export function segmentosDaLoja(p: { segmentos?: string[] | null; segmento_capa?: string | null; segmento?: string | null; loja?: string | null }): Segmento[] {
  const principal = segmentoDaLoja(p);
  const lista = (p.segmentos ?? []).filter((x): x is Segmento => SEGMENTOS.some((s) => s.id === x));
  return [principal, ...lista.filter((x) => x !== principal)];
}

/** Nome do segmento para a tela (ex.: "Moda feminina"). */
export const nomeSegmento = (id: string) => SEGMENTOS.find((s) => s.id === id)?.nome ?? id;

/** Equipe: grava os segmentos da loja e o principal (a foto do topo). Confere que a linha mudou. */
export async function gravarSegmentos(portalId: string, segmentos: Segmento[], principal: Segmento) {
  if (!segmentos.length) throw new Error("Marque pelo menos um segmento.");
  const lista = [principal, ...segmentos.filter((x) => x !== principal)];
  const { data, error } = await sb().from("portais").update({ segmentos: lista, segmento_capa: principal }).eq("id", portalId).select("id, segmentos, segmento_capa");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
  return data[0] as { segmentos: string[]; segmento_capa: string };
}

export async function lerFotosSegmento(): Promise<FotosSegmento> {
  const { data } = await sb().from("hub_config").select("valor").eq("chave", "fotos_segmento").maybeSingle();
  return (data?.valor as FotosSegmento | undefined) ?? {};
}

async function gravarFotos(f: FotosSegmento) {
  const { data, error } = await sb().from("hub_config").upsert({ chave: "fotos_segmento", valor: f, updated_at: new Date().toISOString() }).select("chave");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
}

/** A equipe troca a foto oficial de um segmento. Apaga a anterior depois que a nova entrou. */
export async function trocarFotoSegmento(seg: Segmento, arquivo: File) {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha uma foto.");
  if (arquivo.size > 20 * 1024 * 1024) throw new Error("A foto passa de 20 MB.");
  const ext = (arquivo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const caminho = `segmentos/${seg}-${Date.now()}.${ext}`;
  const { error } = await sb().storage.from("marcas").upload(caminho, arquivo, { upsert: false, contentType: arquivo.type });
  if (error) throw new Error("Não deu para subir a foto. Confira a internet e tente de novo.");
  const atual = await lerFotosSegmento();
  try { await gravarFotos({ ...atual, [seg]: caminho }); }
  catch (e) { await sb().storage.from("marcas").remove([caminho]).catch(() => null); throw e; }
  if (atual[seg]) await sb().storage.from("marcas").remove([atual[seg]!]).catch(() => null);
}

/** Tira a foto do segmento: o topo volta para a seda bordô. */
export async function tirarFotoSegmento(seg: Segmento) {
  const atual = await lerFotosSegmento();
  const antiga = atual[seg];
  const resto = { ...atual }; delete resto[seg];
  await gravarFotos(resto);
  if (antiga) await sb().storage.from("marcas").remove([antiga]).catch(() => null);
}
