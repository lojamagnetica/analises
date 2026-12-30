"use client";

// Mural da loja: as folhas que vão na parede (missão/visão/valores, versículo, metas da semana e calendário).
// O texto de cada loja fica no banco (nada de loja no código). P.A. e TKM da semana são digitáveis.
import { supabaseBrowser } from "@/lib/supabase/client";
import type { EscalaMes } from "@/lib/escala";
import { juntarMural } from "@/lib/mural-juntar";

export type CorEvento = { cor: string; nome: string };
export type DadosMural = {
  missao: string; visao: string;
  /** Um valor por linha, do jeito que vai no mural. */
  valores: string[];
  versiculo: string; versiculo_ref: string;
  /** Meta de peças por atendimento e de ticket médio (R$) que valem para a loja. */
  pa: number; tkm: number;
  /** Metas da semana: com mais de uma loja, mostra as vendedoras de todas as lojas na mesma folha. */
  metas_todas?: boolean;
  /** Meta da semana de cada vendedora (R$), escrita pela equipe a partir do caixa: segunda-feira da semana (AAAA-MM-DD) → id da pessoa → meta. Sem nada escrito, toda semana sai calculada pelo plano: o que falta da meta do mês dividido pelas semanas que restam. */
  metas_semana?: Record<string, Record<string, number>>;
  /** Mensagem da semana para imprimir (segunda-feira AAAA-MM-DD → frase e versículo). Sem texto escrito, o Hub mostra uma sugestão pronta para a loja trocar. */
  mensagens?: Record<string, { texto: string; ref: string }>;
  /** Cores da faixa 1, 2 e 3 do mural, do texto e do símbolo (da marca da loja). */
  cores: { f1: string; f2: string; f3: string; texto: string; destaque: string; claro: string; fundo: string; suave: string; tinta: string };
  /** Símbolos da marca (imagens pequenas, data URL). Só os símbolos, sem o nome da loja. */
  simbolo: string; simbolo2: string;
  /** O cartaz "Nossos valores": cada valor com a frase e o que se faz no dia a dia. */
  cartaz: { titulo: string; rodape: string; simbolos: string[]; itens: { pre: string; nome: string; frase: string; pontos: string[] }[] };
  /** Eventos por dia do mês (AAAA-MM-DD → lista de {t, c}); c é o índice da cor. */
  eventos: Record<string, { t: string; c: number }[]>;
  legenda: CorEvento[];
  /** Dia do conhecimento, por mês (AAAA-MM): os temas que a gestão definiu e, por semana, o tema sorteado e quem apresenta. */
  conhecimento: Record<string, Conhecimento>;
  /** Escala do mês (AAAA-MM): se a loja abre no domingo e, por pessoa, entrada, saída, almoço e o código de cada dia (lib/escala.ts). */
  escala?: Record<string, EscalaMes>;
};
export type Conhecimento = { temas: string[]; semanas: Record<string, { tema: string; pessoa: string }> };

// Cores da paleta do Hub (trava de cor, 18/12/2026), fixas porque o mural vai impresso. A legenda salva com as cores antigas troca pela da mesma posição.
export const CORES_EVENTO = ["#C9180C", "#1B0B0C", "#670626", "#C7B7A3", "#6A5355"];
const CORES_EVENTO_ANTIGAS = ["#2E9D57", "#F2C230", "#D9332B", "#1F5FBF", "#8A3FA8", "#D9481A", "#1C100C", "#9A1E14", "#BFA593", "#6E5A4E"];
const corNova = (c: string) => { const i = CORES_EVENTO_ANTIGAS.indexOf((c ?? "").toUpperCase()); return i >= 0 ? CORES_EVENTO[i % 5] : c; };
export const LEGENDA_PADRAO: CorEvento[] = ["Ação da loja", "Data comercial", "Evento externo", "Reunião do time", "Outros"].map((nome, i) => ({ cor: CORES_EVENTO[i], nome }));

export const muralVazio = (): DadosMural => ({
  missao: "", visao: "", valores: [], versiculo: "", versiculo_ref: "",
  pa: 2.5, tkm: 800,
  cores: { f1: "#B9A592", f2: "#4F2110", f3: "#F5F0EA", texto: "#1B1B1B", destaque: "#7A5640", claro: "#F3ECE4", fundo: "#FBF7F2", suave: "#EBDCCB", tinta: "#3A2419" },
  simbolo: "", simbolo2: "", cartaz: { titulo: "Nossos valores", rodape: "", simbolos: [], itens: [] }, eventos: {}, legenda: LEGENDA_PADRAO, conhecimento: {},
});
export const completarMural = (d?: Partial<DadosMural>): DadosMural => {
  const v = muralVazio();
  return { ...v, ...d, cartaz: { ...v.cartaz, ...(d?.cartaz ?? {}) }, cores: { ...v.cores, ...(d?.cores ?? {}) }, legenda: d?.legenda?.length ? d.legenda.map((l) => ({ ...l, cor: corNova(l.cor) })) : v.legenda, eventos: d?.eventos ?? {}, valores: d?.valores ?? [], conhecimento: d?.conhecimento ?? {}, escala: d?.escala ?? {} };
};

/** As cores e o símbolo do mural vêm do kit da marca (fonte única): os papéis da paleta e a logo principal.
 *  Os campos próprios do mural (cores, simbolo) ficam guardados e deixam de ser lidos quando a loja tem kit. */
export function muralComMarca(d: DadosMural, marca: { cores?: Partial<Record<"fundo" | "apoio" | "destaque" | "texto", string>> | null; logo?: string | null } | null): DadosMural {
  const c = marca?.cores;
  const escuro = (hex: string) => { const h = hex.replace("#", ""); const n = parseInt(h, 16); return h.length === 6 && (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 < 0.5; };
  const cores = c?.fundo && c?.texto && c?.destaque ? {
    f1: c.apoio || c.destaque, f2: escuro(c.destaque) ? c.destaque : c.texto, f3: c.fundo, texto: c.texto, destaque: c.destaque,
    claro: c.fundo, fundo: c.fundo, suave: c.apoio || c.fundo, tinta: c.texto,
  } : d.cores;
  return { ...d, cores, simbolo: marca?.logo || d.simbolo };
}

export async function buscarMural(portalId: string, loja: string) {
  const { data } = await supabaseBrowser().from("loja_mural").select("dados").eq("portal_id", portalId).eq("loja", loja).maybeSingle();
  return completarMural(data?.dados as Partial<DadosMural> | undefined);
}
/** Grava só o que mudou desde `antes` (o que a página carregou ou gravou por último), sobre o que está no banco agora. */
export async function salvarMural(portalId: string, loja: string, dados: DadosMural, antes?: DadosMural) {
  const sb = supabaseBrowser();
  let gravar: Record<string, unknown> = dados as unknown as Record<string, unknown>;
  if (antes) {
    const { data } = await sb.from("loja_mural").select("dados").eq("portal_id", portalId).eq("loja", loja).maybeSingle();
    gravar = juntarMural((data?.dados ?? {}) as Record<string, unknown>, antes as unknown as Record<string, unknown>, gravar);
  }
  const { error } = await sb.from("loja_mural").upsert({ portal_id: portalId, loja, dados: gravar, updated_at: new Date().toISOString() }, { onConflict: "portal_id,loja" });
  if (error) throw new Error(error.message);
}

/** As semanas (linhas) de um mês, de segunda a domingo; null onde o dia não é do mês. */
export function gradeDoMes(mes: string): (string | null)[][] {
  const [a, m] = mes.split("-").map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  const celulas: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: dias }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`)];
  while (celulas.length % 7) celulas.push(null);
  return Array.from({ length: celulas.length / 7 }, (_, i) => celulas.slice(i * 7, i * 7 + 7));
}

/** As semanas do Dia do conhecimento: as segundas-feiras do mês (a semana vai de segunda a domingo). */
export const semanasDoMes = (mes: string) => gradeDoMes(mes).map((s) => s[0]).filter((x): x is string => !!x);

/** Sorteio do mês: embaralha os temas e as pessoas e distribui uma dupla por semana (as pessoas se revezam se forem menos que as semanas). */
export function sortear(semanas: string[], temas: string[], pessoas: string[]) {
  const mistura = <T,>(l: T[]) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const t = mistura(temas.filter((x) => x.trim())), p = mistura(pessoas);
  return Object.fromEntries(semanas.map((s, i) => [s, { tema: t[i] ?? "", pessoa: p.length ? p[i % p.length] : "" }]));
}

/** Bolinha da semana: verde = bateu P.A. e TKM; amarela = bateu um; vermelha = nenhum; null = sem venda na semana. */
export function bolinha(pa: number | null, tkm: number | null, metaPa: number, metaTkm: number): "verde" | "amarela" | "vermelha" | null {
  if (pa == null || tkm == null) return null;
  const n = (pa >= metaPa ? 1 : 0) + (tkm >= metaTkm ? 1 : 0);
  return n === 2 ? "verde" : n === 1 ? "amarela" : "vermelha";
}

/** Frases e versículos para a folha "Mensagem da semana" (imprimir e colocar na parede). Texto sem dados de loja. A loja pode trocar. */
export type MensagemSemana = { texto: string; ref: string; tema: string };
export const BANCO_MENSAGENS: MensagemSemana[] = [
  { tema: "Mentalidade", texto: "Tudo posso naquele que me fortalece.", ref: "Filipenses 4:13" },
  { tema: "Time", texto: "Como o ferro afia o ferro, assim uma pessoa afia a outra.", ref: "Provérbios 27:17" },
  { tema: "Foco", texto: "Olhe sempre para a frente e mantenha os olhos fixos no que está adiante.", ref: "Provérbios 4:25" },
  { tema: "Mentalidade", texto: "A sua mentalidade decide o dia antes da primeira cliente entrar.", ref: "" },
  { tema: "Time", texto: "Melhor serem dois do que um, porque têm melhor paga do seu trabalho.", ref: "Eclesiastes 4:9" },
  { tema: "Foco", texto: "O que recebe a sua atenção cresce. Hoje, a meta recebe a sua.", ref: "" },
  { tema: "Mentalidade", texto: "Seja forte e corajosa. Não se apavore nem desanime.", ref: "Josué 1:9" },
  { tema: "Time", texto: "Sozinha a gente vende. Junto a gente constrói uma loja.", ref: "" },
  { tema: "Foco", texto: "Os planos bem feitos levam à fartura.", ref: "Provérbios 21:5" },
  { tema: "Mentalidade", texto: "Entregue o seu caminho ao Senhor, confie nele, e ele agirá.", ref: "Salmos 37:5" },
  { tema: "Time", texto: "Tudo o que fizerem, façam de todo o coração.", ref: "Colossenses 3:23" },
  { tema: "Foco", texto: "Disciplina é fazer o combinado mesmo quando não está com vontade.", ref: "" },
  { tema: "Mentalidade", texto: "Que o favor do Senhor esteja sobre nós e confirme o trabalho das nossas mãos.", ref: "Salmos 90:17" },
  { tema: "Time", texto: "Cliente bem atendida volta. Cliente que volta sustenta a loja de todas nós.", ref: "" },
];
/** Sugestão da semana: uma por semana, em rodízio. `desloc` pula para a próxima do banco (botão "Outra sugestão"). */
export function sugerirMensagem(semana: string, desloc = 0): MensagemSemana {
  const n = Math.floor(new Date(`${semana}T12:00:00Z`).getTime() / 604800000) + desloc;
  return BANCO_MENSAGENS[((n % BANCO_MENSAGENS.length) + BANCO_MENSAGENS.length) % BANCO_MENSAGENS.length];
}
