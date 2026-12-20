// Ajustes da sua semana (área interna da equipe, em Leituras da semana; a loja nunca vê): os combinados em aberto com as saídas reais
// (feito de verdade, cancelar com motivo, reagendar, excluir) e o histórico corrigível. Toda saída passa por
// combinado_corrigir no banco, que grava quem, quando e de qual status para qual, sem apagar nada.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";

export type Registro = { em: string; por: string; acao: string; texto_antes?: string; texto_novo?: string; de?: string; para?: string; motivo?: string; prazo_antes?: string | null; prazo_novo?: string | null; feito_em_antes?: string | null };
export type Item = {
  id: string; portal_id: string; loja: string; texto: string; quem: string; prazo: string | null; status: string;
  link: string | null; created_at: string; criado_por: string | null; feito_em: string | null; feito_por: string | null; historico: Registro[] | null;
};
export type Acao = "feito" | "cancelar" | "reagendar" | "excluir" | "editar";

export const NOME_STATUS: Record<string, string> = { aberto: "Em aberto", feito: "Feito", cancelado: "Cancelado", excluido: "Excluído", substituido: "Substituído", rascunho: "Rascunho" };
export const CLASSE_STATUS: Record<string, string> = { aberto: "andamento", feito: "feito", cancelado: "espera", excluido: "erro", substituido: "espera", rascunho: "espera" };

export async function buscarItens(portalId?: string): Promise<{ abertos: Item[]; historico: Item[]; lojas: { id: string; loja: string }[] }> {
  const sb = supabaseBrowser();
  const [c, p] = await Promise.all([
    (portalId ? sb.from("loja_combinados").select("id, portal_id, texto, quem, prazo, status, link, created_at, criado_por, feito_em, feito_por, historico").eq("portal_id", portalId)
      : sb.from("loja_combinados").select("id, portal_id, texto, quem, prazo, status, link, created_at, criado_por, feito_em, feito_por, historico"))
      .in("status", ["aberto", "feito", "cancelado", "excluido", "substituido"]).order("prazo", { ascending: true, nullsFirst: false }).limit(5000),
    sb.from("portais").select("id, loja").eq("ativo", true).order("loja"),
  ]);
  if (c.error) throw new Error(c.error.message);
  if (p.error) throw new Error(p.error.message);
  const lojas = (p.data ?? []) as { id: string; loja: string }[];
  const nome = new Map(lojas.map((x) => [x.id, x.loja]));
  const itens = ((c.data ?? []) as Omit<Item, "loja">[]).filter((x) => nome.has(x.portal_id)).map((x) => ({ ...x, loja: nome.get(x.portal_id) ?? "" }));
  const quando = (i: Item) => [i.feito_em ?? "", ...(i.historico ?? []).map((h) => h.em)].sort().pop() || i.created_at;
  return {
    abertos: itens.filter((i) => i.status === "aberto"),
    historico: itens.filter((i) => i.status !== "aberto" || (i.historico ?? []).some((h) => h.de === "feito"))
      .sort((a, b) => quando(b).localeCompare(quando(a))),
    lojas,
  };
}

export async function corrigir(id: string, acao: Acao, motivo = "", prazo = "", texto = ""): Promise<void> {
  const { error } = await supabaseBrowser().rpc("combinado_corrigir", { p_id: id, p_acao: acao, p_motivo: motivo || null, p_prazo: prazo || null, p_texto: acao === "editar" ? texto : null });
  if (error) throw new Error(error.message);
}

/** O próximo passo de um item em aberto, em uma linha. */
export function proximoPasso(i: Item): string {
  if (!i.prazo) return "Definir o prazo (reagendar)";
  if (i.prazo < hoje()) return i.quem === "loja" ? "Cobrar a loja ou reagendar" : "Fazer agora ou reagendar";
  if (i.link) return "Resolver pelo link do item";
  return "Acompanhar até o prazo";
}

/** A linha do tempo do item: criado, o feito original (se houve) e cada correção, na ordem. */
export function linhaDoTempo(i: Item): { em: string; texto: string; correcao?: boolean }[] {
  const out: { em: string; texto: string; correcao?: boolean }[] = [{ em: i.created_at, texto: `Criado${i.criado_por ? ` por ${i.criado_por}` : ""}` }];
  const regs = i.historico ?? [];
  // O feito original (marcado antes desta área existir) aparece pela data guardada, mesmo depois de desfeito.
  const feitoOriginal = i.feito_em && !regs.some((h) => h.acao === "feito" && h.para === "feito");
  if (feitoOriginal) out.push({ em: i.feito_em!, texto: `Marcado como feito${i.feito_por ? ` por ${i.feito_por}` : ""}` });
  for (const h of regs) {
    const de = h.de ? NOME_STATUS[h.de] ?? h.de : "";
    const para = h.para ? NOME_STATUS[h.para] ?? h.para : "";
    const prazo = h.prazo_novo ? ` · novo prazo ${h.prazo_novo.split("-").reverse().join("/")}` : "";
    const motivo = h.motivo ? ` · motivo: ${h.motivo}` : "";
    if (h.acao === "editado") out.push({ em: h.em, texto: `Texto editado por ${h.por}. Antes: "${h.texto_antes ?? ""}"`, correcao: true });
    else if (h.acao === "feito_desfeito") out.push({ em: h.em, texto: `Feito desfeito por ${h.por}: de ${de} para ${para}${prazo}${motivo}`, correcao: true });
    else if (h.de || h.para) out.push({ em: h.em, texto: `${h.por}: de ${de} para ${para}${prazo}${motivo}` });
    else out.push({ em: h.em, texto: `${h.por}: ${h.acao}${h.prazo_novo ? ` · novo prazo ${h.prazo_novo.split("-").reverse().join("/")}` : ""}${motivo}` });
  }
  return out.sort((a, b) => a.em.localeCompare(b.em));
}
