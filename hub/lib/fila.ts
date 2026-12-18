"use client";

// Solicitações da equipe: todo pedido interno (do chat, de um lembrete, da loja ou de um arquivo) vira uma tarefa com
// TIPO, LOJA, DONO e PRAZO. Só o tipo "decisão" vai para a fila da Camilla; o resto a CS resolve.
// Tabela equipe_solicitacoes (migração 0278): lembrete, conversa e pedido da loja andam juntos com ela.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { somarDias } from "@/lib/agenda";
import type { Anexo, Mensagem } from "@/lib/conversas";
import { roteiroDoTexto } from "@/lib/suporte";

export type TipoSol = "acesso" | "suporte" | "informacao" | "decisao" | "conteudo";
export type Dono = "cs" | "camilla" | "sistema" | "a_definir";
export type StatusSol = "aberta" | "andamento" | "aguardando_loja" | "concluida";
export type Passo = { em: string; por: string; texto: string };

export type Solicitacao = {
  id: string; portal_id: string | null; loja?: string | null; tipo: TipoSol; titulo: string; detalhe: string | null;
  dono: Dono; prazo: string | null; status: StatusSol; roteiro: string | null; passos: string[]; historico: Passo[];
  arquivos: (Anexo & { arquivado?: string })[]; link: string | null; origem: string; conversa_id: string | null; lembrete_id: string | null;
  solicitacao_loja_id: string | null; escalada: boolean; criado_por: string | null; created_at: string; updated_at: string;
  concluida_em: string | null; concluida_por: string | null;
};

export const TIPOS: { id: TipoSol; rotulo: string; ajuda: string }[] = [
  { id: "acesso", rotulo: "Liberação e acesso", ajuda: "Criar ou liberar acesso, senha, login de vendedora." },
  { id: "suporte", rotulo: "Suporte e erro", ajuda: "Algo não abre, dá erro ou não aparece para a loja." },
  { id: "informacao", rotulo: "Informação e dado", ajuda: "Arquivo, relatório, foto ou dado que a loja mandou." },
  { id: "decisao", rotulo: "Decisão da Camilla", ajuda: "Estratégia, meta, orientação: só a Camilla decide." },
  { id: "conteudo", rotulo: "Conteúdo", ajuda: "Post, arte, roteiro, campanha." },
];
export const rotuloTipo = (t: TipoSol) => TIPOS.find((x) => x.id === t)?.rotulo ?? t;
export const DONOS: { id: Dono; rotulo: string }[] = [
  { id: "cs", rotulo: "Claudia (CS)" },
  { id: "camilla", rotulo: "Camilla" },
  { id: "sistema", rotulo: "Sistema (o Hub)" },
  { id: "a_definir", rotulo: "A definir" },
];
export const rotuloDono = (d: Dono) => DONOS.find((x) => x.id === d)?.rotulo ?? d;
export const STATUS: { id: StatusSol; rotulo: string }[] = [
  { id: "aberta", rotulo: "Aberta" },
  { id: "andamento", rotulo: "Em andamento" },
  { id: "aguardando_loja", rotulo: "Esperando a loja" },
  { id: "concluida", rotulo: "Concluída" },
];
export const rotuloStatus = (s: StatusSol) => STATUS.find((x) => x.id === s)?.rotulo ?? s;

/** O tipo pelo texto: o mesmo critério da função tipo_do_texto do banco. */
export function tipoDoTexto(t: string): TipoSol {
  if (/(acesso|senha|login|entrar no hub|convite|e-?mail de confirma)/i.test(t)) return "acesso";
  if (/(erro|n[aã]o (consegue|consigo|aparece|abre|carrega|funciona)|travou|travando|bug|sem acesso)/i.test(t)) return "suporte";
  if (/(post|arte|carrossel|reels?|legenda|conte[uú]do|stor(y|ies)|v[ií]deo|card)/i.test(t)) return "conteudo";
  if (/(estrat[eé]gia|decid|decis[aã]o|orienta|meta|aprovar|qual (o|a) melhor|o que (eu )?fa[cç]o)/i.test(t)) return "decisao";
  return "informacao";
}
/** Só decisão é da Camilla; o resto nasce com a CS. */
export const donoPadrao = (t: TipoSol): Dono => (t === "decisao" ? "camilla" : "cs");

/** Dia útil (seg a sex) n dias depois de d. */
export function diaUtil(d: string, n: number) {
  let r = d, k = 0;
  while (k < n) { r = somarDias(r, 1); const w = new Date(`${r}T12:00:00Z`).getUTCDay(); if (w !== 0 && w !== 6) k++; }
  return r;
}
/** Prazo padrão por tipo: acesso e suporte no dia útil seguinte; o resto em 2 dias úteis. */
export const prazoPadrao = (t: TipoSol) => diaUtil(hoje(), t === "acesso" || t === "suporte" ? 1 : 2);

export const atrasada = (s: Pick<Solicitacao, "prazo" | "status">) => s.status !== "concluida" && !!s.prazo && s.prazo < hoje();
export const semDono = (s: Pick<Solicitacao, "dono">) => s.dono === "a_definir";

const sb = () => supabaseBrowser();
const ok = async (p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) throw new Error(error.message); };

/** As solicitações (abertas por padrão), com o nome da loja. */
export async function buscarSolicitacoes(o: { abertas?: boolean; portalId?: string } = {}): Promise<Solicitacao[]> {
  let q = sb().from("equipe_solicitacoes").select("*").order("prazo", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true }).limit(1000);
  if (o.abertas !== false) q = q.neq("status", "concluida");
  if (o.portalId) q = q.eq("portal_id", o.portalId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const lista = (data ?? []) as Solicitacao[];
  const ids = [...new Set(lista.map((s) => s.portal_id).filter(Boolean))] as string[];
  const { data: ps } = ids.length ? await sb().from("portais").select("id, loja").in("id", ids) : { data: [] };
  const nome = new Map(((ps ?? []) as { id: string; loja: string }[]).map((x) => [x.id, x.loja]));
  return lista.map((s) => ({ ...s, loja: s.portal_id ? nome.get(s.portal_id) ?? null : null }));
}

export type NovaSolicitacao = {
  portalId: string | null; tipo: TipoSol; titulo: string; detalhe?: string | null; dono?: Dono; prazo?: string | null;
  link?: string | null; origem?: string; conversaId?: string | null; arquivos?: Anexo[]; roteiro?: string | null;
};
export async function criarSolicitacao(n: NovaSolicitacao, por: string): Promise<Solicitacao> {
  if (!n.titulo.trim()) throw new Error("Escreva o que é a solicitação.");
  const { data, error } = await sb().from("equipe_solicitacoes").insert({
    portal_id: n.portalId, tipo: n.tipo, titulo: n.titulo.trim().slice(0, 500), detalhe: n.detalhe?.trim() || null,
    dono: n.dono ?? donoPadrao(n.tipo), prazo: n.prazo || prazoPadrao(n.tipo), link: n.link || null, origem: n.origem ?? "manual",
    conversa_id: n.conversaId ?? null, arquivos: n.arquivos ?? [], roteiro: n.roteiro ?? null, criado_por: por,
    historico: [{ em: new Date().toISOString(), por, texto: "Solicitação aberta." }],
  }).select("*").single();
  if (error || !data) throw new Error(error?.message ?? "Não deu para abrir a solicitação.");
  return data as Solicitacao;
}

/** Muda um ou mais campos e deixa o que mudou no histórico. Confere que a linha mudou. */
export async function mudarSolicitacao(s: Solicitacao, mudar: Partial<Pick<Solicitacao, "tipo" | "dono" | "prazo" | "status" | "titulo" | "portal_id" | "roteiro" | "passos" | "escalada" | "link">>, por: string, nota?: string) {
  const partes: string[] = [];
  if (mudar.tipo && mudar.tipo !== s.tipo) partes.push(`tipo: ${rotuloTipo(mudar.tipo)}`);
  if (mudar.dono && mudar.dono !== s.dono) partes.push(`dono: ${rotuloDono(mudar.dono)}`);
  if (mudar.prazo !== undefined && mudar.prazo !== s.prazo) partes.push(`prazo: ${mudar.prazo ? mudar.prazo.split("-").reverse().join("/") : "sem prazo"}`);
  if (mudar.status && mudar.status !== s.status) partes.push(`status: ${rotuloStatus(mudar.status)}`);
  const texto = [nota?.trim(), partes.length ? `Mudou ${partes.join(", ")}.` : ""].filter(Boolean).join(" ");
  const fecha = mudar.status === "concluida" && s.status !== "concluida";
  const abre = mudar.status && mudar.status !== "concluida" && s.status === "concluida";
  const { data, error } = await sb().from("equipe_solicitacoes").update({
    ...mudar, updated_at: new Date().toISOString(),
    ...(fecha ? { concluida_em: new Date().toISOString(), concluida_por: por } : abre ? { concluida_em: null, concluida_por: null } : {}),
    ...(texto ? { historico: [...(s.historico ?? []), { em: new Date().toISOString(), por, texto }] } : {}),
  }).eq("id", s.id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Nada mudou. Atualize a página e tente de novo.");
}

export const anotar = (s: Solicitacao, por: string, texto: string) => mudarSolicitacao(s, {}, por, texto);

/** Escala com o histórico: vai para a Camilla, marcada como escalada, com o que já foi tentado. */
export const escalar = (s: Solicitacao, por: string, motivo: string) =>
  mudarSolicitacao(s, { dono: "camilla", escalada: true, status: "aberta", prazo: diaUtil(hoje(), 1) }, por, `Escalado para a Camilla: ${motivo.trim() || "saiu do roteiro"}.`);

/** Pedido sem dono e sem prazo não existe: a triagem exige os dois. */
export function validarTriagem(dono: Dono, prazo: string | null) {
  if (dono === "a_definir") return "Escolha o dono.";
  if (!prazo) return "Escolha o prazo.";
  return "";
}

// ───── Conversa → solicitação ─────

/** A mensagem já virou solicitação? (procura pela conversa). */
export async function solicitacaoDaMensagem(conversaId: string) {
  const { data } = await sb().from("equipe_solicitacoes").select("id, status, dono, tipo, prazo").eq("conversa_id", conversaId).limit(1).maybeSingle();
  return data as Pick<Solicitacao, "id" | "status" | "dono" | "tipo" | "prazo"> | null;
}

/** Converte uma mensagem do chat interno em solicitação (a mensagem fica, ligada a ela). */
export function converterMensagem(m: Mensagem, o: { tipo?: TipoSol; dono?: Dono; prazo?: string | null; titulo?: string }, por: string) {
  const tipo = o.tipo ?? (m.arquivos?.length ? "informacao" : tipoDoTexto(m.texto));
  return criarSolicitacao({
    portalId: m.portal_id, tipo, titulo: (o.titulo ?? m.texto) || "Arquivo enviado na conversa", dono: o.dono, prazo: o.prazo,
    origem: "conversa", conversaId: m.id, arquivos: m.arquivos ?? [],
  }, por);
}

/** Os tipos que se repetem (acesso, suporte e arquivo) nascem convertidos quando a mensagem é de uma loja. */
export const nasceConvertida = (portalId: string | null, texto: string, temArquivo: boolean) =>
  !!portalId && (temArquivo || ["acesso", "suporte"].includes(tipoDoTexto(texto)));

// ───── Arquivo não morre no chat ─────

const limpar = (n: string) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);

/** Copia o anexo da conversa para a pasta da loja (relatorios/<portal>/…), onde a loja, os agentes e o Diagnóstico enxergam. */
export async function arquivarAnexo(portalId: string, a: Anexo): Promise<string> {
  const { data: blob, error: e1 } = await sb().storage.from("equipe-conversas").download(a.caminho);
  if (e1 || !blob) throw new Error(`Não deu para ler ${a.nome}.`);
  const destino = `${portalId}/${Date.now()}-outros__${limpar(a.nome)}`;
  const { error } = await sb().storage.from("relatorios").upload(destino, blob, { upsert: false, contentType: a.tipo || blob.type || undefined });
  if (error) throw new Error(`Não deu para arquivar ${a.nome} na loja: ${error.message}`);
  return destino;
}

/** Onde a equipe abre os arquivos da loja. */
export const ondeFicaArquivo = (portalId: string) => `/equipe/loja?id=${portalId}&aba=arquivos`;

/**
 * Arquiva na loja todos os anexos ainda não arquivados de uma mensagem e abre UMA pendência de processamento com dono
 * (a CS) e prazo. Marca cada anexo com `arquivado` (o caminho na loja), para a conversa mostrar "arquivado em…".
 */
export async function arquivarMensagem(m: Mensagem, por: string) {
  if (!m.portal_id) return 0;
  const faltam = (m.arquivos ?? []).filter((a) => !(a as Anexo & { arquivado?: string }).arquivado);
  if (!faltam.length) return 0;
  const feitos: (Anexo & { arquivado: string })[] = [];
  for (const a of faltam) feitos.push({ ...a, arquivado: await arquivarAnexo(m.portal_id, a) });
  const todos = (m.arquivos ?? []).map((a) => feitos.find((f) => f.caminho === a.caminho) ?? a);
  await ok(sb().from("equipe_conversas").update({ arquivos: todos }).eq("id", m.id));
  const nomes = feitos.map((f) => f.nome).join(", ");
  await criarSolicitacao({
    portalId: m.portal_id, tipo: "informacao", dono: "cs", prazo: diaUtil(hoje(), 1), origem: "arquivo", conversaId: m.id,
    titulo: `Processar ${feitos.length === 1 ? "o arquivo" : `${feitos.length} arquivos`} que chegou na conversa: ${nomes}`,
    detalhe: m.texto || null, arquivos: feitos, link: ondeFicaArquivo(m.portal_id),
  }, por);
  return feitos.length;
}

// ───── A loja acompanha o suporte ─────

/** Abre, no Fale com a Camilla da loja, um assunto só com a resposta da equipe: a loja vê o andamento do suporte. */
export async function mostrarParaLoja(s: Solicitacao, eu: { id: string; nome: string }) {
  if (!s.portal_id) throw new Error("O suporte precisa ser de uma loja.");
  const { data, error } = await sb().from("solicitacoes").insert({
    portal_id: s.portal_id, autor: eu.id, autor_nome: eu.nome, tipo: "Pedido", texto: "", status: "Em andamento",
  }).select("id").single();
  if (error || !data) throw new Error(error?.message ?? "Não deu para avisar a loja.");
  await ok(sb().from("solicitacao_respostas").insert({
    solicitacao_id: data.id, portal_id: s.portal_id, autor: eu.id, autor_nome: eu.nome, equipe: true,
    texto: `Recebemos o seu pedido de suporte: ${s.titulo}. Já estamos resolvendo e o andamento aparece aqui.`,
  }));
  await ok(sb().from("equipe_solicitacoes").update({ solicitacao_loja_id: data.id, updated_at: new Date().toISOString() }).eq("id", s.id));
}

/** Avisa a loja quando o suporte fecha (a mensagem aparece no Fale com a Camilla dela). */
export async function avisarLojaResolvido(s: Solicitacao, eu: { id: string; nome: string }) {
  if (!s.solicitacao_loja_id || !s.portal_id) return;
  await ok(sb().from("solicitacao_respostas").insert({
    solicitacao_id: s.solicitacao_loja_id, portal_id: s.portal_id, autor: eu.id, autor_nome: eu.nome, equipe: true,
    texto: `Resolvido: ${s.titulo}. Se ainda aparecer alguma coisa diferente, me conta aqui.`,
  }));
}

/**
 * Envia a mensagem no chat interno e já trata o que é pedido: anexo de loja é arquivado na loja (com pendência);
 * acesso e suporte de uma loja nascem como solicitação. O resto continua conversa (e pode virar solicitação depois).
 */
export async function enviarComFila(portalId: string | null, tipo: string, texto: string, autor: { id: string; nome: string }, para: string | null, arquivos: Anexo[] = []) {
  const { data, error } = await sb().from("equipe_conversas").insert({ portal_id: portalId, tipo, texto: texto.trim(), autor: autor.id, autor_nome: autor.nome, para: para || null, arquivos }).select("*").single();
  if (error || !data) throw new Error(error?.message ?? "Não deu para enviar.");
  const m = data as Mensagem;
  if (portalId && arquivos.length) { await arquivarMensagem(m, autor.nome); return "arquivo" as const; }
  if (nasceConvertida(portalId, texto, false)) {
    const t = tipoDoTexto(texto);
    const r = t === "suporte" || t === "acesso" ? roteiroDoTexto(texto) : null;
    await criarSolicitacao({ portalId, tipo: r && t === "acesso" && r.id !== "vendedora" ? "suporte" : t, titulo: texto, origem: "conversa", conversaId: m.id, roteiro: r?.id ?? null }, autor.nome);
    return "solicitacao" as const;
  }
  return null;
}

/** Os anexos de loja que ficaram só na conversa (antes de 18/12): quantos são. */
export async function anexosSoNaConversa() {
  const { data } = await sb().from("equipe_conversas").select("*").not("portal_id", "is", null).neq("arquivos", "[]");
  return ((data ?? []) as Mensagem[]).filter((m) => (m.arquivos ?? []).some((a) => !a.arquivado));
}
/** Arquiva na loja certa todos os anexos que ficaram só na conversa, cada mensagem com a sua pendência. */
export async function arquivarAntigos(por: string) {
  let n = 0;
  for (const m of await anexosSoNaConversa()) n += await arquivarMensagem(m, por);
  return n;
}
