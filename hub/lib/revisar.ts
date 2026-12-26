"use client";

// Revisar e liberar: a lista ÚNICA, por loja, de tudo o que falta revisar, aprovar ou liberar. Junta o que é assinatura da
// Camilla (lib/aprovar), a montagem com checklist (lib/liberacoes), o Plano Mensal do mês, os combinados em rascunho e as
// reuniões gravadas. Cada item sabe onde se edita, como se aprova, o que falta e como se exclui (sempre dá para trazer de volta).
import { supabaseBrowser } from "@/lib/supabase/client";
import { dataCurta } from "@/lib/formato";
import { buscarParaAprovar, PREPARO_DA_CLAUDIA, type ItemAprovar } from "@/lib/aprovar";
import { buscarOperacionais, checklist, idadeUtil, liberarOperacional, NOME_OPERACIONAL } from "@/lib/liberacoes";
import { chavesExcluidas, guardarExcluida, tirarExcluida, type Excluida } from "@/lib/excluidas";
import { excluirCombinado, faltaNoCombinado } from "@/lib/combinados";
import { aprovarGravada, descartarGravada, type Gravada } from "@/lib/gravadas";
import { checklistDoMes, liberarMes, TEXTO_CHECKLIST } from "@/lib/plano-mensal";
import { mesDeInicio } from "@/lib/diagnostico-preparo";
import { nomeMes } from "@/lib/caixa";

export type CombinadoRasc = { id: string; portal_id: string; texto: string; quem: string; prazo: string | null; impacta: boolean | null; excecao_camilla: boolean; created_at: string };
export type ItemRevisar = {
  chave: string; portal: string | null; tipo: string; titulo: string; quando: string | null; idade: ReturnType<typeof idadeUtil>;
  destino?: string; href?: string;
  /** O que falta para poder aprovar (vazio = pode). */
  falta: string[];
  aprovar?: () => Promise<unknown>;
  /** O que a confirmação do Aprovar diz. */
  confirma?: string;
  /** Edita ou aprova na própria linha, sem sair da tela. */
  painel?: "combinado" | "plano"; combinado?: CombinadoRasc;
};

const sb = () => supabaseBrowser();
const doAprovar = (i: ItemAprovar): ItemRevisar => ({
  chave: i.chave, portal: i.portal, tipo: i.rotulo ?? i.tipo, titulo: i.titulo, quando: i.quando, idade: idadeUtil(i.quando),
  destino: i.destino, href: i.href, falta: i.bloqueio ? [i.bloqueio] : [], aprovar: i.liberar, confirma: i.confirma,
  ...(i.chave.startsWith("plano:") ? { painel: "plano" as const } : {}),
});

/** checar: confere no banco o checklist de cada item de montagem (a tela precisa; o contador dos atalhos não). */
export async function buscarRevisar({ checar = true, por = "Camilla" } = {}): Promise<{ itens: ItemRevisar[]; ativos: Map<string, string>; outras: ItemAprovar[] }> {
  const mes = mesDeInicio();
  const [{ itens: a, ativos }, { itens: op }, fora, comb, grav, pm, pmLib] = await Promise.all([
    buscarParaAprovar(), buscarOperacionais(), chavesExcluidas(),
    sb().from("loja_combinados").select("id, portal_id, texto, quem, prazo, impacta, excecao_camilla, created_at").eq("status", "rascunho").order("created_at"),
    sb().from("reunioes_gravadas").select("*").in("status", ["rascunho", "sem_loja"]),
    sb().from("plano_mensal_itens").select("portal_id, created_at").eq("mes", mes).in("status", ["aberto", "decidir"]).limit(5000),
    sb().from("loja_plano_mes").select("portal_id").eq("mes", mes).not("plano_liberado_em", "is", null),
  ]);
  const erro = comb.error ?? grav.error ?? pm.error ?? pmLib.error;
  if (erro) throw new Error(erro.message);
  const da = (id: string | null) => !!id && ativos.has(id);
  const seguro = <T,>(p: Promise<T[]>) => p.catch((e) => [(e as Error).message] as unknown as T[]);

  const montagem = await Promise.all(op.map(async (i): Promise<ItemRevisar> => ({
    chave: i.chave, portal: i.portal, tipo: NOME_OPERACIONAL[i.tipo], titulo: i.tipo === "placar" ? "Placar dos 90 dias" : i.titulo.replace(/^Campanha: /, ""), quando: i.quando, idade: idadeUtil(i.quando),
    destino: i.destino, href: i.href, falta: checar ? await seguro(checklist(i.tipo, i.id)) : [], aprovar: () => liberarOperacional(i.tipo, i.id),
  })));

  const liberados = new Set((pmLib.data ?? []).map((x) => x.portal_id as string));
  const desde = new Map<string, string>();
  ((pm.data ?? []) as { portal_id: string; created_at: string }[]).forEach((x) => { if (da(x.portal_id) && !liberados.has(x.portal_id) && !(desde.get(x.portal_id)! < x.created_at)) desde.set(x.portal_id, x.created_at); });
  const planos = await Promise.all([...desde].map(async ([pid, em]): Promise<ItemRevisar> => ({
    chave: `pm:${pid}:${mes}`, portal: pid, tipo: "Plano Mensal", titulo: `Plano Mensal de ${nomeMes(mes)}`, quando: em, idade: idadeUtil(em),
    destino: `/plano-mensal?m=${mes}`,
    falta: checar ? await seguro(checklistDoMes(pid, mes).then((c) => c.filter((x) => !x.ok).map((x) => TEXTO_CHECKLIST[x.chave] ?? x.chave))) : [],
    aprovar: () => liberarMes(pid, mes, por),
  })));

  const combinados = ((comb.data ?? []) as CombinadoRasc[]).filter((c) => da(c.portal_id)).map((c): ItemRevisar => {
    const f = faltaNoCombinado(c);
    return {
      chave: `cb:${c.id}`, portal: c.portal_id, tipo: "Combinado", titulo: c.texto, quando: c.created_at, idade: idadeUtil(c.created_at), painel: "combinado", combinado: c, falta: f ? [f] : [],
      aprovar: async () => {
        const { data, error } = await sb().from("loja_combinados").update({ status: "aberto" }).eq("id", c.id).eq("status", "rascunho").select("id");
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error("Não liberou: nada mudou no banco.");
      },
    };
  });

  const gravadas = ((grav.data ?? []) as Gravada[]).map((g): ItemRevisar => {
    const f = g.status === "sem_loja" ? "escolher a loja (ou marcar como interna)" : (g.combinados ?? []).filter((c) => c.texto?.trim()).map(faltaNoCombinado).find(Boolean) ?? null;
    return {
      chave: `rg${g.id}`, portal: da(g.portal_id) ? g.portal_id : null, tipo: "Reunião gravada", titulo: `${g.titulo ?? "Reunião"}${g.data ? ` (${dataCurta(g.data)})` : ""}`,
      quando: g.criado_em, idade: idadeUtil(g.criado_em), href: "/equipe/reunioes-revisar", falta: f ? [f] : [],
      confirma: "Os combinados e o resumo vão para a loja, e os lembretes vão para a Claudia.",
      aprovar: async () => {
        const { data: cs } = await sb().from("perfis").select("id").eq("conversas_equipe", true).eq("aprova", false).limit(1);
        await aprovarGravada(g, { por, liberarResumo: true, csId: (cs?.[0]?.id as string | undefined) ?? null });
      },
    };
  });

  const itens = [
    ...a.filter((i) => i.natureza === "assinatura" || i.tipo === PREPARO_DA_CLAUDIA).map(doAprovar),
    ...montagem, ...planos, ...combinados, ...gravadas,
  ].filter((i) => !fora.has(i.chave));
  // O que não é aprovação (decisões da Claudia, compromissos) fica à parte, no fim da tela.
  return { itens, ativos, outras: a.filter((i) => i.natureza === "decisao" || i.fila === "compromisso") };
}

/** Pode aprovar agora: nada faltando e com um jeito de aprovar aqui mesmo. */
export const podeAprovar = (i: ItemRevisar) => !i.falta.length && (!!i.aprovar || i.painel === "plano");

/** Excluir: combinado e reunião gravada usam o "excluído" que já têm (as outras telas leem dele); o resto só sai das pendências. */
export async function excluirItem(i: ItemRevisar, por: string) {
  await guardarExcluida({ chave: i.chave, portal_id: i.portal, tipo: i.tipo, titulo: i.titulo.slice(0, 300), por });
  try {
    if (i.chave.startsWith("cb:")) { const { error } = await excluirCombinado(i.chave.slice(3)); if (error) throw new Error(error.message); }
    if (i.chave.startsWith("rg")) await descartarGravada(i.chave.slice(2), por);
  } catch (e) { await tirarExcluida(i.chave); throw e; }
}
export async function trazerDeVolta(x: Excluida) {
  const voltar = async (tabela: string, id: string, de: string, para: Record<string, unknown>) => {
    const { error } = await sb().from(tabela).update(para).eq("id", id).eq("status", de);
    if (error) throw new Error(error.message);
  };
  if (x.chave.startsWith("cb:")) await voltar("loja_combinados", x.chave.slice(3), "excluido", { status: "rascunho" });
  if (x.chave.startsWith("rg")) await voltar("reunioes_gravadas", x.chave.slice(2), "descartada", { status: x.portal_id ? "rascunho" : "sem_loja", decidido_em: null, decidido_por: null });
  await tirarExcluida(x.chave);
}

export async function salvarCombinado(id: string, c: Pick<CombinadoRasc, "texto" | "quem" | "prazo" | "impacta" | "excecao_camilla">) {
  if (!c.texto.trim()) throw new Error("O texto não pode ficar vazio.");
  const { data, error } = await sb().from("loja_combinados").update({ texto: c.texto.trim(), quem: c.quem, prazo: c.prazo || null, impacta: c.quem === "loja" ? c.impacta : null, excecao_camilla: c.quem === "camilla" && c.excecao_camilla }).eq("id", id).eq("status", "rascunho").select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
}
