"use client";

// Designs prontos tirados dos kits do Canva, fiéis ao Canva (cada kit com o seu estilo), separados por nicho.
// A loja escolhe no Montador, troca textos e fotos (as fotos de exemplo já vêm no design) e baixa a imagem.
import { supabaseBrowser } from "@/lib/supabase/client";
import { coresPorPapel, esquecerHtml, fotosDoHtml, lerDefinicao, VAZIA, type Campo, type Modelo, type Valores } from "@/lib/modelos";

const sb = () => supabaseBrowser();
export const TODOS_NICHOS = "Todos os nichos";

export type Design = {
  id: string; segmento: string; colecao: string; nome: string; grupo: string; ordem: number;
  largura: number; altura: number; campos: Campo[]; liberado: boolean;
  /** Categoria de Avisos e datas (horarios, contratacao, datas, avisos). Vazio = design do Montador. */
  categoria?: string | null;
  /** Legenda sugerida, que sobe com a peça (migração 0378). Vazia = a do objetivo. */
  legenda?: string;
  /** Modelo exclusivo de uma loja (migração 0344): só ela vê; sem, vale a pasta do segmento. */
  portal_id?: string | null;
  /** Biblioteca: objetivo (vender, desejo, prova, novidade), capa (imagem do design original), origem (canva ou print),
   *  situação (revisar, aprovado, devolvido, nao_reproduzivel), motivo e o original enviado pela equipe. */
  objetivo?: string | null; capa?: string | null; origem?: string; situacao?: string; motivo?: string | null; original?: string | null;
  /** O mapa do agente (tipo de cada ponto trocável), para a revisão. */
  zonas?: { tipo: string }[] | null;
  /** Logo inicial quando a loja abre o modelo ("" como no modelo, "sem", ou um canto) e outros segmentos em que ele aparece. */
  logo_preset?: string | null; segmentos_extra?: string[] | null;
  /** O que a equipe ajustou e salvou no modelo (migração 0376). As fotos salvas ficam em fotos_modelo e vêm com o HTML. */
  ajustes?: Valores | null;
};
const COLUNAS = "id,segmento,colecao,nome,grupo,ordem,largura,altura,campos,liberado,categoria,objetivo,capa,origem,situacao,motivo,original,logo_preset,segmentos_extra,portal_id,ajustes,legenda";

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
export const comoModelo = (d: Design, carrossel?: string): Modelo => ({
  id: d.id, portal_id: "", nome: d.nome, grupo: d.colecao, largura: d.largura, altura: d.altura,
  arquivo: `design:${d.id}${carrossel ? `@${carrossel}` : ""}`, campos: d.campos, ordem: d.ordem, logo_preset: d.logo_preset ?? "", ajustes: d.ajustes ?? {},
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

// ─── A equipe ajusta o modelo na mesma tela da loja (pedido da Camilla, 27/12/2026) ───
/** Foto menor para morar no modelo: 1400 px em JPG; peça sem fundo (PNG) continua PNG, com 1000 px. */
function encolher(src: string): Promise<string> {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => {
      const png = /^data:image\/png/.test(src);
      const k = Math.min(1, (png ? 1000 : 1400) / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      ok(png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.84));
    };
    img.onerror = () => falha(new Error("Não consegui ler a foto."));
    img.src = src;
  });
}
/** Separa o que muda em relação à base: textos e posições de um lado, fotos do outro. A logo e as cores são de cada
 *  loja: a escolha de qual logo não entra no modelo e a cor da paleta entra pelo papel dela ("@destaque"). */
export async function separarAjustes(m: Modelo, base: Valores, v: Valores, html: string): Promise<{ ajustes: Valores; fotos: Record<string, string> }> {
  const ajustes: Valores = {}, fotos = { ...fotosDoHtml(html) };
  const fotosDoModelo = new Set(m.campos.filter((c) => c.tipo === "foto").map((c) => c.chave));
  const novo: Valores = { ...v, __cores: coresPorPapel(html, v) };
  delete novo.__logo_id;
  for (const k of new Set([...Object.keys(base), ...Object.keys(novo)])) {
    const x = novo[k] ?? "";
    if (fotosDoModelo.has(k)) {
      if (x === VAZIA) { fotos[k] = ""; continue; }
      if (x.startsWith("data:")) { fotos[k] = await encolher(x); continue; }
    }
    if (k !== "__logo_id" && x !== (base[k] ?? "")) ajustes[k] = x;
  }
  return { ajustes, fotos };
}
async function mudarDesign(ids: string[], campos: Record<string, unknown>): Promise<void> {
  if (!ids.length) return;
  const { data, error } = await sb().from("modelos_design").update(campos).in("id", ids).select("id");
  if (error) throw new Error(error.message);
  if ((data ?? []).length < ids.length) throw new Error("Não salvou tudo: parte dos modelos não mudou no banco. Recarregue a página.");
}
/** Salva no modelo: as lojas passam a abrir a arte assim. Devolve os ajustes gravados. */
export async function salvarNoModelo(d: Design, v: Valores, html: string): Promise<Valores> {
  const m = comoModelo({ ...d, ajustes: {} });
  const base = { ...Object.fromEntries(m.campos.map((c) => [c.chave, c.valor ?? ""])), ...(m.logo_preset ? { __logo: m.logo_preset } : {}) };
  const { ajustes, fotos } = await separarAjustes(m, base, v, html);
  await mudarDesign([d.id], { ajustes, fotos_modelo: fotos });
  esquecerHtml(d.id);
  return ajustes;
}
/** Volta ao modelo de origem: tira os ajustes e as fotos que a equipe salvou. */
export async function voltarAoOriginal(id: string) { await mudarDesign([id], { ajustes: {}, fotos_modelo: {} }); esquecerHtml(id); }
export const aprovarDesigns = (ids: string[], por: string) => mudarDesign(ids, { situacao: "aprovado", liberado: true, motivo: null, revisado_por: por, revisado_em: new Date().toISOString() });
export const salvarLegendaDoModelo = (id: string, legenda: string) => mudarDesign([id], { legenda });
/** Sai das lojas e volta a rascunho (só a equipe vê). Também traz de volta o modelo excluído. */
export const voltarARascunho = (ids: string[]) => mudarDesign(ids, { situacao: "revisar", liberado: false, motivo: null });
/** Excluir pelo Montador: some da biblioteca e fica guardado, para dar para trazer de volta. */
export const EXCLUIDO = "Excluído no Montador";
export const guardarExcluido = (id: string, por: string) => mudarDesign([id], { situacao: "devolvido", liberado: false, motivo: `${EXCLUIDO} por ${por}`, revisado_por: por, revisado_em: new Date().toISOString() });
