"use client";

// A leitura da semana (padrão novo, 18/12/2026): no domingo o Hub confere o caixa de cada loja. Caixa completo: o agente monta a Leitura
// e a conferência compara o texto com os dados (divergência = retida, com o motivo). Sem caixa: o AVISO entra no lugar da Leitura.
// Segunda de manhã a Camilla vê tudo no Resumo da semana, veta ou edita, e libera (ou publica sozinha, com a janela automática ligada).
// Cada publicação e cada veto guardam o par rascunho → versão final para o agente aprender.
import { diaDeLoja, feriadoNacional } from "@/lib/feriados";
import { lojaFechada, type EscalaMes } from "@/lib/escala";
import { fimDoMes, problemasDoCaixa, type Caixa } from "@/lib/caixa";
import { hoje } from "@/lib/formato";
import { diasComArquivoDoCaixa } from "@/lib/rotina";
import { buscarPlano, metaDoPlano, vendaDoMes } from "@/lib/plano-mes";
import { execucaoDasAcoes, janelaDaSemana, type Execucao, type ItemMes } from "@/lib/plano-mensal";
import { supabaseBrowser } from "@/lib/supabase/client";
import { exibirLoja } from "@/lib/nome-loja";

export type Acao = { t: string; feita: boolean };
export type Missao = { foco: string; criterio: string; mensagem: string; meta: number };
export type Rascunho = { texto: string; acoes: string[]; para_camilla?: string; agente?: boolean; missao?: Missao | null; perguntas?: string[]; relatorios?: string[]; numeros?: { hoje?: string } };

/** O último dia de caixa que o texto da Leitura usa ("até ontem" do dia em que o rascunho foi montado). O cabeçalho
 *  "Vendeu no mês" corta no mesmo dia, para o número do cabeçalho e o do texto serem o mesmo. */
export const corteDaLeitura = (l: Leitura | null | undefined) => {
  const h = l?.rascunho?.numeros?.hoje;
  return h && /^\d{4}-\d{2}-\d{2}$/.test(h) ? somaDias(h, -1) : undefined;
};
export type Pergunta = { p: string; r: string };
export type Leitura = {
  id: string; portal_id: string; semana: string; texto: string; acoes: Acao[]; autor_nome: string; updated_at: string;
  rascunho: Rascunho | null; publicada: boolean; publicada_em: string | null;
  /** A equipe revisou e encaminhou para a Camilla publicar. */
  pronta?: boolean;
  /** aviso = a Leitura não foi feita por falta de caixa; falta = o que faltou. */
  tipo?: "leitura" | "aviso"; falta?: string[] | null;
  perguntas?: Pergunta[];
  /** Motivo da exceção (conferência): retida não publica. */
  retida?: string | null;
  publicar_em?: string | null; vetada?: boolean; vetada_motivo?: string | null;
};

/** A segunda-feira da semana de uma data (fuso de Recife). */
export function semanaDe(data = hoje()) {
  const d = new Date(`${data}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const somaDias = (data: string, n: number) => { const d = new Date(`${data}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
/** A semana da Leitura que a equipe revisa: a desta segunda; no domingo, já a da segunda seguinte
 *  (o rascunho é gerado no domingo e sai na segunda de manhã). */
export const semanaDaLeitura = () => semanaDe(somaDias(hoje(), 1));

const sb = () => supabaseBrowser();

/** Para a loja: a leitura publicada desta semana ou, se ainda não tem, a da semana passada.
 *  Para a equipe: também a desta semana em rascunho. */
export async function buscarLeitura(portalId: string, equipe: boolean) {
  const esta = equipe ? semanaDaLeitura() : semanaDe();
  const { data, error } = await sb().from("loja_leituras").select("*").eq("portal_id", portalId).gte("semana", somaDias(esta, -7)).order("semana", { ascending: false });
  // Falha de carga nunca vira "sem Leitura": a página mostra o erro com "Tentar de novo".
  if (error) throw new Error(`Não deu para carregar a Leitura: ${error.message}`);
  const todas = (data ?? []) as Leitura[];
  const publicada = todas.find((l) => l.publicada) ?? null;
  const dessaSemana = todas.find((l) => l.semana === esta) ?? null;
  return { leitura: publicada, publicadaNestaSemana: publicada?.semana === esta, rascunho: equipe && dessaSemana && !dessaSemana.publicada ? dessaSemana : null };
}

/** As Leituras publicadas das semanas anteriores (a loja vê recolhidas, no Histórico). */
export async function buscarLeiturasAnteriores(portalId: string, limite = 8) {
  const { data, error } = await sb().from("loja_leituras").select("*").eq("portal_id", portalId).eq("publicada", true).lt("semana", somaDias(semanaDe(), -7)).order("semana", { ascending: false }).limit(limite);
  if (error) throw new Error(`Não deu para carregar as Leituras anteriores: ${error.message}`);
  return (data ?? []) as Leitura[];
}

/** Publica para a loja e guarda o exemplo (o que o Hub sugeriu → o que a Camilla publicou). */
export async function publicarLeitura(portalId: string, texto: string, acoes: Acao[], autor: string, rascunho: Rascunho | null) {
  const semana = semanaDaLeitura();
  const { error } = await sb().from("loja_leituras").upsert(
    { portal_id: portalId, semana, texto: texto.trim(), acoes, autor_nome: autor, publicada: true, pronta: false, publicada_em: new Date().toISOString(), updated_at: new Date().toISOString() },
    { onConflict: "portal_id,semana" });
  if (error) throw new Error(error.message);
  if (rascunho) {
    await sb().from("leitura_exemplos").insert({ portal_id: portalId, semana, rascunho, final: { texto: texto.trim(), acoes: acoes.map((a) => a.t) } });
  }
}
/** A equipe revisou: encaminha para a Camilla publicar (fica em rascunho para a loja). */
export async function encaminharLeitura(portalId: string, texto: string, acoes: Acao[], autor: string, pronta = true) {
  const { error } = await sb().from("loja_leituras").upsert(
    { portal_id: portalId, semana: semanaDaLeitura(), texto: texto.trim(), acoes, autor_nome: autor, pronta, publicada: false, updated_at: new Date().toISOString() },
    { onConflict: "portal_id,semana" });
  if (error) throw new Error(error.message);
}
/** Recolher: a Leitura sai do Início da loja e volta para rascunho; o texto fica guardado (nada se apaga). */
export async function despublicar(id: string) {
  const { data, error } = await sb().from("loja_leituras").update({ publicada: false }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para recolher: nada mudou no banco.");
}
export async function excluirLeitura(id: string) {
  const { error } = await sb().from("loja_leituras").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
/** A loja responde uma pergunta de fechamento (a próxima Leitura abre por elas). */
export async function responderPergunta(id: string, idx: number, resposta: string) {
  const { error } = await sb().rpc("leitura_responder", { p_id: id, p_idx: idx, p_resposta: resposta });
  if (error) throw new Error(error.message);
}
/** A Camilla veta: a Leitura não sai, e o veto vira aprendizado do agente. */
export async function vetarLeitura(id: string, motivo: string) {
  const { error } = await sb().rpc("leitura_vetar", { p_id: id, motivo });
  if (error) throw new Error(error.message);
}
export async function desfazerVeto(id: string) {
  const { data, error } = await sb().from("loja_leituras").update({ vetada: false, vetada_motivo: null }).eq("id", id).eq("publicada", false).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para desfazer o veto (a Leitura já foi publicada?).");
}
/** A Camilla libera de uma vez as Leituras e avisos sem exceção (retidas e vetadas nunca saem por aqui). */
export async function liberarLeituras(ids: string[]) {
  const { data, error } = await sb().rpc("leitura_publicar", { ids });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

export async function marcarAcao(id: string, idx: number, feita: boolean) {
  const { error } = await sb().rpc("leitura_marcar", { p_id: id, p_idx: idx, p_feita: feita });
  if (error) throw new Error(error.message);
}

/** Pede o rascunho ao agente (uma loja ou todas). */
export async function montarRascunho(alvo: { portal_id: string } | { todas: true }) {
  const { data, error } = await sb().functions.invoke("leitura-rascunho", { body: alvo });
  if (error) throw new Error("Não deu para montar o rascunho agora. Tente de novo em instantes.");
  if ((data as { erro?: string })?.erro) throw new Error((data as { erro: string }).erro);
  return data as { ok?: boolean; agente?: boolean; lojas?: number };
}

/** Os números para a equipe ler antes de escrever: a semana no caixa, o mês pela fonte única (venda_do_mes) e a meta do
 *  Plano do mês. loja: a loja marcada (vazio = a empresa). Portal com mais de uma loja: vem também cada loja separada. */
export async function numerosDaLoja(portalId: string, semana = semanaDaLeitura(), loja = "", ateDia?: string): Promise<NumerosLeitura> {
  // ateDia: o corte do texto da Leitura (corteDaLeitura). Com caixa, o mês soma o caixa até esse dia, como o texto.
  const mes = (ateDia ?? hoje()).slice(0, 7);
  const passada = somaDias(semana, -7);
  const [{ data: caixa }, plano, { data: p }, informados] = await Promise.all([
    sb().from("loja_caixa").select("dia, faturamento, loja").eq("portal_id", portalId).gte("dia", [passada, `${mes}-01`].sort()[0]).lte("dia", fimDoMes(mes)),
    buscarPlano(portalId, mes).catch(() => null),
    sb().from("portais").select("lojas").eq("id", portalId).maybeSingle(),
    // Sem caixa lançado: os números da semana que a loja mandou (declarado; não têm loja).
    buscarNumerosSemana(portalId, passada),
  ]);
  const linhas = (caixa ?? []) as { dia: string; faturamento: number; loja: string | null }[];
  const daLoja = async (l: string) => {
    const dela = linhas.filter((c) => !l || c.loja === l);
    const soma = (f: (d: string) => boolean) => dela.filter((c) => f(c.dia)).reduce((s, c) => s + Number(c.faturamento), 0);
    const venda = await vendaDoMes(portalId, mes, l).catch(() => null);
    const semanaCaixa = soma((d) => d >= passada && d < semana);
    return {
      loja: l,
      semanaPassada: semanaCaixa || (!l ? Number(informados?.faturamento ?? 0) : 0),
      noMes: ateDia && venda?.origem === "caixa" ? Math.round(soma((d) => d >= `${mes}-01` && d <= ateDia) * 100) / 100 : venda?.valor ?? 0,
      noMesAte: ateDia && venda?.origem === "caixa" ? ateDia : null,
      origem: venda && venda.origem !== "caixa" ? venda.fonte : null,
      diasLancados: new Set(dela.filter((c) => c.dia >= passada && c.dia < semana).map((c) => c.dia)).size,
      meta: plano ? metaDoPlano(plano.dados, l || undefined) : null,
    };
  };
  const lojas = ((p?.lojas ?? []) as string[]);
  const principal = await daLoja(loja);
  // As ações da semana do Plano do mês que valem para esta Leitura (semana passada e esta), com a execução dos posts.
  const ate = somaDias(semana, 6);
  const { data: itens } = await sb().from("plano_mensal_itens").select("id, mes, ordem, texto, prazo, status, loja").eq("portal_id", portalId).eq("origem", "semana")
    .in("mes", [...new Set([passada.slice(0, 7), ate.slice(0, 7)])]);
  // A semana da ação (janelaDaSemana) cruza a semana passada ou esta.
  const acs = ((itens ?? []) as (ItemMes & { prazo: string })[]).filter((i) => (!loja || !i.loja || i.loja === loja) && (() => { const j = janelaDaSemana(i); return j.de <= ate && j.ate >= passada; })());
  const ex = await execucaoDasAcoes(acs.map((i) => i.id)).catch(() => ({} as Record<string, Execucao>));
  return { ...principal, informados: !loja && !linhas.some((c) => c.dia >= passada && c.dia < semana) ? informados : null,
    porLoja: !loja && lojas.length > 1 ? await Promise.all(lojas.map(daLoja)) : [],
    acoes: acs.map((i) => ({ texto: i.texto, prazo: i.prazo, feito: i.status === "feito", publicados: ex[i.id]?.publicados ?? 0, total: ex[i.id]?.total ?? 0 })) };
}
type NumerosDeUmaLoja = { loja: string; semanaPassada: number; noMes: number; noMesAte?: string | null; origem: string | null; diasLancados: number; meta: number | null };
export type NumerosLeitura = NumerosDeUmaLoja & { informados: NumerosSemana | null; porLoja: NumerosDeUmaLoja[];
  /** Ações da semana do Plano do mês com a execução: publicado = feito (a mesma conta do Plano do mês). */
  acoes: { texto: string; prazo: string; feito: boolean; publicados: number; total: number }[] };

// ───── Números da semana (loja que não lança o caixa no Hub) ─────

export type NumerosSemana = { portal_id: string; semana: string; faturamento: number; vendas: number; pecas: number; obs: string };
/** A semana que a loja informa: a passada (segunda). */
export const semanaPassada = () => somaDias(semanaDe(), -7);

export async function buscarNumerosSemana(portalId: string, semana = semanaPassada()) {
  const { data } = await sb().from("loja_numeros_semana").select("*").eq("portal_id", portalId).eq("semana", semana).maybeSingle();
  return (data as NumerosSemana | null) ?? null;
}
export async function salvarNumerosSemana(n: NumerosSemana) {
  const { error } = await sb().from("loja_numeros_semana").upsert({ ...n, updated_at: new Date().toISOString() }, { onConflict: "portal_id,semana" });
  if (error) throw new Error(error.message);
}

/** Dias da semana atual (segunda a sábado) com e sem caixa lançado. */
export async function caixaDaSemana(portalId: string, semana = semanaDe(), loja = "") {
  let qc = sb().from("loja_caixa").select("dia, loja, faturamento, vendas, pecas, pagamentos, vendedoras, origem, justificativa").eq("portal_id", portalId).gte("dia", semana);
  if (loja) qc = qc.eq("loja", loja);
  const [{ data }, { count }] = await Promise.all([
    qc,
    sb().from("loja_equipe").select("id", { count: "exact", head: true }).eq("portal_id", portalId).eq("ativo", true),
  ]);
  const { data: pt } = await sb().from("portais").select("regras_caixa").eq("id", portalId).maybeSingle();
  // Dias em que a loja fica fechada, marcados na Escala do mês do mural (ex.: fecha às segundas): não contam como caixa faltando.
  const { data: murais } = await sb().from("loja_mural").select("dados").eq("portal_id", portalId);
  const fechadaNoDia = (d: string) => (murais ?? []).some((mu) => { const e = (mu.dados as { escala?: Record<string, EscalaMes> } | null)?.escala?.[d.slice(0, 7)]; return !!e && new Date(`${d}T12:00:00Z`).getUTCDay() !== 0 && lojaFechada(e, new Date(`${d}T12:00:00Z`).getUTCDay()); });
  const lancados = new Set((data ?? []).map((c) => c.dia as string));
  // O que falta ou não bate em cada dia lançado (com o nome da loja, no portal com mais de uma).
  const problemas = new Map<string, string[]>();
  for (const c of (data ?? []) as (Pick<Caixa, "dia" | "loja" | "faturamento" | "vendas" | "pecas" | "pagamentos" | "vendedoras"> & { origem: string | null; justificativa: string | null })[]) {
    const p = problemasDoCaixa(c, (count ?? 0) > 0, !!pt?.regras_caixa).map((x) => (c.loja ? `${exibirLoja(c.loja)}: ${x}` : x));
    if (p.length) problemas.set(c.dia, [...(problemas.get(c.dia) ?? []), ...p]);
  }
  const h = hoje();
  // Dia só com os arquivos do caixa enviados NÃO conta como lançado: fica "arquivo enviado, aguardando lançar"
  // até o Hub ler o arquivo e gravar o dia (com data, hora e quem lançou). Assim nada vira "Feito" sem número.
  const semNumero = [0, 1, 2, 3, 4, 5].map((i) => somaDias(semana, i)).filter((d) => d <= h && !lancados.has(d) && diaDeLoja(d) && !fechadaNoDia(d));
  const comArquivo = await diasComArquivoDoCaixa(portalId, semNumero, loja).catch(() => new Set<string>());
  return [0, 1, 2, 3, 4, 5].map((i) => { const d = somaDias(semana, i); return { dia: d, lancado: lancados.has(d), soArquivo: !lancados.has(d) && comArquivo.has(d), passou: d < h, hoje: d === h, problemas: problemas.get(d) ?? [], feriado: feriadoNacional(d) ?? (fechadaNoDia(d) ? "Loja fechada" : null) }; });
}
