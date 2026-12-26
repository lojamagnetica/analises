"use client";

// Campanhas-modelo com cenário: o calendário dia a dia do modelo (acao_dias), a campanha da loja criada a partir dele
// (em rascunho, para a Claudia conferir e liberar) e o registro do cenário numa campanha que já está no ar.
// Os posts e as conferências de segunda nascem na loja quando a campanha é liberada (gatilho no banco, migração 0361).
import { supabaseBrowser } from "@/lib/supabase/client";
import { exibirLoja } from "@/lib/nome-loja";
import type { Acao, Etapa, Material } from "@/lib/acoes-mes";
import { conflitos, montarCampanha, temSobra, textosComSobra, type DiaModelo } from "@/lib/campanha-cenario-calculo";

export type { DiaModelo };
export const CENARIOS = ["A", "B", "C"] as const;
export const TIPOS_DIA: { id: DiaModelo["tipo"]; nome: string }[] = [
  { id: "post", nome: "Post do calendário" }, { id: "destaque", nome: "Resumo do dia" },
  { id: "semana", nome: "Foco da semana" }, { id: "marco", nome: "Conferência (segunda)" },
];

const sb = () => supabaseBrowser();
async function ok<T extends { error: { message: string } | null }>(p: PromiseLike<T>) {
  const r = await p;
  if (r.error) throw new Error(r.error.message.includes("acao_dias_linguagem") ? "O texto usa \"sobrou\" ou \"sobras\". Troque por últimas peças, últimas unidades, última chance ou seleção final." : r.error.message);
  return r;
}

export async function buscarDiasDoModelo(acaoId: string) {
  const { data, error } = await sb().from("acao_dias").select("*").eq("acao_id", acaoId).order("dia").order("ordem");
  if (error) throw new Error(error.message);
  return (data ?? []) as DiaModelo[];
}

export async function diaModeloSalvar(acaoId: string, id: string | null, form: FormData) {
  const t = (k: string) => String(form.get(k) ?? "").trim();
  const num = (k: string) => (t(k) === "" ? null : Number(t(k)));
  const dados = {
    acao_id: acaoId, ordem: Number(t("ordem")) || 0, dia: Number(t("dia")), tipo: t("tipo") as DiaModelo["tipo"], semana: num("semana"),
    hora: t("hora") || null, formato: t("formato") || null, objetivo: t("objetivo") || null, tema: t("tema") || null,
    fazer: String(form.get("fazer") ?? "").trim() || null, roteiro: String(form.get("roteiro") ?? "").trim() || null,
    legenda: String(form.get("legenda") ?? "").trim() || null, modelo: t("modelo") || null, meta_pct: num("meta_pct"),
  };
  if (t("dia") === "" || Number.isNaN(dados.dia)) throw new Error("Preencha o dia em relação à abertura (0 = abertura, -7 = uma semana antes).");
  if (dados.tipo === "semana" && dados.semana == null) throw new Error("Foco da semana precisa do número da semana.");
  if (!dados.tema) throw new Error("Preencha o tema.");
  if ([dados.tema, dados.fazer, dados.roteiro, dados.legenda].some(temSobra)) throw new Error("O texto usa \"sobrou\" ou \"sobras\". Troque por últimas peças, últimas unidades, última chance ou seleção final.");
  const r = await ok(id ? sb().from("acao_dias").update(dados).eq("id", id).select("id") : sb().from("acao_dias").insert(dados).select("id"));
  if (!r.data?.length) throw new Error("Não gravou: nada mudou no banco.");
}
export async function diaModeloApagar(id: string) { await ok(sb().from("acao_dias").delete().eq("id", id)); }

export type CampanhaDaLoja = { id: string; portal_id: string; nome: string; status: string; preparo_desde: string | null; inicio: string; fim: string; loja: string | null; acao_id: string | null; cenario: string | null; abertura: string | null };

/** Os textos do modelo que ferem a regra de linguagem (a equipe corrige antes de criar campanhas). */
export const avisosDeLinguagem = (a: Acao, etapas: Etapa[], dias: DiaModelo[], materiais: Material[]) => textosComSobra(etapas, dias, materiais, a);

/** Textos que mudam conforme o cenário da loja (o modelo do B também serve ao C, que não tem bazar). */
export const TROCAS_DO_CENARIO: Record<string, Record<string, string>> = {
  B: { "{fim_do_verao}": "separe as últimas peças do verão para o bazar de fevereiro", "{resposta_liquida}": "Quando tiver bazar, quem está na nossa lista fica sabendo primeiro." },
  C: { "{fim_do_verao}": "anote as últimas peças do verão; em fevereiro a loja vai direto para a prévia do inverno, sem desconto", "{resposta_liquida}": "Quando chegar novidade, quem está na nossa lista fica sabendo primeiro." },
};

/** Cria a campanha da loja a partir do modelo, em rascunho. Outra campanha da loja no período: não cria e devolve o
 *  conflito (a Camilla decide, nada é trocado sozinho). */
export async function criarCampanhaDoCenario(p: { portalId: string; loja?: string; acao: Acao; etapas: Etapa[]; dias: DiaModelo[]; materiais: Material[]; abertura: string; cenario?: string }) {
  if (!p.acao.cenario) throw new Error("Este modelo ainda não tem cenário (A, B ou C). Marque nos Dados da ação.");
  const linguagem = avisosDeLinguagem(p.acao, p.etapas, p.dias, p.materiais);
  if (linguagem.length) throw new Error(`Antes, troque "sobrou/sobras" no modelo: ${linguagem.join(" · ")}.`);
  const { data: portal } = await sb().from("portais").select("loja, whatsapp").eq("id", p.portalId).single();
  const cenario = p.cenario || p.acao.cenario;
  const trocas: Record<string, string> = { "{loja}": exibirLoja(p.loja || portal?.loja || ""), ...(TROCAS_DO_CENARIO[cenario] ?? {}) };
  if (portal?.whatsapp) trocas["{whatsapp}"] = portal.whatsapp;
  const c = montarCampanha(p.acao, p.etapas, p.dias, p.materiais, p.abertura, trocas);
  const { data: atuais, error: e1 } = await sb().from("loja_campanhas").select("id, nome, status, preparo_desde, inicio, fim, loja, acao_id").eq("portal_id", p.portalId);
  if (e1) throw new Error(e1.message);
  const outras = conflitos((atuais ?? []) as CampanhaDaLoja[], c.inicio, c.fim, p.acao.id, p.loja ?? "");
  if (outras.length) return { criada: null, conflitos: outras.map((x) => ({ nome: x.nome, status: x.status, inicio: x.inicio, fim: x.fim })) };
  const { data, error } = await sb().from("loja_campanhas").insert({
    portal_id: p.portalId, loja: p.loja || null, nome: c.nome, chamada: c.chamada, preparo_desde: c.preparo_desde, inicio: c.inicio, fim: c.fim,
    antes: c.antes, dias: c.dias, materiais: c.materiais, feitos: {}, status: "rascunho", planejada: false,
    acao_id: p.acao.id, cenario, abertura: p.abertura, plano: { trocas, modelo: p.acao.titulo },
  }).select("id").single();
  if (error) throw new Error(error.message.includes("loja_campanhas_um_por_modelo") ? "Esta loja já tem a campanha deste cenário." : error.message);
  return { criada: data.id as string, conflitos: [] as { nome: string; status: string; inicio: string; fim: string }[] };
}

/** Registra o cenário numa campanha que já está no ar (a enquete do grupo bate com ela): não cria nada novo. */
export async function registrarCenario(campanhaId: string, acao: Acao) {
  if (!acao.cenario) throw new Error("Este modelo ainda não tem cenário (A, B ou C).");
  const { data, error } = await sb().from("loja_campanhas").update({ acao_id: acao.id, cenario: acao.cenario }).eq("id", campanhaId).select("id");
  if (error) throw new Error(error.message.includes("loja_campanhas_um_por_modelo") ? "Esta loja já tem uma campanha registrada neste cenário." : error.message);
  if (!data?.length) throw new Error("Não gravou: nada mudou no banco.");
}
/** Tira o registro do cenário (sem apagar a campanha). */
export async function tirarCenario(campanhaId: string) {
  const { data, error } = await sb().from("loja_campanhas").update({ acao_id: null, cenario: null }).eq("id", campanhaId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não gravou: nada mudou no banco.");
}

/** O quadro dos cenários de um mês: quantas lojas em cada cenário (escolhida = em rascunho, ativada = liberada), as
 *  lojas da mentoria sem cenário e, por loja, as outras campanhas no período (para a Camilla decidir). */
export async function quadroDosCenarios(mes: string) {
  const [{ data: modelos }, { data: portais }, { data: camps }] = await Promise.all([
    sb().from("acoes").select("id, titulo, cenario, data_acao, inicio, fim").not("cenario", "is", null).gte("data_acao", `${mes}-01`).lte("data_acao", `${mes}-31`),
    sb().from("portais").select("id, loja, tipo").eq("ativo", true),
    sb().from("loja_campanhas").select("id, portal_id, nome, status, preparo_desde, inicio, fim, loja, acao_id, cenario, abertura").gte("fim", `${mes}-01`).lte("inicio", `${mes}-31`),
  ]);
  const ms = (modelos ?? []) as { id: string; titulo: string; cenario: string; data_acao: string; inicio: string; fim: string }[];
  const cs = (camps ?? []) as CampanhaDaLoja[];
  const nome = new Map(((portais ?? []) as { id: string; loja: string }[]).map((p) => [p.id, exibirLoja(p.loja)]));
  const ids = new Set(ms.map((m) => m.id));
  const comCenario = cs.filter((c) => c.acao_id && ids.has(c.acao_id));
  const porModelo = ms.map((m) => {
    const delas = comCenario.filter((c) => c.acao_id === m.id);
    return { ...m, escolhidas: delas.filter((c) => c.status !== "liberada").length, ativadas: delas.filter((c) => c.status === "liberada").length,
      lojas: delas.map((c) => ({ campanha: c.id, portal: c.portal_id, loja: nome.get(c.portal_id) ?? "Loja", status: c.status, nome: c.nome, abertura: c.abertura })) };
  });
  const mentoria = ((portais ?? []) as { id: string; loja: string; tipo: string | null }[]).filter((p) => (p.tipo ?? "Mentoria") === "Mentoria");
  const semCenario = mentoria.filter((p) => !comCenario.some((c) => c.portal_id === p.id)).map((p) => ({
    portal: p.id, loja: exibirLoja(p.loja), outras: cs.filter((c) => c.portal_id === p.id).map((c) => ({ id: c.id, nome: c.nome, status: c.status, inicio: c.inicio, fim: c.fim })),
  })).sort((x, y) => x.loja.localeCompare(y.loja));
  return { modelos: porModelo, semCenario };
}

/** As campanhas da loja no período do modelo (para registrar o cenário numa que já existe). */
export async function campanhasDaLojaNoPeriodo(portalId: string, de: string, ate: string) {
  const { data, error } = await sb().from("loja_campanhas").select("id, portal_id, nome, status, preparo_desde, inicio, fim, loja, acao_id, cenario, abertura")
    .eq("portal_id", portalId).gte("fim", de).lte("inicio", ate).order("inicio");
  if (error) throw new Error(error.message);
  return (data ?? []) as CampanhaDaLoja[];
}
