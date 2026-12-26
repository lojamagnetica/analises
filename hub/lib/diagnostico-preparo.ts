"use client";

// A preparação do Diagnóstico com o agente (só a Camilla): material, Raio-X, escolha do gargalo, perguntas do gargalo (feitas ao vivo pela Camilla na reunião),
// solução e roteiro, e por fim o Diagnóstico da loja no Hub. As respostas da reunião disparam a solução e o guia.
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarConfig, ativoPara } from "@/lib/plano-mensal";
import { somarMes } from "@/lib/caixa";
import { hoje } from "@/lib/formato";
import type { Acao, ArquivoLido, Insumo, Painel } from "@/lib/diagnostico-base";

export type Parada = "raiox" | "mercado" | "perguntas" | "solucao" | "hub" | "plano" | "guia";
/** O Plano de Ação do agente: tema e tarefas por mês e onde cada pedido da cliente é atendido. */
export type PlanoAgente = { resumo: string; meses: { mes: number; tema: string; porque: string; tarefas: string[] }[]; pedidos: { pedido: string; fonte: string; mes: number; como: string }[]; fora: { pedido: string; porque: string }[];
  /** Quando foi para o Plano Mensal da loja, e a partir de que mês. */ aplicado_em?: string; aplicado_mes?: string };
export type Mercado = { resumo: string; texto: string; fontes: string; em?: string };
export type Raiox = {
  resumo: string;
  pilares: { pilar: string; nota: number; justificativa: string; bem: string; fraco: string }[];
  numeros: { rotulo: string; valor: string; fonte: string }[];
  inconsistencias: string[];
  gargalo: { pilar: string; tema: string; porque: string; alternativa: string };
  alavanca: { tipo: string; porque: string };
  faltando: { item: string; para_que: string }[];
};
export type Solucao = {
  frase: string;
  resultado1: { pilar: string; numeros: string; hoje: string; meta: string };
  solucao: { titulo: string; texto: string; decisoes: string[] };
  roteiro: { tempo: string; bloco: string; falas: string }[];
  missoes: { tipo: "correcao" | "aceleracao"; titulo: string; passos: string[]; responsavel: string; prazo: string }[];
  filtro: { pergunta: string; resposta: string }[];
  amanha: string;
  estacionamento: { tema: string; quando: string; porque: string }[];
  pdf: { notas: { pilar: string; nota: number }[]; frase: string; resultado: string; missoes: string[] };
  faltando: string[];
};
/** O Contrato de Foco que a Solução propõe para a ficha da loja. */
export type Contrato = { foco_curto: string; resultado_n1: string; indicador: string; fundamentos: string[] };
export type Escolha = { gargalo: string; alavanca: string; obs: string };
export type Agente = { parada?: Parada; estado?: "trabalhando" | "pronto" | "erro" | "bloqueado" | "dispensado" | "aplicado";
  /** Baixa sem aplicar: quem, quando e por quê (a parada sai das pendências; nada é aplicado na loja). */ baixa?: { parada: Parada; por: string; em: string; motivo: string }; inicio?: string; fim?: string; msg?: string; avisos?: string[]; lote?: string;
  /** Números sem fonte esperando a decisão da Camilla (a parada fica segurada). */ segurada?: number;
  /** Refazendo sozinho depois de um bloqueio da conferência. */ tentativas?: number; refazendo?: string[] };
/** O guia da reunião de diagnóstico (padrão novo): as 10 seções, na ordem da reunião de 1h30. */
export type Guia = {
  cabecalho: { loja: string; dona: string; descricao: string };
  resumo: { frase: string; alivio: { declarado: string; real: string; texto: string }; trava: string; ativo: string; atencao: string[]; palavras: { citacao: string; fonte: string }[];
    gargalo: { pilar: string; tema: string; porque: string }; alavanca: { tipo: string; porque: string }; alternativa: { tema: string; porque: string }; antes_de_entrar: string[] };
  raiox: { pilares: { pilar: string; nota: number; selo: "forte" | "medio" | "fraco"; bem: string; fraco: string }[]; faz_bem: string[]; ponto_fraco: string };
  numeros: {
    vendas: { titulo: string; meses: { mes: string; liquido: number | null; pecas: number | null; vendas: number | null; preco_medio: number | null; obs: string }[]; resumo: string; fonte: string; indicadores: Indicador[]; leitura: string[] };
    estoque: { indicadores: Indicador[]; leitura: string[]; compra_saude: string; frase: string; fonte: string };
    crediario: { central: boolean; linhas: { item: string; dado: string; fonte: string }[]; leitura: string };
  };
  roteiro: { tempo: string; bloco: string; falas: string[]; nota: string }[];
  /** frase: só em guias antigos; a tela mostra sempre a frase do resumo (fonte única). */
  mapa: { frase?: string; resultado: { pilar: string; numeros: string; hoje: string; meta: string }; solucao: { titulo: string; passos: string[] }; decisoes: string[]; rapido: string; alternativa: string };
  missoes: { itens: { tipo: "correcao" | "aceleracao"; titulo: string; passos: string[]; responsavel: string; prazo: string }[]; filtro: string[] };
  instagram: { perfil: string; numeros: string; reagiu: string; padroes: string; referencias: string; visao: string; fonte: string };
  perguntas: { gargalo: string[]; alternativo: string[]; dados: string[] };
  estacionamento: { tema: string; quando: string; porque: string }[];
  falta: { nao_lidos: string[]; itens: { item: string; para_que: string }[] };
  rodape: string;
  contas?: { valor: string; conta: string; fonte: string }[];
};
export type Indicador = { rotulo: string; valor: string; detalhe: string; nivel: "ok" | "atencao" | "critico"; fonte: string };
/** O que a conferência achou em cada parada (Parte D). */
export type Motivo = { tipo: "fonte" | "outra_loja" | "repeticao" | "conta"; texto: string; onde?: string; valor?: string };
export type Decisao = { decisao: "manter" | "tirar"; fonte?: string; por?: string; em: string };
export type Conferencia = { em: string; /** Só observou (a conferência ainda não bloqueia): não segura nada. */ observado?: boolean; bloqueios: Motivo[]; semLastro: Motivo[]; semTexto?: string[]; decisoes?: Record<string, Decisao>; rascunho_bloqueado?: unknown; tentativa?: number };
export type NotaConferir = { id: string; texto: string; por: string; em: string; resolvida_em?: string | null; decisao?: string };
export type Preparo = {
  portal_id: string; transcricoes: { comercial?: string; onboarding?: string; outras?: string };
  raiox: Raiox | null; escolha: Escolha | null; perguntas: string[]; perguntas_liberadas: boolean; respostas: string;
  solucao: Solucao | null; hub: Record<string, unknown> | null; plano: PlanoAgente | null; concorrentes: string; mercado: Mercado | null; ajustes: Partial<Record<Parada, string>>; agente: Agente; updated_at: string;
  guia?: Guia | null; conferencia?: Partial<Record<Parada, Conferencia>>; notas_conferir?: NotaConferir[];
  base?: unknown; base_completa_em?: string | null;
  /** "Montar tudo": as etapas que o banco ainda vai pedir, uma depois da outra (0241). */
  fila?: Parada[]; fila_atual?: Parada | null; fila_em?: string | null;
};
export type Arquivo = { nome: string; tamanho: number; em: string };

const sb = () => supabaseBrowser();
const ok = async (p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) throw new Error(error.message); };

export async function buscarPreparo(portalId: string): Promise<Preparo | null> {
  const { data } = await sb().from("diagnostico_preparo").select("*").eq("portal_id", portalId).maybeSingle();
  return (data as Preparo | null) ?? null;
}
export async function salvarPreparo(portalId: string, x: Partial<Preparo>) {
  await ok(sb().from("diagnostico_preparo").upsert({ portal_id: portalId, ...x, updated_at: new Date().toISOString() }, { onConflict: "portal_id" }));
}
/** Aplica a versão do agente no Diagnóstico da loja (só enquanto ele não está liberado). */
export async function aplicarHub(portalId: string, dados: Record<string, unknown>) {
  const { data: atual } = await sb().from("loja_diagnostico").select("status, dados").eq("portal_id", portalId).eq("loja", "").maybeSingle();
  if (atual?.status === "liberada") throw new Error("O Diagnóstico desta loja está liberado. Volte ele para rascunho na página do Diagnóstico antes de aplicar.");
  // A pesquisa do segmento não vem do agente: fica a que já estava.
  const mercado = (atual?.dados as { mercado?: unknown } | null)?.mercado;
  await ok(sb().from("loja_diagnostico").upsert({ portal_id: portalId, loja: "", dados: mercado ? { ...dados, mercado } : dados, updated_at: new Date().toISOString() }, { onConflict: "portal_id,loja" }));
  // O Contrato de Foco sai da Solução e vai para a ficha (só nos campos vazios). Se falhar, o Diagnóstico já foi aplicado.
  const { data: r } = await sb().functions.invoke("diagnostico-contrato", { body: { portal_id: portalId } });
  const c = (r as { contrato?: Contrato } | null)?.contrato;
  if (c) await levarContrato(portalId, c);
  return !!c;
}
/** Leva o Contrato de Foco da Solução para a ficha da loja, só nos campos vazios (o que a Camilla já escreveu fica). */
export async function levarContrato(portalId: string, c: Contrato) {
  const { data: f } = await sb().from("fichas").select("foco_curto, resultado_n1, indicador, fundamentos_trabalhando").eq("portal_id", portalId).maybeSingle();
  const x: Record<string, unknown> = {};
  if (!f?.foco_curto?.trim() && c.foco_curto?.trim()) x.foco_curto = c.foco_curto.trim().slice(0, 90);
  if (!f?.resultado_n1?.trim() && c.resultado_n1?.trim()) x.resultado_n1 = c.resultado_n1.trim();
  if (!f?.indicador?.trim() && c.indicador?.trim()) x.indicador = c.indicador.trim();
  if (!(f?.fundamentos_trabalhando ?? []).length && c.fundamentos?.length) x.fundamentos_trabalhando = c.fundamentos.slice(0, 4);
  if (!Object.keys(x).length) return;
  await ok(sb().from("fichas").update({ ...x, updated_at: new Date().toISOString() }).eq("portal_id", portalId));
}
/** O mês em que o "Mês 1" do plano entra, por padrão: o mês aberto ou, do dia 21 em diante, o seguinte. */
export const mesDeInicio = (hj = hoje()) => (Number(hj.slice(8, 10)) > 20 ? somarMes(hj.slice(0, 7), 1) : hj.slice(0, 7));
/** Os meses do plano no calendário, a partir do mês escolhido. */
export function mesesDoPlano(plano: PlanoAgente, inicio: string) {
  const primeiro = Math.min(...plano.meses.map((m) => m.mes));
  return [...plano.meses].sort((a, b) => a.mes - b.mes).map((m) => ({ ...m, quando: somarMes(inicio, m.mes - primeiro) }));
}
/** Leva o Plano do agente para o Plano Mensal da loja: o tema do mês vira marco e as tarefas entram no mês de cada uma
 *  (tarefa que já está no Plano Mensal, ou já foi feita no plano antigo, não repete). */
export async function aplicarPlano(portalId: string, plano: PlanoAgente, inicio: string, por: string) {
  if (!ativoPara(await buscarConfig(), portalId)) throw new Error("O Plano Mensal ainda não está ligado para esta loja.");
  const [mensal, antigo] = await Promise.all([
    sb().from("plano_mensal_itens").select("texto").eq("portal_id", portalId),
    sb().from("plano_itens").select("id, texto, feito").eq("portal_id", portalId),
  ]);
  if (mensal.error || antigo.error) throw new Error((mensal.error ?? antigo.error)!.message);
  const chave = (t: string) => t.trim().toLowerCase();
  const ja = new Set((mensal.data ?? []).map((i) => chave(String(i.texto))));
  const velho = new Map((antigo.data ?? []).map((i) => [chave(String(i.texto)), i as { id: string; feito: boolean }]));
  const novos: Record<string, unknown>[] = [];
  for (const m of mesesDoPlano(plano, inicio)) {
    const linhas = [...(m.tema?.trim() ? [{ tipo: "marco", texto: m.tema.trim() }] : []), ...m.tarefas.map((t) => ({ tipo: "tarefa", texto: t.trim() }))];
    linhas.forEach((l, i) => {
      const k = chave(l.texto), v = velho.get(k);
      if (!k || ja.has(k) || (l.tipo === "tarefa" && v?.feito)) return;
      ja.add(k);
      novos.push({ portal_id: portalId, mes: m.quando, tipo: l.tipo, texto: l.texto, ordem: 200 + i, status: "aberto", origem: "diagnostico", ref_plano_item: l.tipo === "tarefa" ? v?.id ?? null : null, criado_por: por || "equipe" });
    });
  }
  // A frente (Estoque, Pessoas, Clientes, Conteúdo) sai da mesma regra do banco; sem certeza, a equipe classifica.
  const frentes = await Promise.all(novos.map((n) => sb().rpc("plano_mensal_frente", { t: n.texto as string })));
  novos.forEach((n, i) => { n.frente = (frentes[i].data as string | null) ?? null; });
  if (novos.length) {
    const { data, error } = await sb().from("plano_mensal_itens").insert(novos).select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Não deu para levar ao Plano Mensal: nada mudou no banco.");
  }
  await salvarPreparo(portalId, { plano: { ...plano, aplicado_em: new Date().toISOString(), aplicado_mes: inicio } });
  await fecharParada(portalId, "plano");
  return novos.filter((n) => n.tipo === "tarefa").length;
}
/** A parada aprovada deixa de aparecer como "pronta esperando decisão". No meio do "Montar tudo", quem anda é a fila. */
async function fecharParada(portalId: string, parada: Parada) {
  const p = await buscarPreparo(portalId);
  const a = p?.agente ?? {};
  if (a.estado !== "pronto" || a.parada !== parada || p?.fila?.length || p?.fila_atual) return false;
  await salvarPreparo(portalId, { agente: { ...a, estado: "aplicado" } });
  return true;
}
/** Material só da Camilla (Solução, perguntas): ela leu e está ok. Nada vai para a loja. */
export async function marcarRevisada(portalId: string, parada: Parada) {
  if (!(await fecharParada(portalId, parada))) throw new Error("Esta etapa ainda está sendo montada pelo agente. Abra a preparação para ver.");
}
/** Dá baixa numa parada pronta sem aplicar nada: ela sai do Meu dia e da fila da Claudia. O Plano de Ação e o
 *  Diagnóstico da loja não são tocados; o texto da preparação fica guardado. Grava quem, quando e o motivo. */
export async function darBaixa(portalId: string, parada: Parada, motivo: string, por: string) {
  const p = await buscarPreparo(portalId);
  const a = p?.agente ?? {};
  if (a.estado !== "pronto" || a.parada !== parada) throw new Error("Esta parada não está pronta esperando decisão.");
  if (!motivo.trim()) throw new Error("Escreva o motivo da baixa.");
  const agente: Agente = { ...a, estado: "dispensado", baixa: { parada, por, em: new Date().toISOString(), motivo: motivo.trim() } };
  const { data, error } = await sb().from("diagnostico_preparo").update({ agente, updated_at: new Date().toISOString() }).eq("portal_id", portalId).select("portal_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para dar baixa agora. Tente de novo.");
}
/** Leva a pesquisa de concorrentes e mercado para o Diagnóstico da loja, sempre escondida da loja até a Camilla liberar. */
export async function levarMercado(portalId: string, m: Mercado) {
  const { data: atual } = await sb().from("loja_diagnostico").select("dados").eq("portal_id", portalId).eq("loja", "").maybeSingle();
  if (!atual) throw new Error("Esta loja ainda não tem o Diagnóstico da loja. Crie o Diagnóstico antes de levar a pesquisa.");
  const dados = { ...((atual.dados ?? {}) as Record<string, unknown>), mercado: { liberada: false, titulo: "Concorrentes e mercado", resumo: m.resumo, texto: m.texto, fontes: m.fontes } };
  await ok(sb().from("loja_diagnostico").update({ dados, updated_at: new Date().toISOString() }).eq("portal_id", portalId).eq("loja", ""));
}
export async function excluirPreparo(portalId: string) {
  await ok(sb().from("diagnostico_preparo").delete().eq("portal_id", portalId));
}

/** "Montar tudo": depois da escolha do gargalo, o banco pede sozinho Solução, Diagnóstico da loja e Plano, um depois
 *  do outro (a cada minuto confere se o anterior terminou). As perguntas ficam de fora: o agente usa o que já está no material. */
export async function montarTudo(portalId: string) {
  await ok(sb().from("diagnostico_preparo").update({ fila: ["solucao", "hub", "plano"], fila_atual: null, fila_em: null, updated_at: new Date().toISOString() }).eq("portal_id", portalId));
}
export async function pararFila(portalId: string) {
  await ok(sb().from("diagnostico_preparo").update({ fila: [], fila_atual: null, fila_em: null }).eq("portal_id", portalId));
}

/** Pede uma parada ao agente (roda em segundo plano; a tela acompanha pelo campo agente). */
export async function rodarParada(portalId: string, parada: Parada) {
  const { data, error } = await sb().functions.invoke("diagnostico-agente", { body: { portal_id: portalId, parada } });
  if (error) {
    const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error((corpo as { erro?: string } | null)?.erro ?? "Não deu para chamar o agente agora. Tente de novo.");
  }
  return data;
}
/** Pergunta ao agente se o lote da parada já terminou (e guarda a resposta quando terminou). */
export async function conferirParada(portalId: string) {
  await sb().functions.invoke("diagnostico-agente", { body: { portal_id: portalId, conferir: true } });
}

// Os relatórios da loja ficam no mesmo lugar que a loja usa para subir (relatorios/<portal>/).
export async function listarArquivos(portalId: string): Promise<Arquivo[]> {
  const { data } = await sb().storage.from("relatorios").list(portalId, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
  return (data ?? []).filter((f) => f.id).map((f) => ({ nome: f.name, tamanho: Number(f.metadata?.size ?? 0), em: f.created_at ?? "" }));
}
export async function subirArquivo(portalId: string, f: File) {
  const limpo = f.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-");
  await ok(sb().storage.from("relatorios").upload(`${portalId}/${Date.now()}-${limpo}`, f, { upsert: false, contentType: f.type || undefined }));
}
/** Copia para cá os documentos da pasta interna da loja no Drive (a pasta precisa estar compartilhada com o Hub). */
export async function importarDrive(portalId: string) {
  const { data, error } = await sb().functions.invoke("drive-importar", { body: { portal_id: portalId } });
  if (error) {
    const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error((corpo as { erro?: string } | null)?.erro ?? "Não deu para ler o Drive agora. Tente de novo.");
  }
  return data as { importados: string[]; pulados: string[] };
}
export const apagarArquivo =(portalId: string, nome: string) => ok(sb().storage.from("relatorios").remove([`${portalId}/${nome}`]));
export async function linkArquivo(portalId: string, nome: string) {
  const { data } = await sb().storage.from("relatorios").createSignedUrl(`${portalId}/${nome}`, 600);
  return data?.signedUrl ?? "";
}

// Para a CS: as perguntas liberadas e as respostas da loja.
export async function perguntasParaCS(portalId: string) {
  const { data } = await sb().rpc("diagnostico_perguntas", { p_portal: portalId });
  return (data as { perguntas: string[]; respostas: string; gargalo: string | null } | null) ?? null;
}
export const responderPerguntas = (portalId: string, respostas: string) => ok(sb().rpc("diagnostico_responder", { p_portal: portalId, p_respostas: respostas }));

// ───── Padrão novo (18/12/2026): conferências, notas "para conferir" e o guia ─────

/** Pontos que ainda seguram a liberação: números sem fonte do guia sem decisão, bloqueios e notas abertas (igual a diagnostico_pendentes no banco). */
export function pendentes(p: Preparo | null) {
  const c0 = p?.conferencia?.guia;
  const c = c0?.observado ? undefined : c0;
  const semDecisao = (c?.semLastro ?? []).filter((m) => !c?.decisoes?.[m.valor ?? ""]).length;
  return semDecisao + (c?.bloqueios?.length ?? 0) + (p?.notas_conferir ?? []).filter((n) => !n.resolvida_em).length;
}

/** A Camilla decide um número sem fonte: manter (com a fonte que ela escreve) ou tirar do texto. */
export async function decidirNumero(portalId: string, parada: Parada, valor: string, d: Omit<Decisao, "em">) {
  const p = await buscarPreparo(portalId);
  const c = p?.conferencia?.[parada];
  if (!p || !c) throw new Error("Não achei a conferência desta parada.");
  const decisoes = { ...(c.decisoes ?? {}), [valor]: { ...d, em: new Date().toISOString() } };
  const faltam = c.semLastro.filter((m) => !decisoes[m.valor ?? ""]).length;
  // Número que ela mandou tirar sai do texto do guia (troca por "[a conferir]", nunca some em silêncio).
  let guia = p.guia ?? null;
  if (d.decisao === "tirar" && parada === "guia" && guia) guia = JSON.parse(JSON.stringify(guia).split(valor).join("[tirado pela Camilla]")) as Guia;
  const agente = { ...(p.agente ?? {}) };
  if (agente.parada === parada) { if (faltam) agente.segurada = faltam; else delete agente.segurada; }
  await salvarPreparo(portalId, { conferencia: { ...p.conferencia, [parada]: { ...c, decisoes } }, agente, ...(guia !== p.guia ? { guia } : {}) });
}

export async function novaNota(portalId: string, texto: string, por: string) {
  const p = await buscarPreparo(portalId);
  const nota: NotaConferir = { id: crypto.randomUUID(), texto: texto.trim(), por, em: new Date().toISOString(), resolvida_em: null };
  await salvarPreparo(portalId, { notas_conferir: [...(p?.notas_conferir ?? []), nota] });
}
export async function resolverNota(portalId: string, id: string, decisao: string) {
  const p = await buscarPreparo(portalId);
  await salvarPreparo(portalId, { notas_conferir: (p?.notas_conferir ?? []).map((n) => (n.id === id ? { ...n, resolvida_em: new Date().toISOString(), decisao } : n)) });
}

/** Libera o diagnóstico: o guia vai para o Diagnóstico da loja (versão da loja) e fica liberado.
 *  Diagnóstico já liberado nunca é regravado: a Camilla volta para rascunho antes, se quiser trocar. */
export async function liberarGuia(portalId: string) {
  const p = await buscarPreparo(portalId);
  if (!p?.guia) throw new Error("Esta loja ainda não tem o guia.");
  const n = pendentes(p);
  if (n) throw new Error(`Antes de liberar, decida ${n} ${n === 1 ? "ponto" : "pontos"} para conferir.`);
  const { data: atual } = await sb().from("loja_diagnostico").select("status, dados").eq("portal_id", portalId).eq("loja", "").maybeSingle();
  if (atual?.status === "liberada") throw new Error("O Diagnóstico desta loja já está liberado (aprovado). Ele não é regravado: volte para rascunho no Diagnóstico da loja se quiser trocar pelo guia.");
  const dados = { ...((atual?.dados ?? {}) as Record<string, unknown>), guia: p.guia };
  await ok(sb().from("loja_diagnostico").upsert({ portal_id: portalId, loja: "", dados, updated_at: new Date().toISOString() }, { onConflict: "portal_id,loja" }));
  const { data, error } = await sb().from("loja_diagnostico").update({ status: "liberada", liberada_em: new Date().toISOString() }).eq("portal_id", portalId).eq("loja", "").select("status");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para liberar agora. Tente de novo.");
  await fecharParada(portalId, "guia");
}

/** Dias úteis (segunda a sexta) entre uma data e hoje. */
export function diasUteis(desde: string | null | undefined, ate = new Date()) {
  if (!desde) return 0;
  const d = new Date(desde);
  let n = 0;
  while (d < ate) { d.setDate(d.getDate() + 1); if (d <= ate && d.getDay() !== 0 && d.getDay() !== 6) n++; }
  return n;
}
/** A idade de uma parada pronta: mais de 3 dias úteis ganha destaque; mais de 5 quebra o prazo prometido. */
export const idade = (fim: string | null | undefined) => {
  const n = diasUteis(fim);
  return { n, texto: n === 0 ? "pronta hoje" : `pronta há ${n} ${n === 1 ? "dia útil" : "dias úteis"}`, destaque: n > 3, atrasada: n > 5 };
};

// ───── O painel de base (Parte A) ─────

const chamarBase = async (corpo: Record<string, unknown>) => {
  const { data, error } = await sb().functions.invoke("diagnostico-base", { body: corpo });
  if (error) {
    const c = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error((c as { erro?: string } | null)?.erro ?? "Não deu para montar o painel de base agora. Tente de novo.");
  }
  return data;
};
/** O painel calculado agora (e guardado na preparação). */
export const buscarPainelBase = (portalId: string) => chamarBase({ portal_id: portalId }) as Promise<Painel & { em: string; completa_em: string | null }>;
/** Confere pelo conteúdo os arquivos da loja que ainda não foram conferidos (segue sozinho em segundo plano). */
export const conferirArquivosBase = (portalId: string) => chamarBase({ portal_id: portalId, ler: true }) as Promise<{ ok: boolean; faltam: number }>;
export async function arquivosConferidos(portalId: string) {
  const { data } = await sb().from("diagnostico_arquivos").select("*").eq("portal_id", portalId).order("criado_em");
  return (data ?? []) as (ArquivoLido & { resumo: string | null })[];
}
/** A Claudia classifica o que falta: só pedir, não tem (com a alternativa) ou a verificar; e o pedido exato. */
export async function classificarInsumo(portalId: string, insumo: Insumo, x: { acao: Acao | null; alternativa?: string; pedido?: string; nota?: string }, por: string) {
  await ok(sb().from("diagnostico_base").upsert({
    portal_id: portalId, insumo, acao: x.acao,
    estado: x.acao === "nao_tem" ? "nao_tem" : x.acao === "verificar" ? "verificar" : null,
    alternativa: x.alternativa?.trim() || null, pedido: x.pedido?.trim() || null, nota: x.nota?.trim() || null, por, em: new Date().toISOString(),
  }, { onConflict: "portal_id,insumo" }));
}
