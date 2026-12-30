"use client";

// Tudo o que espera a Camilla aprovar para as lojas verem (e as reuniões gravadas para revisar), num lugar só.
// Usado em "Esperando a Camilla" e na Caixa do dia.
import { supabaseBrowser, usuarioDaSessao } from "@/lib/supabase/client";
import { dataCurta, hoje as hojeRecife } from "@/lib/formato";
import { liberarDiagnostico } from "@/lib/diagnostico";
import { liberarGestao, type Area } from "@/lib/gestao";
import { analiseLiberar, extraLiberar } from "@/lib/instagram";
import { nomeMes, responderPlano } from "@/lib/plano-mes";
import { liberarLeituras, semanaDaLeitura } from "@/lib/leitura";
import { salvarHistoria } from "@/lib/historia";
import { acaoPublicar } from "@/lib/acoes-mes";
import { salvarPauta } from "@/lib/pautas";
import { liberarGuia, marcarRevisada, type Conferencia, type NotaConferir, type Parada, type PlanoAgente } from "@/lib/diagnostico-preparo";
import { chavesExcluidas } from "@/lib/excluidas";
import { exibirLoja } from "@/lib/nome-loja";
import { idade } from "@/lib/diagnostico-preparo";
import { idadeUtil, naturezaDe, type Natureza } from "@/lib/liberacoes";

const AREAS: Record<string, string> = { estoque: "Estoque", compras: "Compras", linhas: "Linhas", fornecedores: "Fornecedores", marcas: "Marcas e categorias" };

/** Paradas da preparação do Diagnóstico que são montagem (regra aprovada: só fica na assinatura o que é autoria ou
 *  estratégia da Camilla). Guia da reunião, pesquisa de mercado e nova versão do Diagnóstico no Hub vão para a fila da
 *  Claudia; Raio-X (escolha do gargalo), perguntas, solução e Plano ficam na assinatura. Bloqueio da conferência: sempre Camilla. */
export const PREPARO_MONTAGEM = new Set(["guia", "mercado", "hub"]);
export const PREPARO_DA_CLAUDIA = "Preparação do Diagnóstico (montagem)";
/** A parte da preparação do Diagnóstico que está na fila da Claudia (Liberar). */
export const preparosDaClaudia = (itens: ItemAprovar[]) => itens.filter((i) => i.tipo === PREPARO_DA_CLAUDIA);

export type ItemAprovar = {
  chave: string; portal: string | null; tipo: string; titulo: string; quando: string | null;
  /** Abre no portal da loja (destino) ou numa página da equipe (href). */
  destino?: string; href?: string;
  liberar?: () => Promise<unknown>;
  /** Por que ainda não dá para aprovar (o botão fica apagado e a tela diz o que falta). */
  bloqueio?: string;
  /** O que a confirmação do Aprovar diz (padrão: "A loja passa a ver"). */
  confirma?: string;
  /** Nome curto do tipo na tela Revisar e liberar (padrão: tipo). */
  rotulo?: string;
  /** Nome do botão de ação (padrão: Liberar). */
  acao?: string;
  /** "compromisso": tarefa que a Camilla mesma ficou de fazer (Meus compromissos). Sem isso: revisar e liberar. */
  fila?: "compromisso";
  atrasado?: boolean;
  /** A natureza do item (lib/liberacoes): cada uma tem a sua tela e o seu contador, nunca somados. */
  natureza?: Natureza;
  /** Idade em dias úteis (assinatura): 3 = destaque, 5 = estouro de prazo. */
  idadeN?: number; destaque?: boolean; estouro?: boolean;
};

/** Revisar e liberar da Camilla: SÓ o que espera a assinatura dela (o operacional é da Claudia, a rotina se libera sozinha). */
export const paraRevisar = (itens: ItemAprovar[]) => itens.filter((i) => i.natureza === "assinatura");
/** Decisões que a Claudia passou para a Camilla. */
export const decisoes = (itens: ItemAprovar[]) => itens.filter((i) => i.natureza === "decisao");
/** Combinados em rascunho (fila do Caso 5, contada à parte). */
export const combinadosParaRevisar = (itens: ItemAprovar[]) => itens.filter((i) => i.natureza === "combinado" && i.fila !== "compromisso");
export const meusCompromissos = (itens: ItemAprovar[]) => itens.filter((i) => i.fila === "compromisso");

/** Impressão curta do conteúdo: rascunho refeito ou editado vira outra versão (volta para a lista mesmo se a anterior foi excluída). */
const versao = (x: unknown) => { const t = JSON.stringify(x ?? ""); let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const mesmoTexto = (t: string) => t.trim().toLowerCase();

type LinhaPreparo = {
  portal_id: string; escolha: unknown; updated_at: string; fila: string[] | null;
  agente: { estado?: string; parada?: string; fim?: string; segurada?: number; baixa?: { parada?: string } } | null;
  guia_frase: string | null; plano: PlanoAgente | null; notas_conferir: NotaConferir[] | null;
  g_observado: boolean | null; g_bloqueios: unknown[] | null; g_sem: { valor?: string }[] | null; g_decisoes: Conferencia["decisoes"] | null;
};

export async function buscarParaAprovar(): Promise<{ itens: ItemAprovar[]; ativos: Map<string, string> }> {
  const sb = supabaseBrowser();
  const [portais, diag, gestao, analise, extra, planos, acoes, pautas, historias, leituras, preparo, diagTodos, camp, fora, eu,
    { data: gravadas }, { data: gestaoR }, { data: comb }, { count: nModelos }, { data: dems, error: eDem }] = await Promise.all([
    sb.from("portais").select("id, loja").eq("ativo", true),
    sb.from("loja_diagnostico").select("portal_id, loja, updated_at").eq("status", "rascunho"),
    sb.from("loja_gestao").select("portal_id, area, loja, updated_at").eq("status", "rascunho"),
    sb.from("loja_analise_perfil").select("portal_id, updated_at").eq("status", "rascunho"),
    sb.from("loja_analise_extra").select("id, portal_id, instagram, updated_at").eq("status", "rascunho"),
    sb.from("loja_plano_mes").select("portal_id, mes, enviado_em").eq("status", "enviado"),
    sb.from("acoes").select("id, titulo, created_at, cenario").eq("publicada", false),
    sb.from("pautas").select("id, titulo, semana").eq("liberada", false),
    sb.from("loja_historia").select("id, portal_id, loja, updated_at").eq("narrativa_pronta", true).eq("narrativa_aprovada", false),
    sb.from("loja_leituras").select("id, portal_id, semana, updated_at, pronta, retida, vetada").eq("publicada", false).eq("semana", semanaDaLeitura()),
    sb.from("diagnostico_preparo").select("portal_id, agente, escolha, updated_at, fila, plano, notas_conferir, guia_frase:guia->resumo->>frase, g_observado:conferencia->guia->observado, g_bloqueios:conferencia->guia->bloqueios, g_sem:conferencia->guia->semLastro, g_decisoes:conferencia->guia->decisoes"),
    sb.from("loja_diagnostico").select("portal_id, status, updated_at, liberada_em, guia_frase:dados->guia->resumo->>frase").eq("loja", ""),
    sb.from("loja_campanhas").select("id, portal_id, nome, inicio, updated_at").eq("planejada", true).eq("status", "rascunho"),
    chavesExcluidas(),
    usuarioDaSessao(),
    // Daqui para baixo: reuniões, combinados, modelos e decisões (usados mais adiante; saem juntos para não fazer fila).
    sb.from("reunioes_gravadas").select("id, portal_id, titulo, data, criado_em").in("status", ["rascunho", "sem_loja"]),
    sb.from("loja_reunioes").select("id, portal_id, tipo, data, dados").neq("tipo", "planejamento").gte("data", new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10)),
    sb.from("loja_combinados").select("id, portal_id, texto, prazo, quem, status, created_at, impacta, excecao_camilla").or("status.eq.rascunho,and(status.eq.aberto,quem.eq.camilla)"),
    sb.from("modelos_design").select("id", { count: "exact", head: true }).in("situacao", ["revisar", "nao_reproduzivel"]),
    sb.from("demandas").select("id, portal_id, titulo, prazo, criado_em, sugestao").neq("status", "feita").eq("dono", "camilla"),
  ]);
  if (eDem) throw new Error(eDem.message);
  // O que está no Plano Mensal veio do agente? (a mesma tarefa, em qualquer mês)
  const preparos = (preparo.data ?? []) as unknown as LinhaPreparo[];
  const comPlano = preparos.filter((x) => x.plano?.meses?.length).map((x) => x.portal_id);
  const [{ data: noMensal }, { data: pedidos }] = await Promise.all([
    comPlano.length ? sb.from("plano_mensal_itens").select("portal_id, texto").in("portal_id", comPlano).limit(5000) : { data: [] },
    eu ? sb.from("equipe_lembretes").select("id, portal_id, texto, quando, criado_por, created_at").eq("responsavel", eu.id).eq("feito", false).like("texto", "Da %") : { data: [] },
  ]);
  const mensal = new Map<string, Set<string>>();
  ((noMensal ?? []) as { portal_id: string; texto: string }[]).forEach((i) => mensal.set(i.portal_id, (mensal.get(i.portal_id) ?? new Set()).add(mesmoTexto(i.texto))));
  // O que o agente do Diagnóstico deixou pronto e espera a decisão da Camilla (antes de virar Diagnóstico da loja).
  const diagDe = new Map((diagTodos.data ?? []).map((d) => [d.portal_id as string, d as unknown as { status: string; updated_at: string; liberada_em: string | null; guia_frase: string | null }]));
  const ETAPA: Record<string, string> = { raiox: "Raio-X pronto: escolher o gargalo e a alavanca", mercado: "Pesquisa de concorrentes e mercado pronta", perguntas: "Perguntas do gargalo prontas para revisar (feitas ao vivo na reunião)", solucao: "Solução, roteiro e PDF prontos para revisar", hub: "Nova versão do Diagnóstico pronta para comparar e aplicar", plano: "Plano de Ação pronto para revisar e aplicar", guia: "Guia da reunião pronto para revisar e liberar" };
  const doAgente = preparos.flatMap((x) => {
    const a = x.agente ?? {};
    // Bloqueada pela conferência (contaminação, repetição ou conta errada): pede a Camilla, não fica "pronta".
    if (a.estado === "bloqueado" && a.parada) return [{ portal_id: x.portal_id as string, parada: a.parada, quando: a.fim ?? (x.updated_at as string), liberado: false, bloqueado: true, segurada: 0 }];
    // O guia e o Plano têm item próprio (guiaEPlano): continuam na lista mesmo quando o agente já passou para outra parada.
    if (a.estado !== "pronto" || !a.parada || !ETAPA[a.parada] || a.parada === "guia" || a.parada === "plano") return [];
    // No meio do "Montar tudo": a parada só espera alguém se estiver segurada por número sem fonte.
    if (x.fila?.length && !a.segurada) return [];
    if (a.parada === "raiox" && x.escolha) return [];
    const d = diagDe.get(x.portal_id as string);
    // A versão do Hub já aplicada (o Diagnóstico foi salvo depois dela) não aparece de novo.
    if (a.parada === "hub" && d && a.fim && Date.parse(d.updated_at) > Date.parse(a.fim)) return [];
    return [{ portal_id: x.portal_id as string, parada: a.parada, quando: a.fim ?? (x.updated_at as string), liberado: d?.status === "liberada", bloqueado: false, segurada: a.segurada ?? 0 }];
  });
  const ativos = new Map((portais.data ?? []).map((p) => [p.id as string, p.loja as string]));
  const daLoja = (id: string) => ativos.has(id);
  // O guia (vira o Diagnóstico da loja) e o Plano de Ação (vai para o Plano Mensal): pendentes até serem aprovados ou excluídos.
  const comGuia = new Set<string>();
  const guiaEPlano: ItemAprovar[] = preparos.filter((x) => daLoja(x.portal_id)).flatMap((x) => {
    const a = x.agente ?? {}, d = diagDe.get(x.portal_id), lista: ItemAprovar[] = [];
    const parado = (p: Parada) => (a.estado === "trabalhando" && a.parada === p) || (a.estado === "dispensado" && a.baixa?.parada === p) || (a.estado === "bloqueado" && a.parada === p);
    const quando = (p: Parada) => (a.parada === p ? a.fim : null) ?? x.updated_at;
    const pagina = `/empresa/minha-central/diagnostico?p=${x.portal_id}`;
    // Já no ar: o mesmo guia está liberado, ou o Diagnóstico foi aprovado depois de o guia ficar pronto.
    const noAr = d?.status === "liberada" && (d.guia_frase === x.guia_frase || (a.parada === "guia" && !!a.fim && !!d.liberada_em && Date.parse(d.liberada_em) > Date.parse(a.fim)));
    if (x.guia_frase && !noAr && !parado("guia")) {
      comGuia.add(x.portal_id);
      const n = (x.g_observado ? 0 : (x.g_sem ?? []).filter((m) => !x.g_decisoes?.[m.valor ?? ""]).length + (x.g_bloqueios?.length ?? 0)) + (x.notas_conferir ?? []).filter((k) => !k.resolvida_em).length;
      const bloqueio = d?.status === "liberada" ? `a loja já vê o Diagnóstico aprovado${d.liberada_em ? ` em ${dataCurta(d.liberada_em)}` : ""}. Se este guia não vai ser usado, exclua; para trocar, volte antes o atual para rascunho no Diagnóstico da loja`
        : n ? `decidir ${n} ${n === 1 ? "ponto" : "pontos"} do guia (número sem fonte ou nota da equipe)` : undefined;
      lista.push({
        chave: `guia:${x.portal_id}:${versao(x.guia_frase)}`, portal: x.portal_id, tipo: PREPARO_DA_CLAUDIA, rotulo: "Diagnóstico", titulo: "Guia da reunião (vira o Diagnóstico da loja)",
        quando: quando("guia"), atrasado: idade(quando("guia")).atrasada, href: `${pagina}#guia`, bloqueio, liberar: bloqueio ? undefined : () => liberarGuia(x.portal_id),
      });
    }
    const tarefas = (x.plano?.meses ?? []).flatMap((m) => m.tarefas).map(mesmoTexto).filter(Boolean);
    const ja = tarefas.filter((t) => mensal.get(x.portal_id)?.has(t)).length;
    // Aplicado = chegou ao Plano Mensal. Plano aplicado só no Plano de Ação antigo (que a loja não abre mais) continua pendente.
    if (tarefas.length && !x.plano!.aplicado_em && ja < tarefas.length / 2 && !parado("plano")) lista.push({
      chave: `plano:${x.portal_id}:${versao(x.plano!.meses)}`, portal: x.portal_id, tipo: "Preparação do Diagnóstico", rotulo: "Plano de Ação",
      titulo: `Plano de Ação · ${x.plano!.meses.length} ${x.plano!.meses.length === 1 ? "mês" : "meses"}, ${tarefas.length} tarefas`,
      quando: quando("plano"), atrasado: idade(quando("plano")).atrasada, href: `${pagina}#plano`,
    });
    return lista;
  });
  const itens: ItemAprovar[] = [
    ...guiaEPlano,
    ...doAgente.filter((x) => daLoja(x.portal_id)).map((x) => ({
      chave: `ag:${x.portal_id}:${x.parada}:${versao(x.quando)}`, portal: x.portal_id, tipo: !x.bloqueado && PREPARO_MONTAGEM.has(x.parada) ? PREPARO_DA_CLAUDIA : "Preparação do Diagnóstico",
      titulo: x.bloqueado
        ? `${ETAPA[x.parada] ?? x.parada}: a conferência bloqueou a parada (veja o motivo)`
        : ETAPA[x.parada] + (x.parada === "hub" && x.liberado ? " (o Diagnóstico atual está liberado: volte para rascunho antes de aplicar)" : "")
          + (x.segurada ? ` · ${x.segurada} ${x.segurada === 1 ? "número sem fonte" : "números sem fonte"} para decidir` : "")
          + ` · ${idade(x.quando).texto}`,
      // Mais de 5 dias úteis pronta sem decisão: quebra do prazo prometido à loja (vai para o topo do Meu dia).
      atrasado: x.bloqueado || idade(x.quando).atrasada,
      quando: x.quando, href: `/empresa/minha-central/diagnostico?p=${x.portal_id}#${x.parada}`, rotulo: "Preparação",
      ...(x.bloqueado ? { bloqueio: "a conferência bloqueou: abra para ver o motivo e pedir de novo" }
        : x.segurada ? { bloqueio: `decidir ${x.segurada} ${x.segurada === 1 ? "número sem fonte" : "números sem fonte"}` }
        : x.parada === "raiox" ? { bloqueio: "escolher o gargalo e a alavanca" }
        : x.parada === "hub" || x.parada === "mercado" ? { bloqueio: "abrir e aplicar no Diagnóstico da loja" }
        : { liberar: () => marcarRevisada(x.portal_id, x.parada as Parada), acao: "Aprovar", confirma: "Este material é só seu, para a reunião: nada vai para a loja. Ele sai das pendências." }),
    })),
    // Campanha que a loja montou no Planejador: a Camilla revisa e libera (vira a Sua campanha).
    ...((camp.data ?? []) as { id: string; portal_id: string; nome: string; inicio: string; updated_at: string }[]).filter((x) => daLoja(x.portal_id)).map((x) => ({
      chave: `cp${x.id}`, portal: x.portal_id, tipo: "Campanha planejada pela loja", titulo: `${x.nome} (Dia D ${dataCurta(x.inicio)})`,
      quando: x.updated_at, destino: `/campanha/planejar?id=${x.id}`,
      liberar: async () => { const { error } = await sb.from("loja_campanhas").update({ status: "liberada", aprovada_em: new Date().toISOString().slice(0, 10) }).eq("id", x.id); if (error) throw new Error(error.message); },
    })),
    ...(diag.data ?? []).filter((d) => daLoja(d.portal_id) && !(d.loja === "" && comGuia.has(d.portal_id))).map((d) => ({
      chave: `d${d.portal_id}${d.loja}`, portal: d.portal_id, tipo: "Diagnóstico", titulo: d.loja ? `Diagnóstico · ${exibirLoja(d.loja)}` : "Diagnóstico",
      quando: d.updated_at, destino: "/painel", liberar: () => liberarDiagnostico(d.portal_id, d.loja, true),
    })),
    ...(gestao.data ?? []).filter((g) => daLoja(g.portal_id)).map((g) => ({
      chave: `g${g.portal_id}${g.area}${g.loja}`, portal: g.portal_id, tipo: "Gestão estratégica", titulo: `${AREAS[g.area] ?? g.area}${g.loja ? ` · ${exibirLoja(g.loja)}` : ""}`,
      quando: g.updated_at, destino: "/estoque", liberar: () => liberarGestao(g.portal_id, g.area as Area, g.loja, true),
    })),
    ...(analise.data ?? []).filter((a) => daLoja(a.portal_id)).map((a) => ({
      chave: `a${a.portal_id}`, portal: a.portal_id, tipo: "Análise do Instagram", titulo: "Análise do perfil",
      quando: a.updated_at, href: `/equipe/analise?p=${a.portal_id}`, liberar: () => analiseLiberar(a.portal_id, true),
    })),
    ...(extra.data ?? []).filter((x) => daLoja(x.portal_id)).map((x) => ({
      chave: `x${x.id}`, portal: x.portal_id, tipo: "Análise do Instagram", titulo: `Análise · ${x.instagram}`,
      quando: x.updated_at, href: `/equipe/analise?p=${x.portal_id}&x=${x.id}`, liberar: () => extraLiberar(x.id, true),
    })),
    ...(planos.data ?? []).filter((p) => daLoja(p.portal_id)).map((p) => ({
      chave: `p${p.portal_id}${p.mes}`, portal: p.portal_id, tipo: "Plano do mês", titulo: `Plano de ${nomeMes(p.mes)}`,
      quando: p.enviado_em, href: "/equipe/planos", liberar: () => responderPlano(p.portal_id, p.mes, "ok", ""), confirma: "A loja vê o plano dela como aprovado.",
    })),
    ...(historias.data ?? []).filter((h) => h.portal_id && daLoja(h.portal_id)).map((h) => ({
      chave: `h${h.id}`, portal: h.portal_id as string, tipo: "Nossa história", titulo: `Storytelling · ${exibirLoja(h.loja)}`,
      quando: h.updated_at as string, href: "/empresa/historias", liberar: () => salvarHistoria(h.id as string, { narrativa_aprovada: true, narrativa_pronta: false, liberado: true }),
    })),
    // Leitura: a encaminhada para a Camilla e a retida pela conferência. As outras saem sozinhas na segunda.
    ...(leituras.data ?? []).filter((x) => daLoja(x.portal_id) && !x.vetada && (x.pronta || x.retida)).map((x) => ({
      chave: `l${x.portal_id}${x.semana}`, portal: x.portal_id as string, tipo: "Leitura da semana", titulo: `Leitura da semana de ${dataCurta(x.semana as string)}`,
      quando: x.updated_at as string, href: `/equipe/leituras?loja=${x.portal_id}`,
      ...(x.retida ? { bloqueio: `retida pela conferência: ${x.retida}` } : { liberar: async () => { if (!(await liberarLeituras([x.id as string]))) throw new Error("Não liberou: nada mudou no banco."); } }),
    })),
    // Modelo de campanha (cenário) não se publica: as lojas recebem a campanha pronta.
    ...(acoes.data ?? []).filter((a) => !a.cenario).map((a) => ({
      chave: `c${a.id}`, portal: null, tipo: "Ação do Mês", titulo: a.titulo as string, quando: a.created_at as string, href: `/equipe/acao?id=${a.id}`, liberar: () => acaoPublicar(a.id as string, true),
    })),
    ...(pautas.data ?? []).map((p) => ({
      chave: `t${p.id}`, portal: null, tipo: "Pauta quente", titulo: `${p.titulo} (semana ${dataCurta(p.semana as string)})`, quando: p.semana as string, href: "/conteudo/pautas", liberar: () => salvarPauta({ id: p.id as string, semana: p.semana as string, liberada: true }),
    })),
  ];
  // As reuniões que o agente do Tactiq deixou em rascunho esperam a revisão da Camilla.
  (gravadas ?? []).forEach((g) => itens.push({
    chave: `rg${g.id}`, portal: g.portal_id && daLoja(g.portal_id as string) ? (g.portal_id as string) : null, tipo: "Reunião gravada", titulo: `${g.titulo ?? "Reunião"}${g.data ? ` (${dataCurta(g.data as string)})` : ""}`,
    quando: (g.criado_em as string) ?? null, href: "/equipe/reunioes-revisar",
  }));
  // Reuniões de gestão que esperam a validação da Camilla.
  ((gestaoR ?? []) as { id: string; portal_id: string; tipo: string; data: string; dados: { validado?: boolean; loja?: string; semana?: string } }[])
    .filter((r) => !r.dados?.validado && daLoja(r.portal_id) && ["analise_semana", "feedback_time", "mensal", "analise"].includes(r.tipo))
    .forEach((r) => itens.push({
      chave: `rgest${r.id}`, portal: r.portal_id, tipo: "Reunião de gestão", quando: r.data,
      titulo: `${({ analise_semana: "Análise da semana", feedback_time: "Feedback do time", mensal: "Reunião do mês", analise: "Análise do mês" } as Record<string, string>)[r.tipo] ?? r.tipo}${r.dados?.loja ? ` · ${r.dados.loja}` : ""} (${dataCurta(r.data)})`,
      destino: "/consultoria/reunioes", acao: "Validar",
      liberar: async () => { const { error } = await sb.from("loja_reunioes").update({ dados: { ...r.dados, validado: true } }).eq("id", r.id); if (error) throw new Error(error.message); },
    }));
  // Combinados: os que esperam revisão (rascunho, por loja) e o que a Camilla mesma ficou de fazer.
  const cs = (comb ?? []) as { id: string; portal_id: string; texto: string; prazo: string | null; quem: string; status: string; created_at: string; impacta: boolean | null; excecao_camilla: boolean }[];
  const rasc = new Map<string, typeof cs>();
  cs.filter((c) => c.status === "rascunho" && daLoja(c.portal_id)).forEach((c) => rasc.set(c.portal_id, [...(rasc.get(c.portal_id) ?? []), c]));
  rasc.forEach((lista, pid) => itens.push({
    chave: `cbr${pid}`, portal: pid, tipo: "Combinados para revisar", titulo: `${lista.length} ${lista.length === 1 ? "combinado" : "combinados"} em rascunho: liberar ou excluir na ficha da loja`,
    quando: lista[0].created_at, href: `/equipe/loja?id=${pid}`, acao: "Liberar os prontos",
    // Só libera o que já tem dono executável e "impacta" respondido; o resto continua aqui até ser respondido na ficha.
    liberar: async () => {
      const prontos = lista.filter((c) => !(c.quem === "loja" && c.impacta == null) && !(c.quem === "camilla" && !c.excecao_camilla));
      if (!prontos.length) throw new Error("Nenhum está pronto: responda na ficha se cada um impacta o resultado (e quem faz) antes de liberar.");
      const { data, error } = await sb.from("loja_combinados").update({ status: "aberto" }).in("id", prontos.map((c) => c.id)).select("id, status");
      if (error) throw new Error(error.message);
      const ok = (data ?? []).filter((c) => c.status === "aberto").length;
      if (ok < lista.length) throw new Error(`${ok} liberado${ok === 1 ? "" : "s"}. ${lista.length - ok} continua${lista.length - ok === 1 ? "" : "m"} em rascunho: falta responder na ficha se impacta o resultado ou quem faz.`);
    },
  }));
  cs.filter((c) => c.status === "aberto" && c.quem === "camilla" && daLoja(c.portal_id)).forEach((c) => itens.push({
    chave: `cbc${c.id}`, portal: c.portal_id, tipo: "Meu compromisso", fila: "compromisso", atrasado: !!c.prazo && c.prazo < hojeRecife(),
    titulo: `${c.texto}${c.prazo ? ` (até ${dataCurta(c.prazo)}${c.prazo < hojeRecife() ? ", atrasado" : ""})` : ""}`,
    quando: c.prazo ?? c.created_at, href: `/equipe/loja?id=${c.portal_id}`, acao: "Feito",
    liberar: async () => { const { data, error } = await sb.from("loja_combinados").update({ status: "feito", feito_em: new Date().toISOString() }).eq("id", c.id).select("id"); if (error) throw new Error(error.message); if (!data?.length) throw new Error("Não salvou: nada mudou no banco."); },
  }));
  // Modelos do Montador convertidos pelo agente: esperam a revisão lado a lado (original × modelo montado).
  if (nModelos) itens.push({ chave: "modelos-revisar", portal: null, tipo: "Modelos para revisar", titulo: `${nModelos} ${nModelos === 1 ? "modelo do Montador" : "modelos do Montador"} para comparar com o original e aprovar`, quando: null, href: "/equipe/modelos", acao: undefined });
  // O que a CS passou para a Camilla ("Passar para a Camilla" no Meu dia).
  if (eu) {
    ((pedidos ?? []) as { id: string; portal_id: string | null; texto: string; created_at: string }[]).forEach((p) => itens.push({
      chave: `pc${p.id}`, portal: p.portal_id && daLoja(p.portal_id) ? p.portal_id : null, tipo: "Pedido da CS", titulo: p.texto, quando: p.created_at,
      href: p.portal_id ? `/equipe/loja?id=${p.portal_id}&aba=conversas` : undefined, acao: "Resolvido",
      liberar: async () => { const { error } = await sb.from("equipe_lembretes").update({ feito: true }).eq("id", p.id); if (error) throw new Error(error.message); },
    }));
  }
  // Decisões de verdade: as solicitações (tabela demandas) com a Camilla como dona, ainda abertas.
  // As tarefas da Claudia (informação, conteúdo, suporte, acesso) ficam nas Solicitações dela, não aqui.
  // Mesmo critério do atalho "Decisões" (dono Camilla; o lote "sugerido encerrar" não conta), para os números baterem.
  ((dems ?? []) as { id: string; portal_id: string | null; titulo: string; prazo: string | null; criado_em: string; sugestao: { encerrar?: boolean } | null }[]).filter((d) => !d.sugestao?.encerrar).forEach((d) => itens.push({
    chave: `dem${d.id}`, portal: d.portal_id && daLoja(d.portal_id) ? d.portal_id : null, tipo: "Decisão",
    titulo: d.titulo, quando: d.criado_em,
    atrasado: !!d.prazo && d.prazo < hojeRecife(), href: `/empresa/solicitacoes?id=${d.id}`,
  }));
  // Cada item ganha a natureza dele e, na assinatura, a idade (3 dias úteis = destaque; 5 = estouro, topo do Meu dia).
  const comNatureza = itens.filter((i) => !fora.has(i.chave)).map((i) => {
    const natureza: Natureza = i.fila === "compromisso" ? "combinado" : naturezaDe(i.tipo);
    if (natureza !== "assinatura" || !i.quando) return { ...i, natureza };
    const id = idadeUtil(i.quando);
    return { ...i, natureza, idadeN: id.n, destaque: id.destaque, estouro: id.estouro || !!i.atrasado };
  });
  return { itens: comNatureza, ativos };
}
