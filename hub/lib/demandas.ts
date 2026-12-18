"use client";

// Solicitações da empresa (fluxo da CS): todo pedido vira uma tarefa com TIPO, LOJA, DONO e PRAZO (tabela demandas).
// A lista é por dono e por tipo, não por conversa. Só o tipo "decisão" vai para a Camilla; acesso, suporte, informação
// e conteúdo são da Claudia (ou do sistema). O suporte padrão vem com o roteiro de resolução passo a passo; o que sai do
// roteiro escala para a Camilla como decisão, com o histórico do que já foi tentado.
import { supabaseBrowser } from "@/lib/supabase/client";
import { somarDias } from "@/lib/acoes-mes";
import { diaDeLoja } from "@/lib/feriados";
import { hoje } from "@/lib/formato";

const sb = () => supabaseBrowser();

export const TIPOS = [
  { id: "acesso", nome: "Liberação e acesso", curto: "Acesso", icone: "key" },
  { id: "suporte", nome: "Suporte e erro", curto: "Suporte", icone: "alerta" },
  { id: "informacao", nome: "Informação e dado", curto: "Informação", icone: "note" },
  { id: "decisao", nome: "Decisão da Camilla", curto: "Decisão", icone: "target" },
  { id: "conteudo", nome: "Conteúdo", curto: "Conteúdo", icone: "insta" },
] as const;
export type TipoDemanda = (typeof TIPOS)[number]["id"];

export const DONOS = [
  { id: "claudia", nome: "Claudia" },
  { id: "camilla", nome: "Camilla" },
  { id: "sistema", nome: "Sistema (Hub)" },
  { id: "a_definir", nome: "A definir" },
] as const;
export type Dono = (typeof DONOS)[number]["id"];
export type Status = "aberta" | "andamento" | "feita";
export const NOME_STATUS: Record<Status, string> = { aberta: "Aberta", andamento: "Em andamento", feita: "Feita" };

export type Registro = { em: string; por: string; texto: string };
export type Demanda = {
  id: string; portal_id: string | null; tipo: TipoDemanda; titulo: string; detalhe: string | null; dono: Dono; prazo: string | null;
  status: Status; roteiro: string | null; passos: Record<string, { em: string; por: string }>; historico: Registro[];
  origem: "manual" | "conversa" | "lembrete" | "solicitacao" | "arquivo"; origem_id: string | null; link: string | null;
  criado_por: string | null; criado_em: string; atualizado_em: string; feito_em: string | null; feito_por: string | null;
  loja?: string | null;
  /** Triagem automática: a sugestão (tipo, dono, prazo, motivo) ou "sugerido encerrar" (encerrar=true, com o motivo). */
  sugestao?: { tipo?: TipoDemanda; dono?: Dono; prazo?: string; motivo?: string; encerrar?: boolean } | null;
  /** Duplicada: o item que ficou (o histórico dela está nele). */
  agrupada_em?: string | null;
};

export const nomeTipo = (t: string) => TIPOS.find((x) => x.id === t)?.nome ?? t;
export const nomeDono = (d: string) => DONOS.find((x) => x.id === d)?.nome ?? d;
/** Decisão é sempre da Camilla; o resto é da Claudia. */
export const donoPadrao = (t: TipoDemanda): Dono => (t === "decisao" ? "camilla" : "claudia");

/** O próximo dia de loja aberta depois de `n` dias úteis (pula domingo e feriado nacional). */
export function diasUteis(n: number, de = hoje()) {
  let d = de, k = 0;
  while (k < n) { d = somarDias(d, 1); if (diaDeLoja(d)) k++; }
  return d;
}
/** Prazo padrão: urgente é hoje; acesso e suporte no próximo dia útil; o resto em 2 dias úteis. */
export const prazoPadrao = (t: TipoDemanda, urgente = false) => (urgente ? hoje() : t === "acesso" || t === "suporte" ? diasUteis(1) : diasUteis(2));
export const vencida = (d: Pick<Demanda, "prazo" | "status">) => d.status !== "feita" && !!d.prazo && d.prazo < hoje();

/** Palpite do tipo pelo texto (o mesmo do banco: demanda_tipo). */
export function palpiteTipo(texto: string): TipoDemanda {
  const t = texto ?? "";
  if (/(acesso|login|senha|liberar|entrar no hub|modo .{0,20}envios|visualiza[cç][aã]o de envios)/i.test(t)) return "acesso";
  if (/(erro|n[aã]o (consegue|consigo|abre|aparece|encontr|est[aá] conseguindo)|travou|travando|imprimir|exclus[aã]o|duplicidade|bug)/i.test(t)) return "suporte";
  if (/(estrat[eé]gia|orienta[cç][aã]o|n[aã]o entendi|precisamos ajudar|quer saber se|decis)/i.test(t)) return "decisao";
  if (/(post|postage|arte|v[ií]deo|gif|conte[uú]do|reels|carrossel|logo|foto)/i.test(t)) return "conteudo";
  return "informacao";
}
/** Pedidos que se repetem (acesso e suporte) já nascem como solicitação quando chegam no chat da loja. */
export const nasceConvertida = (texto: string, urgente: boolean) => urgente || ["acesso", "suporte"].includes(palpiteTipo(texto));

// ───── Roteiros de suporte: a CS segue os passos, marca o que fez e só escala se sair do roteiro ─────
export type Passo = { texto: string; acao?: "acessos" | "ver_loja" | "portal" | "mensagem_senha" };
export type Roteiro = { id: string; titulo: string; tipo: TipoDemanda; casa: RegExp; passos: Passo[] };
export const ROTEIROS: Roteiro[] = [
  {
    id: "senha", titulo: "A loja não consegue entrar (senha não cadastra ou não lembra)", tipo: "acesso",
    casa: /(senha|n[aã]o (consegue|consigo) entrar|login|n[aã]o entra)/i,
    passos: [
      { texto: "Confira em Acessos da loja quem é a pessoa e se o e-mail está certo (às vezes a loja digita outro e-mail).", acao: "acessos" },
      { texto: "Gere uma senha nova em Acessos da loja (Nova senha). Ela vale na hora.", acao: "acessos" },
      { texto: "Mande a mensagem pronta com o link de entrar, o e-mail e a senha nova." },
      { texto: "Peça para entrar pelo link e confirmar que abriu. Se o celular salvou a senha antiga, apagar a senha salva ou usar uma janela anônima." },
      { texto: "Se ainda não entrar: peça o print da tela do erro e escale com o print." },
    ],
  },
  {
    id: "modo_envios", titulo: "A pessoa ficou presa no modo de envios (só caixa)", tipo: "acesso",
    casa: /(modo .{0,20}envios|visualiza[cç][aã]o de envios|s[oó] (o )?caixa)/i,
    passos: [
      { texto: "Abra Acessos da loja e veja o tipo de acesso da pessoa (portal inteiro, envios e caixa, vendedora ou gerente).", acao: "acessos" },
      { texto: "Se a pessoa é a dona ou sócia, troque o tipo para \"Portal inteiro\". Se é vendedora, ela vê só o lançamento do dia mesmo: explique para a loja." },
      { texto: "Peça para a pessoa atualizar a página (botão de atualizar no topo do Hub) e conferir." },
    ],
  },
  {
    id: "sem_area", titulo: "A loja não vê uma área (ex.: Leitura da semana)", tipo: "acesso",
    casa: /(n[aã]o (aparece|v[eê]|encontr)|sem acesso|leitura|[aá]rea|menu)/i,
    passos: [
      { texto: "Abra a página do portal da loja e veja se a área está com cadeado ou escondida no menu.", acao: "portal" },
      { texto: "Confira em Acessos da loja se a pessoa tem acesso limitado (envios e caixa, vendedora ou gerente): acesso limitado não vê todas as áreas.", acao: "acessos" },
      { texto: "Abra a loja como ela vê e confira se a área aparece.", acao: "ver_loja" },
      { texto: "Se estava escondida ou limitada por engano, ajuste e peça para a loja atualizar a página. Se a área tem cadeado de etapa, liberar é decisão da Camilla: escale." },
    ],
  },
  {
    id: "erro_tela", titulo: "Erro ao abrir uma página ou ao baixar/imprimir", tipo: "suporte",
    casa: /(erro|n[aã]o abre|travou|travando|imprimir|baixar|bug)/i,
    passos: [
      { texto: "Peça o print do erro e o nome da página (ou o link)." },
      { texto: "Peça para atualizar a página pelo botão de atualizar no topo do Hub. No celular, fechar o app e abrir de novo." },
      { texto: "Abra a mesma página como a loja vê e tente fazer o mesmo.", acao: "ver_loja" },
      { texto: "Se o erro aparece para você também, escale com o print e o link. Se não aparece, peça para a loja sair e entrar de novo e tentar outra vez." },
    ],
  },
  {
    id: "vendedora", titulo: "Criar o login de uma vendedora (só o lançamento do dia)", tipo: "acesso",
    casa: /(vendedora|login .{0,30}(lan[cç]amento|caixa)|s[oó] ter acesso ao lan[cç]amento)/i,
    passos: [
      { texto: "Abra Acessos da loja e crie o acesso com o tipo \"Vendedora\". Não precisa de e-mail.", acao: "acessos" },
      { texto: "Copie o link fixo da vendedora: ele entra sem e-mail e sem senha e não vence." },
      { texto: "Mande o link para a dona repassar à vendedora e confirme que ela conseguiu lançar." },
    ],
  },
  {
    id: "liberar", titulo: "Liberar o acesso de uma loja", tipo: "acesso",
    casa: /(liberar|acesso (da|de) loja|criar (o )?acesso)/i,
    passos: [
      { texto: "Confira se o portal está ativo e se o e-mail da dona está certo na ficha.", acao: "portal" },
      { texto: "Crie (ou renove) o acesso da dona em Acessos da loja, com o tipo \"Portal inteiro\".", acao: "acessos" },
      { texto: "Mande a mensagem pronta com o link de entrar, o e-mail e a senha." },
      { texto: "Confirme com a loja que ela entrou (o último acesso aparece em Acessos da loja)." },
    ],
  },
];
/** O roteiro que serve para o pedido (pelo texto e pelo tipo). */
export function roteiroDe(tipo: TipoDemanda, texto: string): string | null {
  if (tipo !== "acesso" && tipo !== "suporte") return null;
  return (ROTEIROS.find((r) => r.tipo === tipo && r.casa.test(texto)) ?? ROTEIROS.find((r) => r.tipo === tipo))?.id ?? null;
}
export const roteiro = (id: string | null) => ROTEIROS.find((r) => r.id === id) ?? null;

// ───── Leitura e gravação ─────
const reg = (por: string, texto: string): Registro => ({ em: new Date().toISOString(), por, texto });
async function umaLinha<T>(p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
  return data[0];
}

export async function listarDemandas(filtro: { abertas?: boolean; portalId?: string; ids?: string[] } = {}): Promise<Demanda[]> {
  let q = sb().from("demandas").select("*").order("prazo", { ascending: true, nullsFirst: false }).order("criado_em", { ascending: false }).limit(2000);
  if (filtro.abertas !== false) q = q.neq("status", "feita");
  if (filtro.portalId) q = q.eq("portal_id", filtro.portalId);
  if (filtro.ids) q = q.in("id", filtro.ids);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const lista = (data ?? []) as Demanda[];
  const ids = [...new Set(lista.map((d) => d.portal_id).filter(Boolean))] as string[];
  const { data: ps } = ids.length ? await sb().from("portais").select("id, loja").in("id", ids) : { data: [] };
  const nome = new Map(((ps ?? []) as { id: string; loja: string }[]).map((p) => [p.id, p.loja]));
  return lista.map((d) => ({ ...d, loja: d.portal_id ? nome.get(d.portal_id) ?? null : null }));
}
/** As feitas dos últimos dias (o lado "a equipe fez" do Meu dia). */
export async function feitasRecentes(dias = 14): Promise<Demanda[]> {
  const { data } = await sb().from("demandas").select("*").eq("status", "feita").gte("feito_em", new Date(Date.now() - dias * 86_400_000).toISOString()).order("feito_em", { ascending: false }).limit(500);
  return (data ?? []) as Demanda[];
}
/** As solicitações que vieram destas mensagens (para o chat mostrar "virou solicitação"). */
export async function demandasDasMensagens(ids: string[]): Promise<Record<string, Demanda>> {
  if (!ids.length) return {};
  const { data } = await sb().from("demandas").select("*").eq("origem", "conversa").in("origem_id", ids);
  return Object.fromEntries(((data ?? []) as Demanda[]).map((d) => [d.origem_id as string, d]));
}

export type Nova = { portal_id: string | null; tipo: TipoDemanda; titulo: string; detalhe?: string | null; dono: Dono; prazo: string; origem?: Demanda["origem"]; origem_id?: string | null; link?: string | null };
/** Pedido novo: sempre com dono e prazo. */
export async function criarDemanda(n: Nova, por: { id: string; nome: string }) {
  if (!n.titulo.trim()) throw new Error("Escreva o que é o pedido.");
  if (!n.prazo) throw new Error("Escolha o prazo.");
  if (n.dono === "a_definir") throw new Error("Escolha o dono.");
  return umaLinha<Demanda>(sb().from("demandas").insert({
    ...n, titulo: n.titulo.trim().slice(0, 200), origem: n.origem ?? "manual", roteiro: roteiroDe(n.tipo, `${n.titulo} ${n.detalhe ?? ""}`),
    criado_por: por.id, historico: [reg(por.nome, `Criada · ${nomeTipo(n.tipo)} · dono ${nomeDono(n.dono)} · prazo ${n.prazo.split("-").reverse().join("/")}`)],
  }).select("*"));
}

/** Muda tipo, dono, prazo ou status, guardando no histórico o que mudou. */
export async function atualizarDemanda(d: Demanda, mudar: Partial<Pick<Demanda, "tipo" | "dono" | "prazo" | "status" | "roteiro" | "titulo">>, por: { id: string; nome: string }, nota?: string) {
  const partes: string[] = [];
  if (mudar.tipo && mudar.tipo !== d.tipo) partes.push(`tipo ${nomeTipo(mudar.tipo)}`);
  if (mudar.dono && mudar.dono !== d.dono) partes.push(`dono ${nomeDono(mudar.dono)}`);
  if (mudar.prazo !== undefined && mudar.prazo !== d.prazo) partes.push(`prazo ${mudar.prazo ? mudar.prazo.split("-").reverse().join("/") : "sem prazo"}`);
  if (mudar.status && mudar.status !== d.status) partes.push(NOME_STATUS[mudar.status].toLowerCase());
  const dono = mudar.dono ?? d.dono, prazo = mudar.prazo !== undefined ? mudar.prazo : d.prazo;
  if (dono !== "a_definir" && !prazo) throw new Error("Escolha o prazo.");
  const tipo = mudar.tipo ?? d.tipo;
  const extra: Record<string, unknown> = {};
  if (mudar.tipo && !d.roteiro && mudar.roteiro === undefined) extra.roteiro = roteiroDe(tipo, `${d.titulo} ${d.detalhe ?? ""}`);
  if (mudar.status === "feita") { extra.feito_em = new Date().toISOString(); extra.feito_por = por.id; }
  if (mudar.status && mudar.status !== "feita") { extra.feito_em = null; extra.feito_por = null; }
  // Decidida (dono escolhido ou encerrada): a sugestão da triagem automática sai; o que ela dizia fica no histórico.
  if (d.sugestao && (mudar.dono || mudar.status)) extra.sugestao = null;
  const texto = [partes.length ? partes.join(" · ") : "", nota ?? ""].filter(Boolean).join(". ");
  const novo = await umaLinha<Demanda>(sb().from("demandas").update({ ...mudar, ...extra, historico: texto ? [...(d.historico ?? []), reg(por.nome, texto)] : d.historico })
    .eq("id", d.id).select("*"));
  // Feita: a conversa ou o lembrete de onde ela veio também fecha (nada fica aberto em dois lugares).
  if (mudar.status === "feita" && d.origem_id) {
    if (d.origem === "conversa") await sb().from("equipe_conversas").update({ status: "concluida" }).eq("id", d.origem_id);
    if (d.origem === "lembrete") await sb().from("equipe_lembretes").update({ feito: true }).eq("id", d.origem_id);
  }
  return { ...novo, loja: d.loja } as Demanda;
}

/** "Sugerido encerrar": a Claudia mantém o item aberto (a sugestão sai, fica no histórico). */
export async function manterDemanda(d: Demanda, por: { id: string; nome: string }) {
  const novo = await umaLinha<Demanda>(sb().from("demandas").update({ sugestao: null, historico: [...(d.historico ?? []), reg(por.nome, "Mantida aberta: a sugestão de encerrar não vale.")] }).eq("id", d.id).select("*"));
  return { ...novo, loja: d.loja } as Demanda;
}
/** Confirma em bloco o lote "sugerido encerrar": cada item fecha com o motivo no histórico. */
export async function encerrarLote(lista: Demanda[], por: { id: string; nome: string }) {
  const feitas: Demanda[] = [];
  for (const d of lista) feitas.push(await atualizarDemanda(d, { status: "feita" }, por, `Encerrada no lote sugerido: ${d.sugestao?.motivo ?? "contexto superado"}`));
  return feitas;
}
export const sugeridoEncerrar = (d: Pick<Demanda, "sugestao">) => !!d.sugestao?.encerrar;

/** Marca (ou desmarca) um passo do roteiro. */
export async function marcarPasso(d: Demanda, i: number, feito: boolean, por: { id: string; nome: string }) {
  const r = roteiro(d.roteiro);
  const passos = { ...(d.passos ?? {}) };
  if (feito) passos[String(i)] = { em: new Date().toISOString(), por: por.nome }; else delete passos[String(i)];
  const texto = `${feito ? "Feito" : "Desfeito"} o passo ${i + 1}: ${r?.passos[i]?.texto ?? ""}`;
  const novo = await umaLinha<Demanda>(sb().from("demandas").update({ passos, status: d.status === "aberta" && feito ? "andamento" : d.status, historico: [...(d.historico ?? []), reg(por.nome, texto)] }).eq("id", d.id).select("*"));
  return { ...novo, loja: d.loja } as Demanda;
}

/** Saiu do roteiro: vira decisão da Camilla, com o histórico do que já foi tentado. */
export async function escalar(d: Demanda, tentado: string, por: { id: string; nome: string }) {
  if (!tentado.trim()) throw new Error("Escreva o que já foi tentado.");
  const r = roteiro(d.roteiro);
  const feitos = r ? r.passos.filter((_, i) => d.passos?.[String(i)]).map((p) => `· ${p.texto}`) : [];
  const nota = `Escalada para a Camilla (era ${nomeTipo(d.tipo)}). O que já foi tentado: ${tentado.trim()}${feitos.length ? `\nPassos do roteiro feitos:\n${feitos.join("\n")}` : ""}`;
  return atualizarDemanda(d, { tipo: "decisao", dono: "camilla", prazo: diasUteis(1), status: "aberta" }, por, nota);
}

/** Uma mensagem do chat vira solicitação (a mensagem continua lá como conversa). */
export async function converterMensagem(m: { id: string; portal_id: string | null; texto: string }, tipo: TipoDemanda, dono: Dono, prazo: string, por: { id: string; nome: string }) {
  const { data: ja } = await sb().from("demandas").select("id").eq("origem", "conversa").eq("origem_id", m.id).limit(1);
  if (ja?.length) throw new Error("Esta mensagem já virou solicitação. Abra em Solicitações para mudar o tipo, o dono ou o prazo.");
  const titulo = (m.texto || "Arquivo enviado na conversa").replace(/\s+/g, " ").trim().slice(0, 140);
  return criarDemanda({ portal_id: m.portal_id, tipo, titulo, detalhe: m.texto, dono, prazo, origem: "conversa", origem_id: m.id,
    link: `/equipe/contatos${m.portal_id ? `?loja=${m.portal_id}` : ""}` }, por);
}

/** Os lembretes que já viraram solicitação (o Meu dia não mostra de novo o que está nas solicitações). */
export async function lembretesNasSolicitacoes(): Promise<Set<string>> {
  const { data } = await sb().from("demandas").select("origem_id").eq("origem", "lembrete");
  return new Set(((data ?? []) as { origem_id: string }[]).map((d) => d.origem_id));
}
