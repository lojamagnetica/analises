"use client";

// Designs prontos tirados dos kits do Canva, fiéis ao Canva (cada kit com o seu estilo), separados por nicho.
// A loja escolhe no Montador, troca textos e fotos (as fotos de exemplo já vêm no design) e baixa a imagem.
import { supabaseBrowser } from "@/lib/supabase/client";
import { lerDefinicao, type Campo, type Modelo } from "@/lib/modelos";

const sb = () => supabaseBrowser();
export const TODOS_NICHOS = "Todos os nichos";

export type Design = {
  id: string; segmento: string; colecao: string; nome: string; grupo: string; ordem: number;
  largura: number; altura: number; campos: Campo[]; liberado: boolean;
  /** Categoria de Avisos e datas (horarios, contratacao, datas, avisos). Vazio = design do Montador. */
  categoria?: string | null;
  /** Modelo exclusivo de uma loja (migração 0344): só ela vê; sem, vale a pasta do segmento. */
  portal_id?: string | null;
  /** Biblioteca: objetivo (vender, desejo, prova, novidade), capa (imagem do design original), origem (canva ou print),
   *  situação (revisar, aprovado, devolvido, nao_reproduzivel), motivo e o original enviado pela equipe. */
  objetivo?: string | null; capa?: string | null; origem?: string; situacao?: string; motivo?: string | null; original?: string | null;
  /** O mapa do agente (tipo de cada ponto trocável), para a revisão. */
  zonas?: { tipo: string }[] | null;
  /** Logo inicial quando a loja abre o modelo ("" como no modelo, "sem", ou um canto) e outros segmentos em que ele aparece. */
  logo_preset?: string | null; segmentos_extra?: string[] | null;
};
const COLUNAS = "id,segmento,colecao,nome,grupo,ordem,largura,altura,campos,liberado,categoria,objetivo,capa,origem,situacao,motivo,original,logo_preset,segmentos_extra,portal_id";

export async function listarDesigns(soLiberados = false): Promise<Design[]> {
  let q = sb().from("modelos_design").select(COLUNAS).order("segmento").order("colecao").order("ordem");
  // A loja só vê o que foi aprovado (modelo vindo de print ou link do Canva passa antes por "Modelos para revisar").
  if (soLiberados) q = q.eq("liberado", true).eq("situacao", "aprovado");
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Design[];
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
/** Os designs do nicho da loja e os que servem para todos os nichos. */
export function doNicho(lista: Design[], segmento: string | null): Design[] {
  const seg = segmento ? norm(segmento) : "";
  const casa = (x: string) => { const s = norm(x); return !!seg && (s === seg || seg.includes(s) || s.includes(seg)); };
  return lista.filter((d) => norm(d.segmento) === norm(TODOS_NICHOS) || casa(d.segmento) || (d.segmentos_extra ?? []).some(casa));
}

/** O design no formato do editor de modelos (o HTML vem de modelos_design, não do Storage). */
export const comoModelo = (d: Design): Modelo => ({
  id: d.id, portal_id: "", nome: d.nome, grupo: d.colecao, largura: d.largura, altura: d.altura,
  arquivo: `design:${d.id}`, campos: d.campos, ordem: d.ordem, logo_preset: d.logo_preset ?? "",
});

/** A equipe sobe os .html (um ou vários). Nicho e coleção vêm de dentro do arquivo; se faltar, usa os do formulário. */
export async function subirDesigns(arquivos: File[], padrao: { segmento: string; colecao: string }, aviso?: (t: string) => void) {
  let n = 0;
  for (const f of arquivos) {
    const html = await f.text();
    const d = lerDefinicao(html);
    const bruto = JSON.parse(html.match(/<script[^>]*id=["']modelo["'][^>]*>([\s\S]*?)<\/script>/i)![1]);
    const segmento = String(bruto.segmento || padrao.segmento || "").trim();
    const colecao = String(bruto.colecao || padrao.colecao || d.grupo.split(" · ")[0] || "").trim();
    if (!segmento || !colecao) throw new Error(`${f.name}: falta o nicho ou a coleção.`);
    // "categoria" dentro do arquivo (horarios, contratacao, datas, avisos) põe o design direto em Avisos e datas.
    const cat = ["horarios", "contratacao", "datas", "avisos"].includes(bruto.categoria) ? { categoria: bruto.categoria as string } : {};
    const { error } = await sb().from("modelos_design").upsert(
      { segmento, colecao, nome: d.nome, grupo: d.grupo, ordem: d.ordem, largura: d.largura, altura: d.altura, campos: d.campos, html, ...cat },
      { onConflict: "colecao,nome" },
    );
    if (error) throw new Error(`${f.name}: ${error.message}`);
    aviso?.(`Subindo… ${++n} de ${arquivos.length}`);
  }
  return n;
}

export async function liberarColecao(colecao: string, liberado: boolean) {
  // Só os aprovados: modelo vindo de print ou do Canva só é liberado pela revisão lado a lado.
  const { error } = await sb().from("modelos_design").update({ liberado }).eq("colecao", colecao).eq("situacao", "aprovado");
  if (error) throw new Error(error.message);
}
export async function liberarDesign(id: string, liberado: boolean) {
  const { error } = await sb().from("modelos_design").update({ liberado }).eq("id", id);
  if (error) throw new Error(error.message);
}
export async function mudarNicho(colecao: string, segmento: string) {
  const { error } = await sb().from("modelos_design").update({ segmento }).eq("colecao", colecao);
  if (error) throw new Error(error.message);
}
/** Põe a coleção numa categoria de Avisos e datas (ou tira, com null): ela sai do Montador e vai para a gaveta da loja. */
export async function mudarCategoria(colecao: string, categoria: string | null) {
  const { data, error } = await sb().from("modelos_design").update({ categoria }).eq("colecao", colecao).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
}
export async function excluirDesign(id: string) {
  const { error } = await sb().from("modelos_design").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
