"use client";

// Programa Calendário Estratégico 2027 (tabelas cal_*). O conteúdo mora só no banco: este repositório é público.
// Quem abre o quê é decidido no banco (cal_acesso, cal_modulo_aberto); a tela só mostra o que chegou.
import { supabaseBrowser } from "@/lib/supabase/client";
import { numeroBR } from "@/lib/numero-br";

/** O programa mora dentro do Club: é o fundamento 04.2 do Módulo 04 (Marketing e Conteúdo). */
export const ROTA = "/cursos/calendario";
export const CICLOS: Record<number, string> = { 1: "Caixa e base", 2: "Inverno e presente", 3: "Girar e fidelizar", 4: "Preparar e vender muito" };
export const ETAPAS_DO_MES = ["Abertura", "Estratégia", "Escolha", "Preparação", "Calendário", "Erro e métricas", "Aplicar na loja"];

export type Acesso = "equipe" | "mentorado" | "comprador" | "nenhum";
export type Vitrine = { nome: string | null; preco_centavos: number | null; link_compra: string | null; publicado_mentorados: boolean; publicado_venda: boolean };
export type Entrada = { acesso: Acesso; participante: string | null; programa: Vitrine };
export type Modulo = { id: number; ciclo: number | null; titulo: string; resumo: string | null; capa: string | null; situacao: "cadeado" | "liberado"; abre_em: string | null; prepara_em?: string | null };
export type Bloco =
  | { tipo: "texto" | "titulo" | "frase" | "aviso"; texto: string }
  | { tipo: "numeros"; itens: [string, string, string, string][] }
  | { tipo: "lista"; titulo: string; itens: string[] }
  | { tipo: "passos"; itens: [string, string, Fase][] }
  | { tipo: "ciclos"; itens: [string, string, [string, string[]][]][] }
  | { tipo: "oito"; itens: [string, string][] };
export type AulaIntro = { id: string; ordem: number; titulo: string; video_url: string | null; dados: { blocos?: Bloco[]; pilar?: string } };
export type Fase = "curiosidade" | "data" | "pronta" | "no_ar" | "fim";
/** Dia do calendário: com data certa (`data`) ou contado da abertura da loja (`quando` + `salto` em dias; sem salto, só o nome do dia). */
export type Dia = { data?: string; quando?: string; salto?: number; canal: string; fase: Fase; texto: string };
export type Opcao = {
  letra: "A" | "B" | "C"; nome: string;
  dados: {
    pilar?: string; titulo: string; problema: string; saida: string; escada?: [string, string, string][]; destaque?: string[]; nota?: string;
    tarefa_estrategia: string; para: string[]; preparacao: [string, string, string][];
    /** Campanha que depende da data de abrir da loja: a data de exemplo e quantos dias cada preparo fica antes dela. */
    abertura?: string; preparacao_dias?: number[];
    dias_antes?: string; dias: Dia[]; dias_depois?: [string, string]; pos_venda?: string; tarefa_dias: string;
    erro: [string, string];
  };
};
export type Conteudo = {
  modulo_id: number; video_url: string | null; pdf_branco: string | null; pdf_exemplo: string | null;
  dados: {
    blocos?: Bloco[]; materiais?: [string, string][]; objetivo?: string; datas?: [string, string, string][]; tarefas?: Record<string, string>;
    escolha?: { titulo: string; texto: string }; medir?: [string, string][]; medir_nota?: string; exemplos?: Record<string, string>;
  };
};

const sb = () => supabaseBrowser();
const certo = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

/** O item do menu só aparece para quem o banco deixa entrar (em rascunho, só a equipe e os acessos de teste). */
export async function programaVisivel(): Promise<boolean> {
  const { data, error } = await sb().rpc("cal_acesso");
  return !error && (data === "mentorado" || data === "comprador" || data === "equipe");
}

export async function entrar(portalId: string | null): Promise<Entrada> {
  return certo(await sb().rpc("cal_entrar", { p_portal: portalId })) as Entrada;
}

const capasGuardadas = new Map<string, { url: string; ate: number }>();
/** Links das capas (pasta privada, uma hora). */
export async function linksDasCapas(caminhos: string[]): Promise<Record<string, string>> {
  const faltam = caminhos.filter((c) => (capasGuardadas.get(c)?.ate ?? 0) < Date.now());
  if (faltam.length) {
    const { data } = await sb().storage.from("calendario").createSignedUrls(faltam, 3600);
    (data ?? []).forEach((d) => { if (d.path && d.signedUrl) capasGuardadas.set(d.path, { url: d.signedUrl, ate: Date.now() + 50 * 60_000 }); });
  }
  return Object.fromEntries(caminhos.map((c) => [c, capasGuardadas.get(c)?.url ?? ""]));
}

export async function buscarInicio(portalId: string | null) {
  const e = await entrar(portalId);
  if (e.acesso === "nenhum") return { ...e, modulos: [] as Modulo[], capas: {} as Record<string, string>, progresso: {} as Record<number, string[]>, prontos: [] as number[], abertos: [] as number[] };
  const [m, p, c, ab] = await Promise.all([
    sb().from("cal_modulos").select("*").order("id"),
    e.participante ? sb().from("cal_progresso").select("modulo_id, etapa").eq("participante_id", e.participante) : Promise.resolve({ data: [], error: null }),
    sb().from("cal_conteudo").select("modulo_id"),
    sb().rpc("cal_abertos"),
  ]);
  const modulos = certo(m) as Modulo[];
  const progresso: Record<number, string[]> = {};
  for (const l of (certo(p) ?? []) as { modulo_id: number; etapa: string }[]) (progresso[l.modulo_id] ??= []).push(l.etapa);
  const capas = await linksDasCapas(modulos.map((x) => x.capa).filter((x): x is string => !!x));
  return { ...e, modulos, capas, progresso, prontos: ((certo(c) ?? []) as { modulo_id: number }[]).map((x) => x.modulo_id), abertos: (certo(ab) ?? []) as number[] };
}

export async function buscarModulo(id: number, portalId: string | null) {
  const e = await entrar(portalId);
  const vazio = { ...e, modulo: null as Modulo | null, capa: "", conteudo: null as Conteudo | null, aulas: [] as AulaIntro[], opcoes: [] as Opcao[], respostas: {} as Record<string, string>, feitas: [] as string[] };
  if (e.acesso === "nenhum") return vazio;
  const [m, c, a, o, r, p] = await Promise.all([
    sb().from("cal_modulos").select("*").eq("id", id).maybeSingle(),
    sb().from("cal_conteudo").select("*").eq("modulo_id", id).maybeSingle(),
    sb().from("cal_aulas").select("*").eq("modulo_id", id).order("ordem"),
    sb().from("cal_opcoes").select("*").eq("modulo_id", id).order("letra"),
    e.participante ? sb().from("cal_respostas").select("campo, valor").eq("participante_id", e.participante).eq("modulo_id", id) : Promise.resolve({ data: [], error: null }),
    e.participante ? sb().from("cal_progresso").select("etapa").eq("participante_id", e.participante).eq("modulo_id", id) : Promise.resolve({ data: [], error: null }),
  ]);
  const modulo = certo(m) as Modulo | null;
  const capas = modulo?.capa ? await linksDasCapas([modulo.capa]) : {};
  return {
    ...e, modulo, capa: modulo?.capa ? capas[modulo.capa] : "", conteudo: certo(c) as Conteudo | null,
    aulas: (certo(a) ?? []) as AulaIntro[], opcoes: (certo(o) ?? []) as Opcao[],
    respostas: Object.fromEntries(((certo(r) ?? []) as { campo: string; valor: string }[]).map((x) => [x.campo, x.valor])),
    feitas: ((certo(p) ?? []) as { etapa: string }[]).map((x) => x.etapa),
  };
}
export type DadosDoModulo = Awaited<ReturnType<typeof buscarModulo>>;

export async function salvarResposta(participante: string, modulo: number, campo: string, valor: string) {
  const { data, error } = await sb().from("cal_respostas")
    .upsert({ participante_id: participante, modulo_id: modulo, campo, valor, atualizado_em: new Date().toISOString() }, { onConflict: "participante_id,modulo_id,campo" }).select("campo");
  if (error || !data?.length) throw new Error(error?.message ?? "Não salvou.");
}

export async function marcarEtapa(participante: string, modulo: number, etapa: string, feita: boolean) {
  const { error } = feita
    ? await sb().from("cal_progresso").upsert({ participante_id: participante, modulo_id: modulo, etapa }, { onConflict: "participante_id,modulo_id,etapa" })
    : await sb().from("cal_progresso").delete().match({ participante_id: participante, modulo_id: modulo, etapa });
  if (error) throw new Error(error.message);
}

/** Link do PDF: pasta privada, vence em 5 minutos. */
export async function linkDoPdf(caminho: string, nome: string) {
  const { data, error } = await sb().storage.from("calendario").createSignedUrl(caminho, 300, { download: nome });
  if (error || !data) throw new Error("Não deu para abrir o PDF agora.");
  return data.signedUrl;
}

/** Equipe: cola o link do vídeo do módulo ou da aula ("" tira o vídeo). */
export async function salvarVideo(alvo: { modulo: number } | { aula: string }, url: string) {
  const v = { video_url: url || null };
  const { data, error } = "aula" in alvo
    ? await sb().from("cal_aulas").update(v).eq("id", alvo.aula).select("id")
    : await sb().from("cal_conteudo").update(v).eq("modulo_id", alvo.modulo).select("modulo_id");
  if (error || !data?.length) throw new Error(error?.message ?? "O link não foi salvo.");
}

export async function mudarCadeado(modulo: number, liberado: boolean) {
  const { data, error } = await sb().from("cal_modulos").update({ situacao: liberado ? "liberado" : "cadeado" }).eq("id", modulo).select("id");
  if (error || !data?.length) throw new Error(error?.message ?? "Nada mudou.");
}

export async function publicarParaMentorados(sim: boolean) {
  const { data, error } = await sb().from("cal_programa").update({ publicado_mentorados: sim, atualizado_em: new Date().toISOString() }).eq("id", 1).select("id");
  if (error || !data?.length) throw new Error(error?.message ?? "Nada mudou.");
}

/** Meta ÷ ticket médio, arredondada para cima. null = falta preencher ou o número está fora do formato. */
export function vendasNecessarias(meta: string, ticket: string): number | null {
  const m = numeroBR(meta), t = numeroBR(ticket);
  return m == null || t == null || t <= 0 || m <= 0 ? null : Math.ceil(Number((m / t).toFixed(6)));
}

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Quando o módulo fechado abre. Quem comprou segue a data de começar a preparar cada mês; mentorados, o cadeado da Camilla. */
export function quandoAbre(m: Pick<Modulo, "abre_em" | "prepara_em"> | null, acesso: Acesso, hoje: string) {
  if (acesso !== "comprador") return m?.abre_em ?? "Em breve";
  return m?.prepara_em && m.prepara_em > hoje ? `Abre em ${m.prepara_em.slice(8)}/${m.prepara_em.slice(5, 7)}` : "Em breve";
}

/** Quantas etapas o módulo tem para a barra de progresso (a Introdução: 5 aulas e a tarefa). */
export const totalDeEtapas = (modulo: number) => (modulo === 0 ? 6 : modulo > 12 ? 0 : 7);

/** O mês para abrir agora: antes de 2027 é janeiro; depois de 2027, dezembro. `hoje` em AAAA-MM-DD. */
export function mesAtual(hoje: string) {
  const [a, m] = hoje.split("-").map(Number);
  return a < 2027 ? 1 : a > 2027 ? 12 : m;
}
