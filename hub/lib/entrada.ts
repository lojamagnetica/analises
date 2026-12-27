// A entrada da loja no Hub segue a jornada:
// 1) primeiro acesso: Início, Comece aqui, 7 passos, Reuniões, Curso, Fale com a Camilla e a Análise do Instagram;
// 2) depois do vídeo: o que alimenta o Diagnóstico (Dados da loja, com o time e o teste de perfil na etapa Time de vendas);
// 3) com o Diagnóstico liberado pela equipe: Diagnóstico, Plano de Ação, Gestão de pessoas e o resto.
import { supabaseBrowser } from "@/lib/supabase/client";
import { diasUteisDepois } from "@/lib/jornada";

export type Requisito = "video" | "diagnostico";
export type Entrada = {
  video: boolean;       // assistiu ao vídeo de boas-vindas
  loja: boolean;        // terminou todas as etapas de Dados da loja
  equipe: boolean;      // cadastrou pelo menos uma pessoa da equipe
  diagnostico: boolean; // a equipe liberou o Diagnóstico
  diagnosticoEm: string | null; // quando foi liberado
  livre: boolean;       // a equipe liberou tudo para esta loja
  /** A equipe concluiu a entrada (loja veterana): o "Comece aqui" sai da frente e nenhum passo pendente trava área.
   *  Não marca o vídeo nem a marca: video, loja e equipe continuam com o estado real. */
  concluida: boolean;
  concluidaEm: string | null;
  concluidaPor: string | null;
  videoEm: string | null;
  dadosEm: string | null; // quando a loja terminou de mandar tudo
  pessoas: number;
};
export type VideoBoasVindas = { url: string; segundos: number };

/** Páginas que nunca travam. */
/** Loja na mão (Vendas do dia, Crediário, Compras): a loja registra desde o primeiro dia. */
export const LOJA_NA_MAO = ["/gestao/vendas", "/gestao/crediario", "/gestao/minhas-compras", "/gestao/estoque-loja"];
const SEMPRE = [...LOJA_NA_MAO, "/envios", "/gestao/semana", "/estoque-compras/relatorios", "/clientes/crediario", "/inicio", "/comece", "/guia", "/conta", "/sem-portal", "/jornada", "/reunioes", "/cursos", "/duvidas", "/assistente", "/consultoria", "/contrato", "/calendario-2027"];
/** Só a página exata (as subpáginas seguem as regras). */
const SEMPRE_EXATA = ["/conteudo"];
/** Do mais específico para o mais geral: a primeira regra que casa decide. O que não está aqui espera o Diagnóstico. */
const REGRAS: [string, Requisito][] = [
  ["/personalizacao", "video"],
  ["/pessoas/teste", "video"],
];

const casa = (caminho: string, base: string) => caminho === base || caminho.startsWith(base + "/");

/** O que a página precisa para abrir (null = abre sempre). */
export function requisito(caminho: string): Requisito | null {
  if (SEMPRE.some((b) => casa(caminho, b)) || SEMPRE_EXATA.includes(caminho)) return null;
  return REGRAS.find(([b]) => casa(caminho, b))?.[1] ?? "diagnostico";
}

/** Onboarding: enquanto o Diagnóstico não sai, a loja vê só a boas-vindas e as áreas onde manda arquivos e informações. */
const ABERTAS_NO_ONBOARDING = [...LOJA_NA_MAO, "/envios", "/inicio", "/comece", "/guia", "/conta", "/sem-portal", "/assistente", "/duvidas", "/personalizacao", "/pessoas/teste", "/calendario-2027", "/cursos/calendario"];
/** Só loja nova na fase de entrada: a loja atual (entrada concluída pela equipe ou liberada) nunca está em onboarding,
 *  com ou sem Diagnóstico liberado (decisão da Camilla, 23/12/2026). */
export const emOnboarding = (e: Entrada | null | undefined) => !!e && !e.livre && !e.concluida && !e.diagnostico;
export const abertaNoOnboarding = (caminho: string) => ABERTAS_NO_ONBOARDING.some((b) => casa(caminho, b));

/** A página abre para esta loja agora? Junta o onboarding com as regras de cada área. */
export function podeAbrir(caminho: string, e: Entrada) {
  if (emOnboarding(e) && !abertaNoOnboarding(caminho)) return false;
  return liberado(requisito(caminho), e);
}

/** A página pode abrir? Equipe e lojas liberadas pela equipe veem tudo. */
export function liberado(req: Requisito | null, e: Entrada) {
  if (!req || e.livre) return true;
  // Entrada concluída: nenhuma regra da entrada (vídeo, Diagnóstico) trava área; valem só os cadeados das áreas.
  if (e.concluida) return true;
  if (req === "video") return e.video;
  return e.video && e.diagnostico;
}

/** A entrada da loja está fechada (a loja passou da entrada ou a equipe concluiu por ela). */
export const entradaFechada = (e: Entrada) => e.concluida || (e.video && e.loja && e.equipe);

/** Equipe: conclui ou reabre a entrada da loja (grava quem e quando no registro da entrada). */
export async function concluirEntrada(portalId: string, concluir: boolean) {
  const { error } = await supabaseBrowser().rpc("entrada_concluir", { p_portal: portalId, p_concluir: concluir });
  if (error) throw new Error(error.message);
}

/** A loja já mandou tudo o que o Diagnóstico precisa. */
export const dadosCompletos = (e: Entrada) => e.video && e.loja && e.equipe;

/** Até quando o Diagnóstico fica pronto: 5 dias úteis depois que a loja mandou tudo, no Diagnóstico de quarta-feira
 *  (a Camilla faz os Diagnósticos só às quartas): passou dos 5 dias úteis, vale a primeira quarta a partir dali. */
export const PRAZO_DIAGNOSTICO = 5;
export const DIA_DO_DIAGNOSTICO = "quarta-feira";
export const prazoDiagnostico = (dadosEm: string) => quartaAPartirDe(
  diasUteisDepois(new Date(dadosEm).toLocaleDateString("sv-SE", { timeZone: "America/Recife" }), PRAZO_DIAGNOSTICO));
/** A primeira quarta-feira no dia ou depois ("AAAA-MM-DD"). */
export function quartaAPartirDe(d: string) {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + ((3 - x.getUTCDay() + 7) % 7));
  return x.toISOString().slice(0, 10);
}

/** Mensagem que a equipe manda no WhatsApp quando o Diagnóstico é liberado. */
export const mensagemDiagnosticoPronto = (nome: string, site: string) =>
  `Oiê, ${nome || "tudo bem"}! 🎉 Seu Diagnóstico está pronto!

Ele mostra como a sua loja está hoje: estoque, compras, linhas, fornecedores e a análise do seu Instagram. A partir dele abrem também o seu Plano de Ação e todas as ferramentas da mentoria.

É só entrar no Hub e abrir o Diagnóstico:
${site}/painel/

Qualquer dúvida, me chama no Fale com a Camilla.`;

export const NOME_REQUISITO: Record<Requisito, string> = {
  video: "assistir ao vídeo de boas-vindas",
  diagnostico: "receber o seu Diagnóstico",
};

const chaveVideo = (portalId: string) => `lm_video_visto_${portalId}`;
/** No "Ver 100% como a loja", a equipe passa pelo vídeo só naquela aba, sem marcar nada na conta da loja. */
export function videoVistoNaAba(portalId: string) {
  try { return sessionStorage.getItem(chaveVideo(portalId)) === "1"; } catch { return false; }
}

export async function buscarEntrada(portalId: string, etapasFeitas: boolean, comoLoja: boolean, semEquipe = false): Promise<Entrada> {
  const sb = supabaseBrowser();
  const [{ data: e, error: eEnt }, { count }, { data: diag }] = await Promise.all([
    sb.from("portal_entrada").select("video_visto_em, livre, dados_enviados_em, concluida_em, concluida_por").eq("portal_id", portalId).maybeSingle(),
    sb.from("loja_equipe").select("id", { count: "exact", head: true }).eq("portal_id", portalId).eq("ativo", true),
    sb.from("loja_diagnostico").select("liberada_em").eq("portal_id", portalId).eq("status", "liberada"),
  ]);
  // Falha ao ler a entrada nunca vira "não assistiu" (mandaria a loja de volta ao vídeo): vira erro com "Tentar de novo".
  if (eEnt) throw new Error(eEnt.message);
  const pessoas = count ?? 0;
  return {
    video: !!e?.video_visto_em || (comoLoja && videoVistoNaAba(portalId)),
    loja: etapasFeitas,
    // Loja sem equipe: o passo de cadastrar o time não existe para ela.
    equipe: semEquipe || pessoas > 0,
    diagnostico: (diag ?? []).length > 0,
    diagnosticoEm: (diag ?? []).map((d) => d.liberada_em as string | null).filter(Boolean).sort()[0] ?? null,
    livre: !!e?.livre,
    concluida: !!e?.concluida_em,
    concluidaEm: e?.concluida_em ?? null,
    concluidaPor: e?.concluida_por ?? null,
    videoEm: e?.video_visto_em ?? null,
    dadosEm: e?.dados_enviados_em ?? null,
    pessoas,
  };
}

/** A loja assistiu ao vídeo. Na visão "como a loja", vale só para a aba da equipe. */
export async function marcarVideoVisto(portalId: string, comoLoja: boolean) {
  if (comoLoja) {
    try { sessionStorage.setItem(chaveVideo(portalId), "1"); } catch { /* sem armazenamento */ }
    return;
  }
  await supabaseBrowser().rpc("marcar_video_visto");
}

/** A loja terminou de mandar tudo: começa a contar o prazo do Diagnóstico. Na visão "como a loja", não marca nada. */
export async function marcarDadosEnviados() {
  await supabaseBrowser().rpc("marcar_dados_enviados");
}

export async function buscarVideo(): Promise<VideoBoasVindas | null> {
  const { data } = await supabaseBrowser().from("hub_config").select("valor").eq("chave", "video_boas_vindas").maybeSingle();
  const v = data?.valor as Partial<VideoBoasVindas> | undefined;
  return v?.url ? { url: v.url, segundos: Number(v.segundos) || 120 } : null;
}

export async function salvarVideo(url: string, segundos: number) {
  const { error } = await supabaseBrowser().from("hub_config").upsert({
    chave: "video_boas_vindas", valor: { url: url.trim(), segundos: Math.max(10, Math.round(segundos) || 120) }, updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

/** Equipe: libera (ou volta a travar) todas as áreas desta loja, mesmo sem as etapas. */
export async function liberarTudo(portalId: string, livre: boolean) {
  const { error } = await supabaseBrowser().from("portal_entrada").upsert({ portal_id: portalId, livre, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export const idYoutube = (url: string) => url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/)?.[1] ?? null;
