"use client";

// Carrosséis de verdade no Montador (plano aprovado pela Camilla em 23/12/2026): a unidade é o carrossel inteiro,
// com as telas em ordem (capa → desenvolvimento → fechamento), apontando para peças que já existem na biblioteca
// (fonte "design") ou nas datas comemorativas (fonte "data"). Nasce em "revisar"; a loja só vê o aprovado.
// Peça de carrossel aprovado sai da "Imagem única" da loja. Tabela modelos_carrossel (migração 0343).
import { supabaseBrowser } from "@/lib/supabase/client";
import { comoModelo, separarAjustes, type Design } from "@/lib/modelos-design";
import { CHAVE_MESES, comCadeado, type MesesComCadeado } from "@/lib/meses-cadeado";
import { esquecerHtml, valoresPadrao, type Valores } from "@/lib/modelos";

export type SituacaoCarrossel = "revisar" | "aprovado" | "devolvido" | "desfeito";
export type Carrossel = {
  id: string; nome: string; colecao: string; fonte: "design" | "data"; pecas: string[];
  situacao: SituacaoCarrossel; motivo: string | null; ordem: number; revisado_por: string | null; revisado_em: string | null;
  /** Texto reescrito para o storytelling do carrossel: {id da peça: {campo: texto}}. A peça original não muda. */
  textos?: Record<string, Record<string, string>>;
  /** Legenda sugerida do carrossel (migração 0378). */
  legenda?: string;
};
const sb = () => supabaseBrowser();
const COLUNAS = "id, nome, colecao, fonte, pecas, situacao, motivo, ordem, revisado_por, revisado_em, textos, legenda";

/** A loja recebe só os aprovados (a RLS também garante); a equipe recebe todos. */
export async function listarCarrosseis(equipe: boolean): Promise<Carrossel[]> {
  let q = sb().from("modelos_carrossel").select(COLUNAS).order("colecao").order("ordem");
  if (!equipe) q = q.eq("situacao", "aprovado");
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Carrossel[];
}

/** As peças que já estão num carrossel aprovado (saem da "Imagem única" da loja). */
export const pecasEmCarrossel = (lista: Carrossel[]) => new Set(lista.filter((c) => c.situacao === "aprovado").flatMap((c) => c.pecas));

/** As telas do carrossel, na ordem, com a peça de cada uma (as que sumiram da biblioteca ficam de fora). */
export function telasDoCarrossel<T extends { id: string }>(c: Carrossel, pecas: T[]): T[] {
  const porId = new Map(pecas.map((p) => [p.id, p]));
  return c.pecas.map((id) => porId.get(id)).filter((p): p is T => !!p);
}

async function mudar(id: string, campos: Partial<Carrossel>) {
  const { data, error } = await sb().from("modelos_carrossel").update(campos).eq("id", id).select(COLUNAS);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
  return data[0] as Carrossel;
}

/** Equipe: muda a sequência (reordenar, tirar ou acrescentar tela). Um carrossel tem pelo menos 2 telas. */
export async function mudarTelas(id: string, pecas: string[]) {
  if (pecas.length < 2) throw new Error("Um carrossel precisa de pelo menos 2 telas.");
  return mudar(id, { pecas });
}

/** Equipe: grava o texto de uma tela dentro do carrossel (vazio volta ao texto da peça). */
export async function mudarTextoDaTela(c: Carrossel, pecaId: string, valores: Record<string, string>) {
  const limpos = Object.fromEntries(Object.entries(valores).filter(([, v]) => v.trim() !== ""));
  const textos = { ...(c.textos ?? {}) };
  if (Object.keys(limpos).length) textos[pecaId] = limpos; else delete textos[pecaId];
  return mudar(c.id, { textos });
}

/** Equipe: a legenda sugerida que a loja recebe com o carrossel. */
export const salvarLegendaDoCarrossel = (id: string, legenda: string) => mudar(id, { legenda });

/** Equipe, na tela da loja: salva a tela só dentro deste carrossel (textos, posições, cores e fotos). A peça não muda. */
export async function salvarTelaNoCarrossel(c: Carrossel, d: Design, v: Valores, html: string) {
  const m = comoModelo(d);
  const { ajustes, fotos } = await separarAjustes(m, valoresPadrao(m), v, html);
  const { data, error } = await sb().from("modelos_carrossel").select("fotos").eq("id", c.id).single();
  if (error) throw new Error(error.message);
  const novo = await mudar(c.id, { textos: { ...(c.textos ?? {}), [d.id]: ajustes }, fotos: { ...(data.fotos ?? {}), [d.id]: fotos } } as Partial<Carrossel>);
  esquecerHtml(c.id, d.id); // só a tela salva: as outras continuam prontas no editor
  return novo;
}

/** Equipe: aprova (a loja passa a ver), devolve com o motivo ou desfaz (volta tudo a imagem única). Nada se apaga. */
export async function revisarCarrossel(id: string, situacao: SituacaoCarrossel, quem: string, motivo?: string) {
  if (situacao === "devolvido" && !motivo?.trim()) throw new Error("Escreva o motivo da devolução.");
  return mudar(id, { situacao, motivo: motivo?.trim() || null, revisado_por: quem, revisado_em: new Date().toISOString() } as Partial<Carrossel>);
}

/** O nome da pasta de data comemorativa de uma coleção da biblioteca (ou null, se a coleção não é de data). */
export function dataDaColecao(d: Pick<Design, "colecao" | "categoria" | "nome">): string | null {
  if (/fim de ano|natal/i.test(d.colecao)) return "Natal e Ano Novo";
  if (d.categoria === "datas") return d.nome;
  return null;
}

const MESES_CAMPANHA = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
/** Campanhas por mês: a coleção "Janeiro · Summer Sale" vira a pasta "Summer Sale" dentro de Janeiro. */
export function campanhaDaColecao(colecao: string): { mes: string; pasta: string } | null {
  const [mes, ...resto] = colecao.split(" · ");
  return MESES_CAMPANHA.includes(mes) && resto.length ? { mes: mes.toLowerCase(), pasta: resto.join(" · ") } : null;
}
/** Os 12 meses de "Campanhas por mês" ("janeiro"…), sempre todos, na ordem do ano (pedido da Camilla, 27/12/2026). */
export const MESES_DO_ANO = MESES_CAMPANHA.map((m) => m.toLowerCase());
/** O mês de um modelo do mês ("dezembro"): o da data no nome ("Live 09/12") ou o do lote. */
export function mesDoModelo(m: { mes: string; nome: string }): string | null {
  const dia = m.nome.match(/\b\d{2}\/(0[1-9]|1[0-2])\b/);
  return MESES_DO_ANO[Number(dia ? dia[1] : m.mes.slice(5, 7)) - 1] ?? null;
}
/** O mês de cada data comemorativa: a pasta da data mora dentro dele. Páscoa cai em março em 2027 (28/03). */
const MES_DA_DATA: [RegExp, string][] = [
  [/carnaval/i, "fevereiro"], [/mulher|consumidor|p[áa]scoa/i, "março"], [/m[ãa]es/i, "maio"], [/namorados|s[ãa]o jo[ãa]o/i, "junho"],
  [/\bpais\b/i, "agosto"], [/cliente/i, "setembro"], [/crian[çc]as/i, "outubro"], [/black/i, "novembro"], [/natal|ano novo/i, "dezembro"],
];
/** Os meses com cadeado para as lojas (regra em lib/meses-cadeado.ts). */
export async function buscarMesesComCadeado(): Promise<MesesComCadeado> {
  const { data, error } = await sb().from("hub_config").select("valor").eq("chave", CHAVE_MESES).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.valor ?? {}) as MesesComCadeado;
}
/** Equipe: abre ou fecha um mês. Lê de novo antes de gravar, para não desfazer o que mudou em outra tela. */
export async function mudarCadeadoDoMes(mes: string, fechar: boolean, hoje: string): Promise<MesesComCadeado> {
  const valor = comCadeado(await buscarMesesComCadeado(), mes, fechar, hoje);
  const { data, error } = await sb().from("hub_config").upsert({ chave: CHAVE_MESES, valor, updated_at: new Date().toISOString() }, { onConflict: "chave" }).select("chave");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
  return valor;
}
/** null = não é de um mês só (ex.: "Estamos contratando"). */
export const mesDaData = (nome: string): string | null => MES_DA_DATA.find(([r]) => r.test(nome))?.[1] ?? null;
/** Dentro da pasta da campanha, as artes separadas pelo tipo (o começo do nome: "Story · É amanhã"). */
export const TIPOS_DA_CAMPANHA: { inicio: string; nome: string }[] = [
  { inicio: "Feed", nome: "Feed" }, { inicio: "Story", nome: "Stories" }, { inicio: "Reels", nome: "Capas de Reels" }, { inicio: "Placa", nome: "Para imprimir" },
];
export const tipoNaCampanha = (nome: string) => nome.split(" · ")[0];
