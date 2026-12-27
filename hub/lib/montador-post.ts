"use client";

// Etapa F: a peça finalizada no Montador de conteúdo volta para o Conteúdo da semana.
// Data = agendamento: com a data, a peça entra na semana já como Programado (sem segunda etapa de agendar).
// Sem data, a peça só é baixada e não entra na semana. Nada de cópia: a peça vira (ou entra em) um loja_posts,
// que é o mesmo registro que o Conteúdo da semana, o post e o feito × não feito do plano leem.
import { supabaseBrowser } from "@/lib/supabase/client";
import { postImagemSubir, postImagemTirar, segundaDe, type ImagemPost, type Objetivo, type Post } from "@/lib/instagram";
import { acaoDaSemana } from "@/lib/plano-mensal";
import { erroDaLegenda } from "@/lib/legenda-modelo";
import { conferirAgendamento } from "@/lib/montador-post-calculo";
import { lerTextoDaSemana } from "@/lib/plano-semanas-calculo";

const sb = () => supabaseBrowser();

export type Peca = {
  portalId: string;
  loja: string; // loja em foco no topo ("" = as lojas juntas)
  postId?: string | null; // o Montador abriu de um post do Conteúdo da semana
  data: string; hora: string;
  objetivo: Objetivo;
  nomeModelo: string;
  modeloId?: string; // sem ele, a peça entra no post pronta, sem "Editar o card"
  formato: string; // "Post", "Stories" ou "Reels" (formatoDaPeca), ou "Carrossel"
  legenda?: string; // sobe com a peça; sem ela (story), a legenda do post fica como está
  png: Blob; valores?: Record<string, string>;
};

const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 50) || "peca";

/** Grava a peça com data: entra no post (ou cria o post) como Programado e liga à ação do Plano do mês daquela semana.
 *  Devolve o id do post. Confere o retorno de cada gravação: se nada mudou, é erro. */
export async function agendarPeca(p: Peca): Promise<string> {
  const erro = conferirAgendamento(p.data, p.hora) || erroDaLegenda(p.legenda);
  if (erro) throw new Error(erro);
  type Linha = Pick<Post, "id" | "imagens" | "status" | "plano_item_id" | "loja">;
  let post: Linha | null = null;
  if (p.postId) {
    const { data, error } = await sb().from("loja_posts").select("id, imagens, status, plano_item_id, loja").eq("id", p.postId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Não encontrei o post desta peça. Volte ao Conteúdo da semana e abra de novo.");
    post = data as Linha;
  } else {
    // Post novo: o tema já diz a ação da semana do Plano do mês (a legenda vem do modelo ou da loja, nunca da ação).
    const acaoNova = await acaoDaSemana(p.portalId, segundaDe(p.data), p.loja).catch(() => null);
    const lida = acaoNova ? lerTextoDaSemana(acaoNova.texto) : null;
    const { data, error } = await sb().from("loja_posts").insert({
      portal_id: p.portalId, data: p.data, hora: p.hora || null, formato: p.formato, objetivo: p.objetivo,
      tema: lida ? `${lida.foco} · ${p.nomeModelo}` : p.nomeModelo, gancho: "", roteiro: "", legenda: p.legenda?.trim() ?? "", cta: "", fazer: "", imagens: [], origem: "montador", status: "Programado", loja: p.loja || null,
    }).select("id, imagens, status, plano_item_id, loja").single();
    if (error || !data) throw new Error(error?.message ?? "Não deu para criar o post. Tente de novo.");
    post = data as Linha;
  }
  const nome = `${String(((post!.imagens ?? []) as ImagemPost[]).length + 1).padStart(2, "0")}-${limpo(p.nomeModelo)}.png`;
  const img = await postImagemSubir(p.portalId, post!.id, new File([p.png], nome, { type: "image/png" }));
  const imagens = [...((post!.imagens ?? []) as ImagemPost[]), { ...img, nome, ...(p.modeloId ? { modelo_id: p.modeloId, valores: p.valores ?? {} } : {}) }];
  // A ação do Plano do mês daquela semana (liberada pela Camilla), da loja do post.
  const acao = post!.plano_item_id ? null : await acaoDaSemana(p.portalId, segundaDe(p.data), post!.loja ?? p.loja).catch(() => null);
  const campos: Partial<Post> = { imagens, data: p.data, hora: p.hora || null, ...(p.legenda === undefined ? {} : { legenda: p.legenda.trim() }), ...(post!.status === "Publicado" ? {} : { status: "Programado" as const }), ...(acao ? { plano_item_id: acao.id } : {}) };
  const { data: mudou, error } = await sb().from("loja_posts").update(campos).eq("id", post!.id).select("id");
  if (error || !mudou?.length) {
    await postImagemTirar(img).catch(() => null);
    throw new Error(error?.message ?? "A peça não entrou no post: nada mudou no banco.");
  }
  return post!.id;
}

/** O post de onde o Montador foi aberto (?post=). */
export async function postDoMontador(id: string) {
  const { data, error } = await sb().from("loja_posts").select("id, data, hora, objetivo, tema, gancho, formato, status, loja, imagens, legenda").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Pick<Post, "id" | "data" | "hora" | "objetivo" | "tema" | "gancho" | "formato" | "status" | "loja" | "imagens" | "legenda"> | null;
}
