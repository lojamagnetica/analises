"use client";

// Programa Calendário Estratégico 2027 (tabelas cal_*). O conteúdo mora só no banco: este repositório é público.
// Quem abre o quê é decidido no banco (cal_acesso, cal_modulo_aberto); a tela só mostra o que chegou.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { numeroBR } from "@/lib/numero-br";

/** O programa mora dentro do Club: é o fundamento 04.2 do Módulo 04 (Marketing e Conteúdo). */
export const ROTA = "/cursos/calendario";
export const CICLOS: Record<number, string> = { 1: "Caixa e base", 2: "Inverno e presente", 3: "Girar e fidelizar", 4: "Preparar e vender muito" };
export const ETAPAS_DO_MES = ["Abertura", "Estratégia", "Escolha", "Preparação", "Calendário", "Erro e métricas", "Aplicar na loja"];

export type Acesso = "equipe" | "mentorado" | "comprador" | "nenhum";
export type Vitrine = { nome: string | null; preco_centavos: number | null; link_compra: string | null; publicado_mentorados: boolean; publicado_venda: boolean };
export type Entrada = { acesso: Acesso; participante: string | null; programa: Vitrine };
export type Modulo = { id: number; ciclo: number | null; titulo: string; resumo: string | null; capa: string | null; situacao: "cadeado" | "liberado"; abre_em: string | null; prepara_em?: string | null; /** Data de abrir igual para todo mundo; sem ela, cada acesso segue a regra dele. */ abre_dia?: string | null };
export type Bloco =
  | { tipo: "texto" | "titulo" | "frase" | "aviso"; texto: string }
  | { tipo: "numeros"; itens: [string, string, string, string][] }
  | { tipo: "lista"; titulo: string; itens: string[] }
  | { tipo: "passos"; itens: [string, string, Fase][] }
  | { tipo: "ciclos"; itens: [string, string, [string, string[]][]][] }
  | { tipo: "oito" | "pontos"; itens: [string, string][] }
  | { tipo: "ano"; itens: [string, Data[]][] }
  | { tipo: "kit"; itens: { nome: string; texto: string; aula: string; anexo: string }[] }
  | { tipo: "banco"; itens: { titulo: string; sem: [string, string, string][]; com: [string, string, string][] }[] };
/** Data do calendário: quando, nome e tipo (com o dia da semana na frente, quando tem). */
export type Data = [string, string, string];
export type Metodo = { pilar: string; texto: string };
export type Anexo = { id: string; nome: string; modulo_id: number; arquivo: string | null };
export type AulaIntro = { id: string; ordem: number; titulo: string; video_url: string | null; dados: { ref?: string; descricao?: string; acao?: string; anexos?: string[]; metodo?: Metodo; blocos?: Bloco[]; pilar?: string } };
export type Fase = "curiosidade" | "data" | "pronta" | "no_ar" | "fim";
/** Dia do calendário: com data certa (`data`) ou contado da abertura da loja (`quando` + `salto` em dias; sem salto, só o nome do dia). */
export type Dia = { data?: string; quando?: string; salto?: number; canal: string; fase: Fase; texto: string };
export type Opcao = {
  letra: "A" | "B" | "C"; nome: string;
  dados: {
    para_quem?: string; pilar?: string; titulo: string; problema: string; saida: string; escada?: [string, string, string][]; destaque?: string[]; nota?: string;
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
    /** Mês que ainda só tem as opções, o "para quem é" e as datas: a aula completa entra depois. */
    base?: boolean; acao?: string; anexos?: string[]; metodo?: Metodo; comecou_agora?: [string, string][]; nome_programa?: string;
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

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** A capa de cada mês do calendário (só a imagem; o conteúdo do mês segue o cadeado dele). */
export async function capasDosMeses(meses: string[]): Promise<Record<string, string>> {
  const ids = meses.map((m) => MESES.indexOf(m) + 1).filter((n) => n > 0);
  if (!ids.length) return {};
  const linhas = certo(await sb().from("cal_modulos").select("id, capa").in("id", ids)) as { id: number; capa: string | null }[];
  const com = (linhas ?? []).filter((l): l is { id: number; capa: string } => !!l.capa);
  const links = com.length ? await linksDasCapas(com.map((l) => l.capa)) : {};
  return Object.fromEntries(com.filter((l) => links[l.capa]).map((l) => [MESES[l.id - 1], links[l.capa]]));
}

type Rascunho = { modulo_id: number; dados: { modulo?: { titulo?: string; resumo?: string }; conteudo?: Conteudo["dados"]; pdf_branco?: string | null; pdf_exemplo?: string | null; aulas?: AulaIntro[]; opcoes?: Opcao[] } };

/** O rascunho ainda não liberado. Para a loja o banco devolve vazio; só a equipe (e os acessos de teste) recebe. */
async function buscarRascunhos(modulo?: number): Promise<Rascunho[]> {
  const q = sb().from("cal_rascunho").select("modulo_id, dados").is("liberado_em", null);
  return (certo(await (modulo == null ? q : q.eq("modulo_id", modulo))) ?? []) as Rascunho[];
}
const comRascunho = (m: Modulo, r?: Rascunho): Modulo => (r ? { ...m, titulo: r.dados.modulo?.titulo ?? m.titulo, resumo: r.dados.modulo?.resumo ?? m.resumo } : m);

/** Só quem aprova: guarda o que estava no ar e troca pelo rascunho. Não mexe em cadeado. */
export async function liberarRascunho(modulos: number[]) {
  const { data, error } = await sb().rpc("cal_rascunho_liberar", { p: modulos });
  if (error || !(data as number[] | null)?.length) throw new Error(error?.message ?? "Nada foi liberado.");
}

/** `verRascunho` falso = o que está no ar, como a loja vê. */
export async function buscarInicio(portalId: string | null, verRascunho = true) {
  const e = await entrar(portalId);
  if (e.acesso === "nenhum") return { ...e, modulos: [] as Modulo[], capas: {} as Record<string, string>, progresso: {} as Record<number, string[]>, prontos: [] as number[], abertos: [] as number[], rascunhos: [] as number[], totalIntro: 0, nome: "", opcoesDoMes: [] as { letra: string; nome: string }[] };
  const [m, p, c, ab, au, rs, op] = await Promise.all([
    sb().from("cal_modulos").select("*").order("id"),
    e.participante ? sb().from("cal_progresso").select("modulo_id, etapa").eq("participante_id", e.participante) : Promise.resolve({ data: [], error: null }),
    sb().from("cal_conteudo").select("modulo_id, dados").order("modulo_id"),
    sb().rpc("cal_abertos"),
    sb().from("cal_aulas").select("id, dados").eq("modulo_id", 0).eq("ativa", true),
    buscarRascunhos(),
    sb().from("cal_opcoes").select("letra, nome").eq("modulo_id", mesAtual(hoje())).order("letra"),
  ]);
  const usa = verRascunho ? rs : [];
  const modulos = (certo(m) as Modulo[]).map((x) => comRascunho(x, usa.find((r) => r.modulo_id === x.id)));
  const aulas = usa.find((r) => r.modulo_id === 0)?.dados.aulas ?? ((certo(au) ?? []) as AulaIntro[]);
  const conteudos = (certo(c) ?? []) as { modulo_id: number; dados: Conteudo["dados"] | null }[];
  const progresso: Record<number, string[]> = {};
  for (const l of (certo(p) ?? []) as { modulo_id: number; etapa: string }[]) if (l.modulo_id !== 0 || l.etapa === "tarefa" || aulas.some((a) => a.id === l.etapa)) (progresso[l.modulo_id] ??= []).push(l.etapa);
  const capas = await linksDasCapas(modulos.map((x) => x.capa).filter((x): x is string => !!x));
  return { ...e, modulos, capas, progresso, prontos: [...new Set([...conteudos, ...usa].map((x) => x.modulo_id))], abertos: (certo(ab) ?? []) as number[],
    opcoesDoMes: (certo(op) ?? []) as { letra: string; nome: string }[],
    rascunhos: rs.map((r) => r.modulo_id), totalIntro: totalDaIntro(aulas),
    nome: (usa.find((r) => r.modulo_id === 0)?.dados.conteudo ?? conteudos.find((x) => x.modulo_id === 0)?.dados)?.nome_programa ?? "" };
}

export async function buscarModulo(id: number, portalId: string | null, verRascunho = true) {
  const e = await entrar(portalId);
  const vazio = { ...e, modulo: null as Modulo | null, capa: "", conteudo: null as Conteudo | null, aulas: [] as AulaIntro[], opcoes: [] as Opcao[], respostas: {} as Record<string, string>, feitas: [] as string[], anexos: {} as Record<string, Anexo>, temRascunho: false, rascunho: false };
  if (e.acesso === "nenhum") return vazio;
  const [m, c, a, o, r, p, an, rs] = await Promise.all([
    sb().from("cal_modulos").select("*").eq("id", id).maybeSingle(),
    sb().from("cal_conteudo").select("*").eq("modulo_id", id).maybeSingle(),
    sb().from("cal_aulas").select("*").eq("modulo_id", id).eq("ativa", true).order("ordem"),
    sb().from("cal_opcoes").select("*").eq("modulo_id", id).order("letra"),
    e.participante ? sb().from("cal_respostas").select("campo, valor").eq("participante_id", e.participante).eq("modulo_id", id) : Promise.resolve({ data: [], error: null }),
    e.participante ? sb().from("cal_progresso").select("etapa").eq("participante_id", e.participante).eq("modulo_id", id) : Promise.resolve({ data: [], error: null }),
    sb().from("cal_anexos").select("id, nome, modulo_id, arquivo"),
    buscarRascunhos(id),
  ]);
  const novo = verRascunho ? rs[0] : undefined, noAr = certo(c) as Conteudo | null;
  const publicado = certo(m) as Modulo | null, modulo = publicado && comRascunho(publicado, novo);
  const capas = modulo?.capa ? await linksDasCapas([modulo.capa]) : {};
  return {
    ...e, modulo, capa: modulo?.capa ? capas[modulo.capa] : "", temRascunho: rs.length > 0, rascunho: !!novo,
    conteudo: novo ? { modulo_id: id, video_url: noAr?.video_url ?? null, pdf_branco: novo.dados.pdf_branco ?? null, pdf_exemplo: novo.dados.pdf_exemplo ?? null, dados: novo.dados.conteudo ?? {} } : noAr,
    aulas: novo?.dados.aulas ?? ((certo(a) ?? []) as AulaIntro[]), opcoes: novo?.dados.opcoes ?? ((certo(o) ?? []) as Opcao[]),
    anexos: Object.fromEntries(((certo(an) ?? []) as Anexo[]).map((x) => [x.id, x])),
    respostas: Object.fromEntries(((certo(r) ?? []) as { campo: string; valor: string }[]).map((x) => [x.campo, x.valor])),
    feitas: ((certo(p) ?? []) as { etapa: string }[]).map((x) => x.etapa),
  };
}
export type DadosDoInicio = Awaited<ReturnType<typeof buscarInicio>>;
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

/** Equipe: sobe (ou troca) o PDF de um anexo na pasta privada; ele aparece em todas as aulas que usam o material. */
export async function subirAnexo(a: Anexo, arquivo: File) {
  if (!/\.pdf$/i.test(arquivo.name)) throw new Error("Escolha um arquivo em PDF.");
  const caminho = `modulos/${String(a.modulo_id).padStart(2, "0")}/anexo-${a.id}-${Date.now()}.pdf`;
  const { error } = await sb().storage.from("calendario").upload(caminho, arquivo, { contentType: "application/pdf" });
  if (error) throw new Error(`O PDF não subiu: ${error.message}`);
  await ligarAnexo(a.id, caminho);
}
/** `null` tira o PDF da tela (o arquivo continua guardado). */
export async function ligarAnexo(id: string, caminho: string | null) {
  const { data, error } = await sb().from("cal_anexos").update({ arquivo: caminho, atualizado_em: new Date().toISOString() }).eq("id", id).select("id");
  if (error || !data?.length) throw new Error(error?.message ?? "O anexo não mudou.");
}

/** Equipe: o vídeo de uma aula que ainda está no rascunho. */
export async function salvarVideoNoRascunho(modulo: number, aula: string, url: string) {
  const [r] = await buscarRascunhos(modulo);
  if (!r?.dados.aulas) throw new Error("O rascunho não está mais aberto. Atualize a página.");
  const dados = { ...r.dados, aulas: r.dados.aulas.map((a) => (a.id === aula ? { ...a, video_url: url || null } : a)) };
  const { data, error } = await sb().from("cal_rascunho").update({ dados, atualizado_em: new Date().toISOString() }).eq("modulo_id", modulo).is("liberado_em", null).select("modulo_id");
  if (error || !data?.length) throw new Error(error?.message ?? "O link não foi salvo.");
}

/** Equipe: cola o link do vídeo do módulo ou da aula ("" tira o vídeo). */
export async function salvarVideo(alvo: { modulo: number } | { aula: string }, url: string) {
  const v = { video_url: url || null };
  const { data, error } = "aula" in alvo
    ? await sb().from("cal_aulas").update(v).eq("id", alvo.aula).select("id")
    : await sb().from("cal_conteudo").update(v).eq("modulo_id", alvo.modulo).select("modulo_id");
  if (error || !data?.length) throw new Error(error?.message ?? "O link não foi salvo.");
}

/** Fechar tira também a data marcada; senão o mês continuaria aberto por ela. */
export async function mudarCadeado(modulo: number, liberado: boolean) {
  const { data, error } = await sb().from("cal_modulos").update({ situacao: liberado ? "liberado" : "cadeado", ...(liberado ? {} : { abre_dia: null }) }).eq("id", modulo).select("id");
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

const abreEm = (iso: string) => `Abre em ${iso.slice(8)}/${iso.slice(5, 7)}`;
/** Quando o módulo fechado abre. Com data marcada (`abre_dia`), é a mesma para todo mundo. Sem ela, quem comprou segue a data de
 *  começar a preparar cada mês; mentorados, o cadeado da Camilla. */
export function quandoAbre(m: Pick<Modulo, "abre_em" | "prepara_em" | "abre_dia"> | null, acesso: Acesso, hoje: string) {
  if (m?.abre_dia && m.abre_dia > hoje) return abreEm(m.abre_dia);
  if (acesso !== "comprador") return m?.abre_em ?? "Em breve";
  return m?.prepara_em && m.prepara_em > hoje ? abreEm(m.prepara_em) : "Em breve";
}

/** "Ver como a loja": a equipe lê tudo no banco, então a tela repete a regra de cal_modulo_aberto para quem está sendo visto. */
export const abertoNaVisao = (m: Modulo, comprador: boolean, hoje: string) =>
  m.situacao === "liberado" || (!!m.abre_dia && m.abre_dia <= hoje)
  || (comprador && ([0, 13, 14].includes(m.id) || (!m.abre_dia && !!m.prepara_em && m.prepara_em <= hoje)));

/** Quantas etapas o mês tem para a barra de progresso. */
export const totalDeEtapas = (modulo: number) => (modulo > 12 ? 0 : 7);
/** Comece aqui: uma por aula; na versão sem ação da semana em cada aula, conta também a tarefa do fim. */
export const totalDaIntro = (aulas: Pick<AulaIntro, "dados">[]) => aulas.length + (aulas.some((a) => a.dados?.acao) ? 0 : 1);

/** O mês para abrir agora: antes de 2027 é janeiro; depois de 2027, dezembro. `hoje` em AAAA-MM-DD. */
export function mesAtual(hoje: string) {
  const [a, m] = hoje.split("-").map(Number);
  return a < 2027 ? 1 : a > 2027 ? 12 : m;
}
