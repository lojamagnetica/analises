"use client";

// Biblioteca de modelos do Montador: pastas por segmento e objetivo declarado em cada modelo.
// A loja abre a pasta do segmento dela e escolhe pelo objetivo, olhando a capa (o design original montado).
// A equipe sobe o print (ou o link do Canva) do design validado; o agente (função modelo-converter) mapeia os pontos
// trocáveis SOBRE o original, sem redesenhar, e o modelo cai em "Modelos para revisar" até a Camilla aprovar.
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Design } from "@/lib/modelos-design";

const sb = () => supabaseBrowser();
const norm = (s: string) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export type Objetivo = "vender" | "desejo" | "prova" | "novidade";
export const OBJETIVOS: { id: Objetivo; nome: string; ajuda: string }[] = [
  { id: "vender", nome: "Vender produto", ajuda: "Peça, preço e como comprar" },
  { id: "desejo", nome: "Gerar desejo", ajuda: "Look, inspiração e estilo" },
  { id: "prova", nome: "Prova", ajuda: "Cliente real, depoimento e bastidor" },
  { id: "novidade", nome: "Novidade", ajuda: "Chegou, reposição, lançamento e avisos" },
];
export const nomeObjetivo = (o?: string | null) => OBJETIVOS.find((x) => x.id === o)?.nome ?? "Sem objetivo";

/** As pastas da biblioteca. Os nomes antigos de segmento continuam no banco; a pasta é só o agrupamento (nada quebra). */
export const PASTAS: { id: string; nome: string; casa: (seg: string) => boolean }[] = [
  { id: "feminino", nome: "Feminino", casa: (s) => /feminin|^multimarca$/.test(s) },
  { id: "masculino", nome: "Masculino", casa: (s) => /masculin/.test(s) },
  { id: "infantil", nome: "Infantil", casa: (s) => /infantil|kids|bebe/.test(s) },
  { id: "intimo", nome: "Íntimo", casa: (s) => /lingerie|intim/.test(s) },
  { id: "calcados", nome: "Calçados", casa: (s) => /calcad|sapat/.test(s) },
  { id: "acessorios", nome: "Acessórios", casa: (s) => /acessori/.test(s) },
  { id: "joias", nome: "Joias e semijoias", casa: (s) => /joia/.test(s) },
  { id: "fitness", nome: "Moda fitness", casa: (s) => /fitness/.test(s) },
  { id: "brecho", nome: "Brechó", casa: (s) => /brecho/.test(s) },
  { id: "tecidos", nome: "Tecidos", casa: (s) => /tecido/.test(s) },
  { id: "utilidades", nome: "Utilidades e papelaria", casa: (s) => /utilidade|papelaria|livraria|miudeza/.test(s) },
];
export const TODOS = "todos";
/** A pasta de um segmento (ou "todos" para "Todos os nichos" e o que não casar com nenhuma). */
export function pastaDe(segmento: string | null | undefined): string {
  const s = norm(segmento ?? "");
  if (!s || /todos/.test(s)) return TODOS;
  return PASTAS.find((p) => p.casa(s))?.id ?? TODOS;
}
export const nomePasta = (id: string) => (id === TODOS ? "Para todos os segmentos" : PASTAS.find((p) => p.id === id)?.nome ?? id);

/** O segmento da loja (portais.segmento ou o do cadastro) na pasta da biblioteca. */
export function pastaDaLoja(segmentoPortal: string | null | undefined, doCadastro: string | null | undefined): string {
  const porPortal: Record<string, string> = { feminino: "feminino", masculino: "masculino", infantil: "infantil", moda_intima: "intimo", calcados: "calcados", acessorios: "acessorios" };
  if (segmentoPortal && porPortal[segmentoPortal]) return porPortal[segmentoPortal];
  const p = pastaDe(doCadastro);
  return p === TODOS ? "feminino" : p;
}

/** As pastas de todos os segmentos da loja (multimarca), a do principal primeiro. `nichos`: o nicho do cadastro e o tipo
 *  da loja (brechó, tecidos, papelaria, joias…), que continuam valendo. Loja de nicho sem segmento marcado pela equipe
 *  (o feminino só deduzido) fica só com o nicho, como antes. */
export function pastasDaLoja(segmentos: string[], nichos: (string | null | undefined)[], marcadoPelaEquipe = true): string[] {
  const porPortal: Record<string, string> = { feminino: "feminino", masculino: "masculino", infantil: "infantil", moda_intima: "intimo", calcados: "calcados", acessorios: "acessorios" };
  const dosNichos = nichos.map(pastaDe).filter((p) => p !== TODOS);
  const deNicho = dosNichos.filter((p) => !Object.values(porPortal).includes(p));
  if (deNicho.length && !marcadoPelaEquipe) return [...new Set(deNicho)];
  const ps = [...segmentos.map((s) => porPortal[s]).filter(Boolean), ...dosNichos];
  return ps.length ? [...new Set(ps)] : ["feminino"];
}

/** Loja só de utilidades e livraria/papelaria: não recebe as campanhas do mês de moda ("Todos os nichos"), só a que for do
 *  segmento dela (pedido da Camilla, 27/12/2026). */
export const recebeCampanhaDeModa = (pastas: string[]) => !pastas.length || pastas.some((p) => p !== "utilidades");

/** As pastas de um modelo: a do segmento dele e as que a equipe marcou a mais (segmentos_extra). */
export const pastasDe = (d: Pick<Design, "segmento" | "segmentos_extra">) => [pastaDe(d.segmento), ...(d.segmentos_extra ?? []).map(pastaDe)];
/** Modelos da pasta: os do segmento, os marcados também nele e os que valem para todos. */
export const daPasta = (lista: Design[], pasta: string) => lista.filter((d) => { const ps = pastasDe(d); return ps.includes(pasta) || ps[0] === TODOS; });

// ───── Equipe: subir o print ou o link do Canva e revisar ─────
export const SITUACOES: Record<string, string> = { revisar: "Para revisar", aprovado: "Aprovado", devolvido: "Devolvido", nao_reproduzivel: "Não reproduzível" };

/** Sobe o print (imagem) no balde público "conteudo" e devolve o caminho e o tamanho em px. */
async function subirOriginal(f: File): Promise<{ caminho: string; url: string; largura: number; altura: number }> {
  const dim = await new Promise<{ w: number; h: number }>((ok, falha) => {
    const u = URL.createObjectURL(f); const im = new Image();
    im.onload = () => { ok({ w: im.naturalWidth, h: im.naturalHeight }); URL.revokeObjectURL(u); };
    im.onerror = () => { URL.revokeObjectURL(u); falha(new Error(`"${f.name}" não é uma imagem que o Hub consiga abrir.`)); };
    im.src = u;
  });
  const ext = (f.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const caminho = `biblioteca/originais/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from("conteudo").upload(caminho, f, { contentType: f.type || undefined, upsert: false });
  if (error) throw new Error(error.message);
  return { caminho, url: sb().storage.from("conteudo").getPublicUrl(caminho).data.publicUrl, largura: dim.w, altura: dim.h };
}

export type Conversao = { id: string | null; nome: string; situacao: string; motivo: string | null };

/** Converte prints (um ou vários, na ordem) em modelos para revisar. */
export async function converterPrints(arquivos: File[], o: { segmento: string; objetivo: Objetivo; colecao: string }, aviso?: (t: string) => void): Promise<Conversao[]> {
  const feitos: Conversao[] = [];
  for (let i = 0; i < arquivos.length; i++) {
    const f = arquivos[i];
    aviso?.(`Convertendo ${i + 1} de ${arquivos.length}: ${f.name}…`);
    const orig = await subirOriginal(f);
    feitos.push(await chamarAgente({ ...o, original: orig.caminho, url: orig.url, largura: orig.largura, altura: orig.altura, nome: f.name.replace(/\.[^.]+$/, ""), ordem: i }));
  }
  return feitos;
}

/** Link do Canva (um design ou um pacote): o agente abre o link e converte página por página, na ordem. */
export async function converterCanva(link: string, o: { segmento: string; objetivo: Objetivo; colecao: string }): Promise<Conversao[]> {
  const { data, error } = await sb().functions.invoke("modelo-converter", { body: { canva: link.trim(), ...o } });
  if (error) throw new Error(await mensagemDoErro(error));
  return ((data as { modelos?: Conversao[] })?.modelos ?? []);
}

async function chamarAgente(corpo: Record<string, unknown>): Promise<Conversao> {
  const { data, error } = await sb().functions.invoke("modelo-converter", { body: corpo });
  if (error) throw new Error(await mensagemDoErro(error));
  return ((data as { modelos?: Conversao[] })?.modelos ?? [])[0] ?? { id: null, nome: String(corpo.nome), situacao: "erro", motivo: "O agente não respondeu." };
}
async function mensagemDoErro(e: unknown): Promise<string> {
  const ctx = (e as { context?: Response }).context;
  try { const j = await ctx?.json(); if (j?.erro) return String(j.erro); } catch { /* segue */ }
  return (e as Error).message ?? "Não consegui converter.";
}

export async function listarParaRevisar(): Promise<Design[]> {
  const { data, error } = await sb().from("modelos_design").select("id,segmento,colecao,nome,grupo,ordem,largura,altura,campos,liberado,categoria,objetivo,capa,origem,situacao,motivo,original,revisado_por,revisado_em,zonas,logo_preset,segmentos_extra")
    .in("situacao", ["revisar", "nao_reproduzivel", "devolvido"]).order("criado_em", { ascending: true }).order("ordem");
  if (error) throw new Error(error.message);
  return (data ?? []) as Design[];
}

/** Reconverter: o agente lê de novo o mesmo original; a conversão nova entra na fila e a antiga fica "substituida" (nada é apagado). */
export async function reconverterModelo(d: Pick<Design, "id" | "nome" | "colecao" | "segmento" | "objetivo" | "original" | "capa" | "largura" | "altura" | "ordem">): Promise<Conversao> {
  if (!d.original || !d.capa) throw new Error("Este modelo não guardou o original. Suba o arquivo de novo.");
  // A antiga sai da fila antes (libera o nome); se o agente falhar, ela volta como estava.
  const { data: antes } = await sb().from("modelos_design").select("situacao").eq("id", d.id).maybeSingle();
  const { data, error } = await sb().from("modelos_design").update({ situacao: "substituido" }).eq("id", d.id).select("id");
  if (error || !data?.length) throw new Error("Não consegui tirar a conversão antiga da fila. Atualize a página.");
  const voltar = () => sb().from("modelos_design").update({ situacao: antes?.situacao ?? "devolvido" }).eq("id", d.id);
  let nova: Conversao;
  try { nova = await chamarAgente({ original: d.original, url: d.capa, largura: d.largura, altura: d.altura, nome: d.nome, ordem: d.ordem ?? 0, segmento: d.segmento, objetivo: d.objetivo ?? "desejo", colecao: d.colecao }); }
  catch (e) { await voltar(); throw e; }
  if (!nova.id) { await voltar(); throw new Error(nova.motivo ?? "O agente não converteu. Tente de novo."); }
  await sb().from("modelos_design").update({ substituido_por: nova.id }).eq("id", d.id);
  return nova;
}

/** Aprovar: entra na biblioteca das lojas. Devolver: sai da fila com a nota. Nada é apagado. */
export async function decidirModelo(id: string, decisao: "aprovado" | "devolvido", por: string, nota?: string) {
  const mudar: Record<string, unknown> = { situacao: decisao, liberado: decisao === "aprovado", revisado_por: por, revisado_em: new Date().toISOString() };
  if (decisao === "devolvido") mudar.motivo = nota?.trim() || "Devolvido na revisão.";
  const { data, error } = await sb().from("modelos_design").update(mudar).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
}
/** O que a equipe define na aprovação/liberação: a logo inicial (a loja ainda pode mudar) e outros segmentos. */
export async function ajustarModelo(id: string, mudar: { logo_preset?: string; segmentos_extra?: string[] }) {
  const { data, error } = await sb().from("modelos_design").update(mudar).eq("id", id).select("id");
  if (error || !data?.length) throw new Error(error?.message ?? "Não salvou: nada mudou no banco.");
}
export async function mudarObjetivo(id: string, objetivo: Objetivo) {
  const { data, error } = await sb().from("modelos_design").update({ objetivo }).eq("id", id).select("id");
  if (error || !data?.length) throw new Error(error?.message ?? "Não salvou: nada mudou no banco.");
}
export async function mudarObjetivoColecao(colecao: string, objetivo: Objetivo) {
  const { error } = await sb().from("modelos_design").update({ objetivo }).eq("colecao", colecao);
  if (error) throw new Error(error.message);
}
