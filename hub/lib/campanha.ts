"use client";
import { faltaNoPost } from "@/lib/post-pronto";

// Campanha da loja (datas grandes): a "casa" da campanha no Hub.
// A equipe monta e libera; a loja vê a liberada, segue o "Antes" e as semanas, e marca o que fez.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import type { Post } from "@/lib/instagram";
import { campanhaAtivada, campanhaNoFoco } from "@/lib/acoes-mes";

export type PassoCampanha = { id: string; titulo: string; texto?: string; ate?: string; botao?: string; link?: string };
/** Material de uma campanha (área Campanhas): arquivo para baixar (storage "relatorios") ou link para abrir. */
export type MaterialCampanha = { id: string; titulo: string; texto?: string; tipo?: string; link?: string; arquivo?: string; capa?: string; botao?: string };
export type DiaCampanha = { destaque?: string; itens?: PassoCampanha[] };
export type Aba = "antes" | "semanas" | "resultado";
export type Campanha = {
  id: string; portal_id: string; nome: string; chamada: string;
  preparo_desde: string; inicio: string; fim: string; aprovada_em: string | null; livro: string | null;
  antes: PassoCampanha[]; dias: Record<string, DiaCampanha>; feitos: Record<string, string>;
  abas: Aba[]; status: "rascunho" | "liberada";
  visual?: Visual; foto?: string | null;
  materiais?: MaterialCampanha[];
  loja?: string | null; // portal com mais de uma loja: a campanha de uma loja (vazio = das lojas juntas)
  cenario?: string | null; // campanha-modelo com cenário (calendário dia a dia próprio)
};
export type Cores = { fundo?: string; texto?: string; cor?: string };
export type Visual = Cores & { fases?: (Cores & { desde: string })[] };

/** As cores da campanha hoje: a fase que já começou (ex.: depois do Natal, o dourado) vale sobre a base. */
export function coresDeHoje(c: Campanha, dia = hoje()): Required<Cores> | null {
  const v = c.visual;
  if (!v?.fundo) return null;
  const fase = [...(v.fases ?? [])].filter((f) => f.desde <= dia).sort((a, b) => a.desde.localeCompare(b.desde)).pop();
  return { fundo: fase?.fundo ?? v.fundo, texto: fase?.texto ?? v.texto ?? "#141210", cor: fase?.cor ?? v.cor ?? "#7A1E2A" };
}

/** A loja põe (ou troca) a foto da campanha. */
export async function subirFotoCampanha(c: Campanha, arquivo: File) {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha uma foto.");
  if (arquivo.size > 25 * 1024 * 1024) throw new Error("A foto passa de 25 MB.");
  const limpo = arquivo.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").slice(-60);
  const path = `${c.portal_id}/campanha/${c.id}/${Date.now()}__${limpo}`;
  const { error } = await sb().storage.from("relatorios").upload(path, arquivo, { upsert: false, contentType: arquivo.type });
  if (error) throw new Error("Não deu para subir a foto. Confira a internet e tente de novo.");
  const { error: e2 } = await sb().rpc("campanha_foto", { p_id: c.id, p_foto: path });
  if (e2) throw new Error(e2.message);
  if (c.foto) await sb().storage.from("relatorios").remove([c.foto]).catch(() => null);
  return path;
}
export async function tirarFotoCampanha(c: Campanha) {
  const { error } = await sb().rpc("campanha_foto", { p_id: c.id, p_foto: "" });
  if (error) throw new Error(error.message);
  if (c.foto) await sb().storage.from("relatorios").remove([c.foto]).catch(() => null);
}
export async function urlFotoCampanha(path: string) {
  const { data } = await sb().storage.from("relatorios").createSignedUrl(path, 3600);
  return data?.signedUrl ?? "";
}

const sb = () => supabaseBrowser();
const DIA = 86_400_000;
const ms = (d: string) => new Date(`${d}T12:00:00Z`).getTime();

/** A campanha em foco hoje, pelo status único (campanhaNoFoco: vendendo, ou em preparação a partir do preparo).
 *  A equipe também vê o rascunho. */
export async function buscarCampanhaAtiva(portalId: string, dia = hoje(), loja = "", equipe = false): Promise<Campanha | null> {
  // Só o fim filtra no banco: o preparo pode vir marcado depois do início (aí vale o início), quem decide é campanhaNoFoco.
  const { data, error } = await sb().from("loja_campanhas").select("*").eq("portal_id", portalId)
    .gte("fim", dia).order("inicio");
  if (error) throw new Error(error.message);
  return campanhaEmFoco((data ?? []) as Campanha[], loja, equipe, dia);
}

/** Campanha vale para a loja marcada: a dela ou a das lojas juntas (sem loja). Sem loja marcada, todas. */
export const daLojaMarcada = <C extends { loja?: string | null }>(c: C, loja = "") => !loja || !c.loja || c.loja === loja;

/** UMA escolha da campanha em foco (Início, Mural, Campanha do mês e Montador leem esta):
 *  só campanha da loja (loja_campanhas), pelo status único; a da loja marcada, senão a das lojas juntas, senão a primeira. */
export function campanhaEmFoco<C extends { loja?: string | null; status?: string | null; preparo_desde?: string | null; inicio: string; fim: string }>(lista: C[], loja = "", equipe = false, dia = hoje()): C | null {
  const noFoco = lista.filter((c) => campanhaNoFoco(c, campanhaAtivada(c, equipe), dia));
  return (loja ? noFoco.find((c) => c.loja === loja) : undefined) ?? noFoco.find((c) => !c.loja) ?? (loja ? null : noFoco[0]) ?? null;
}

/** Filtro dos posts de uma loja: os dela e os das lojas juntas (collab). */
const daLoja = <Q extends { or: (f: string) => Q }>(q: Q, loja?: string | null) => (loja ? q.or(`loja.is.null,loja.eq.${JSON.stringify(loja)}`) : q);

/** Todas as campanhas da loja, em ordem de início (área Campanhas). A loja só recebe as liberadas (RLS). */
export async function buscarCampanhas(portalId: string): Promise<Campanha[]> {
  const { data, error } = await sb().from("loja_campanhas").select("*").eq("portal_id", portalId).order("inicio");
  // Falha na carga é erro (tela "Tentar de novo"), nunca "Nenhuma campanha ainda".
  if (error) throw new Error(error.message);
  return (data ?? []) as Campanha[];
}

/** Link para baixar um arquivo de material (vale 1 hora). */
export async function urlMaterial(path: string, nome?: string) {
  const { data } = await sb().storage.from("relatorios").createSignedUrl(path, 3600, nome ? { download: nome } : undefined);
  return data?.signedUrl ?? "";
}

export async function buscarCampanha(id: string): Promise<Campanha | null> {
  const { data } = await sb().from("loja_campanhas").select("*").eq("id", id).maybeSingle();
  return (data as Campanha | null) ?? null;
}

/** Marca ou desmarca um passo. Devolve os "feitos" atualizados. */
export async function marcarCampanha(id: string, chave: string, feito: boolean): Promise<Record<string, string>> {
  const { data, error } = await sb().rpc("campanha_marcar", { p_id: id, p_chave: chave, p_feito: feito });
  if (error) throw new Error(error.message);
  return (data ?? {}) as Record<string, string>;
}

/** Semana da campanha (1, 2, …) e o total. Antes do início: semana 0 (preparo). */
export function semanaDaCampanha(c: Campanha, dia = hoje()) {
  const total = Math.max(1, Math.ceil((ms(c.fim) - ms(c.inicio) + DIA) / (7 * DIA)));
  const atual = ms(dia) < ms(c.inicio) ? 0 : Math.min(total, Math.floor((ms(dia) - ms(c.inicio)) / (7 * DIA)) + 1);
  const ini = new Date(ms(c.inicio) + Math.max(0, atual - 1) * 7 * DIA).toISOString().slice(0, 10);
  const fimSem = [new Date(ms(ini) + 6 * DIA).toISOString().slice(0, 10), c.fim].sort()[0]; // a última semana acaba no fim da campanha
  return { atual, total, ini, fim: fimSem, pct: atual ? Math.round((atual / total) * 100) : 0 };
}

export const antesFeitos = (c: Campanha) => c.antes.filter((p) => c.feitos[p.id]).length;

export type ItemHoje = { chave: string; titulo: string; texto?: string; botao: string; link: string; feito: boolean; post?: boolean };

/** O que a loja faz hoje na campanha: os itens do dia, os posts do dia e o "Antes" que ainda falta. */
export function itensDeHoje(c: Campanha, posts: (Pick<Post, "id" | "data" | "tema" | "formato" | "status" | "fazer" | "imagens"> & { hora?: string | null })[], dia = hoje()): ItemHoje[] {
  // Na semana do preparo (e na semana 1), o que falta do Antes também entra no dia.
  const sem = semanaDaCampanha(c, dia).atual;
  const doAntes = sem <= 1 ? c.antes.filter((p) => !c.feitos[p.id]).slice(0, 3).map((p) => ({
    chave: p.id, titulo: p.titulo, texto: p.ate ? `Até ${p.ate}` : p.texto, botao: p.link ? p.botao || "Abrir" : "Ver", link: p.link || "/campanha", feito: false,
  })) : [];
  // Antes de a campanha começar, os posts do dia ficam só no Conteúdo: aqui entra só o que falta do Antes.
  const doDia = dia >= c.inicio && dia <= c.fim ? itensDoDia(c, posts, dia) : [];
  return [...doDia, ...doAntes];
}

/** Os itens e os posts de um dia da campanha (sem o Antes): usado no Hoje e na aba Semanas. */
export function itensDoDia(c: Campanha, posts: (Pick<Post, "id" | "data" | "tema" | "formato" | "status" | "fazer" | "imagens"> & { hora?: string | null; roteiro?: string | null })[], dia: string): ItemHoje[] {
  const doDia = (c.dias[dia]?.itens ?? []).map((p) => ({
    chave: `${dia}:${p.id}`, titulo: p.titulo, texto: p.texto, botao: p.botao || "Ver", link: p.link || "/campanha", feito: !!c.feitos[`${dia}:${p.id}`],
  }));
  const dePost = posts.filter((p) => p.data === dia).map((p) => {
    // "Arte pronta" só quando está tudo lá: reels com o vídeo, carrossel com todos os slides do roteiro.
    const falta = faltaNoPost(p);
    const situacao = falta ?? ((p.imagens?.length ?? 0) ? "arte pronta, é só baixar e postar" : "veja o roteiro e a legenda");
    // Formato e hora primeiro: dois posts com o mesmo tema (stories e carrossel) ficam fáceis de separar.
    const hora = p.hora ? p.hora.slice(0, 5).replace(/^0/, "").replace(/:00$/, "h").replace(":", "h") : "";
    return {
      chave: `post:${p.id}`, titulo: `Postar: ${limparTema(p.tema)}`, post: true,
      texto: [p.formato, hora, situacao].filter(Boolean).join(" · "),
      botao: "Fazer", link: `/conteudo/post?id=${p.id}`, feito: p.status === "Publicado",
    };
  });
  return [...doDia, ...dePost];
}

/** As semanas da campanha: o preparo (se houver) e as semanas 1, 2, … com os dias de cada uma.
 *  O foco da semana fica em dias["semana-N"].destaque (semana-0 é o preparo). */
export function semanasDaCampanha(c: Campanha) {
  const dt = (t: number) => new Date(t).toISOString().slice(0, 10);
  const lista: { n: number; ini: string; fim: string; dias: string[] }[] = [];
  const diasEntre = (a: string, b: string) => { const r: string[] = []; for (let t = ms(a); t <= ms(b); t += DIA) r.push(dt(t)); return r; };
  // O preparo não vira semana: o que se faz antes do início fica na aba Antes.
  const { total } = semanaDaCampanha(c);
  for (let n = 1; n <= total; n++) {
    const ini = dt(ms(c.inicio) + (n - 1) * 7 * DIA);
    const fim = [dt(ms(ini) + 6 * DIA), c.fim].sort()[0];
    lista.push({ n, ini, fim, dias: diasEntre(ini, fim) });
  }
  return lista;
}

/** Os posts da campanha, do início ao fim (para a aba Semanas). */
export async function buscarPostsDaCampanha(c: Campanha) {
  // Os posts ligados à campanha (loja_posts.campanha_id). O que vem antes do lançamento fica só no Conteúdo da semana.
  const { data } = await sb().from("loja_posts").select("id, data, hora, tema, formato, status, fazer, imagens, roteiro")
    .eq("portal_id", c.portal_id).eq("campanha_id", c.id).gte("data", c.inicio).lte("data", c.fim).order("data").order("hora");
  return (data ?? []) as (Pick<Post, "id" | "data" | "tema" | "formato" | "status" | "fazer" | "imagens"> & { hora?: string | null })[];
}

/** Tira o prefixo da campanha do tema do post ("ENCONTROS · Abertura · … · Look Traz #1" → "Look Traz #1"). */
export function limparTema(tema: string) {
  const partes = tema.split(" · ").map((x) => x.trim()).filter(Boolean);
  return partes.length > 2 ? partes.slice(-1)[0] : tema;
}

/** Posts de um dia (para o "Hoje na campanha"). */
export async function buscarPostsDoDia(portalId: string, dia = hoje(), loja?: string | null) {
  const { data } = await daLoja(sb().from("loja_posts").select("id, data, hora, tema, formato, status, fazer, imagens, roteiro").eq("portal_id", portalId).eq("data", dia), loja).order("hora");
  return (data ?? []) as (Pick<Post, "id" | "data" | "tema" | "formato" | "status" | "fazer" | "imagens"> & { hora?: string | null })[];
}

/** O texto que vai para a legenda ou para o grupo, sem as notas para a loja (Foto, Observação, Cole no grupo…). */
export const semNotasCampanha = (t: string) => t.split(/\n\n/).filter((b) => !/^(Foto|Observação|Cole no grupo)/.test(b.trim())).join("\n\n").trim();
