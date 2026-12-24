"use client";

// Calendário anual de Ações estratégicas (Vendas): o ano da loja com um tipo de campanha por mês.
// Cada mês tem o tipo, a data, a ideia, se é uma data forte (âncora) e o filtro da marca.
// Do mês, a loja abre o Planejador de campanha já com o nome.
import { supabaseBrowser } from "@/lib/supabase/client";
import { modelosDoMes } from "@/lib/campanhas-modelo";

export const MESES_ANO = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export type TipoCampanha = "lancamento" | "posicionamento" | "mini" | "desconto";
export const TIPOS_CAMPANHA: { id: TipoCampanha; nome: string; ajuda: string; cor: string }[] = [
  { id: "lancamento", nome: "Lançamento", ajuda: "Coleção ou novidade que chegou.", cor: "var(--acento)" },
  { id: "posicionamento", nome: "Posicionamento", ajuda: "Mostra quem a loja é, sem falar de preço.", cor: "var(--texto-forte)" },
  { id: "mini", nome: "Mini ativação", ajuda: "Uma data diferente, do jeito da sua marca, curta.", cor: "var(--acento-degrade-vinho)" },
  { id: "desconto", nome: "Desconto", ajuda: "Giro do estoque parado e liquidação.", cor: "var(--texto-apoio)" },
];
export const FILTRO = ["Combina com a nossa marca", "A nossa cliente se identifica", "Rende história e oferta", "Cabe no momento da loja"];

/** Datas do varejo de moda em cada mês, para sugerir no campo de ideia. */
export const DATAS_DO_MES: string[][] = [
  ["Liquidação de verão", "Volta às aulas"],
  ["Carnaval"],
  ["Dia da Mulher (08/03)", "Dia do Consumidor (15/03)"],
  ["Páscoa"],
  ["Dia das Mães (2º domingo)"],
  ["Dia dos Namorados (12/06)", "Festa junina"],
  ["Liquidação de inverno", "Férias"],
  ["Dia dos Pais (2º domingo)"],
  ["Dia do Cliente (15/09)", "Primavera"],
  ["Dia das Crianças (12/10)"],
  ["Black Friday"],
  ["Natal", "Réveillon"],
];

export type Mes = { tipo: TipoCampanha | ""; data: string; ideia: string; ancora: boolean; filtro: boolean[] };
export type Calendario = { ano: number; meses: Mes[]; datas: string[] };

export const mesVazio = (): Mes => ({ tipo: "", data: "", ideia: "", ancora: false, filtro: [false, false, false, false] });
/** O calendário nasce com as campanhas-modelo do varejo de moda (Verão, Inverno, Mães, Namorados, Pais, Black, Natal):
 *  tipo, ideia, Dia D e data forte já preenchidos; os outros meses ficam livres (foco de coleção/giro). */
const TIPO_DO_MODELO: Record<string, TipoCampanha> = { verao: "lancamento", inverno: "lancamento", maes: "mini", namorados: "mini", pais: "mini", black: "desconto", natal: "lancamento" };
export const calendarioVazio = (ano: number): Calendario => ({
  ano,
  meses: Array.from({ length: 12 }, (_, i) => {
    const ms = modelosDoMes(ano, i + 1);
    if (!ms.length) return mesVazio();
    const d = ms[0].diaD(ano);
    return { ...mesVazio(), tipo: TIPO_DO_MODELO[ms[0].id], ideia: ms.map((m) => m.nome).join(" + "), data: `${d.slice(8)}/${d.slice(5, 7)}`, ancora: true };
  }),
  datas: ["", "", "", "", ""],
});

/** Garante 12 meses e 5 datas, venha o que vier do banco. */
export function normalizar(ano: number, meses: unknown, datas: unknown): Calendario {
  const base = calendarioVazio(ano);
  (Array.isArray(meses) ? meses : []).slice(0, 12).forEach((m: Partial<Mes>, i) => {
    base.meses[i] = {
      tipo: TIPOS_CAMPANHA.some((t) => t.id === m?.tipo) ? (m.tipo as TipoCampanha) : "",
      data: String(m?.data ?? ""), ideia: String(m?.ideia ?? ""), ancora: !!m?.ancora,
      filtro: [0, 1, 2, 3].map((k) => !!m?.filtro?.[k]),
    };
  });
  (Array.isArray(datas) ? datas : []).slice(0, 5).forEach((d, i) => { base.datas[i] = String(d ?? ""); });
  return base;
}

const ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const lista = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** Pontos de atenção do ano. */
export function avisosDoAno(c: Calendario): { texto: string; bom?: boolean }[] {
  const feitos = c.meses.filter((m) => m.tipo);
  if (!feitos.length) return [{ texto: "Escolha o tipo de campanha de cada mês para ver os pontos de atenção." }];
  const a: { texto: string; bom?: boolean }[] = [];
  const vazios = c.meses.map((m, i) => (m.tipo ? "" : ABREV[i])).filter(Boolean);
  if (vazios.length) a.push({ texto: `Sem campanha em ${lista(vazios)}.` });
  for (let i = 0; i < 11; i++) if (c.meses[i].tipo === "desconto" && c.meses[i + 1].tipo === "desconto") a.push({ texto: `Desconto em meses seguidos (${ABREV[i]} e ${ABREV[i + 1]}): a cliente aprende a esperar a promoção.` });
  for (const t of TIPOS_CAMPANHA) if (feitos.length >= 6 && feitos.filter((m) => m.tipo === t.id).length > feitos.length / 2) a.push({ texto: `Mais da metade do ano é ${t.nome}: vale variar.` });
  const fracos = c.meses.map((m, i) => (m.tipo === "mini" && m.filtro.filter(Boolean).length < 4 ? ABREV[i] : "")).filter(Boolean);
  if (fracos.length) a.push({ texto: `Mini ativação que não passou nas 4 perguntas do filtro em ${lista(fracos)}.` });
  if (!a.length) a.push({ texto: feitos.length === 12 ? "Ano completo e equilibrado." : "Nenhum ponto de atenção até agora.", bom: true });
  return a;
}

const sb = () => supabaseBrowser();
export async function buscarCalendario(portalId: string, ano: number): Promise<Calendario> {
  const { data } = await sb().from("loja_calendario").select("meses, datas").eq("portal_id", portalId).eq("ano", ano).maybeSingle();
  return normalizar(ano, data?.meses, data?.datas);
}
export async function salvarCalendario(portalId: string, c: Calendario) {
  const { error } = await sb().from("loja_calendario").upsert({ portal_id: portalId, ano: c.ano, meses: c.meses, datas: c.datas, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}
