// Aviso de lead novo (dentro do Hub): a tarefa de contato que chega do Respondi nasce como "lead novo"
// (equipe_lembretes.tipo = 'lead_novo') e fica em destaque no Meu dia da responsável até o primeiro contato.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";

export type LeadNovo = {
  id: string; texto: string; link: string | null; created_at: string; lead_id: string | null; quando: string | null; responsavel: string | null; tipo: string | null;
  lead: { nome: string; loja: string | null; whatsapp: string | null; funil: string | null; origem: string | null; temperatura: string | null; etapa: string | null; crivo: string | null } | null;
};
const sb = () => supabaseBrowser();

/** Leads novos ainda sem primeiro contato, de quem está vendo (ou de quem a Camilla está vendo como). */
export async function buscarLeadsNovos(responsavel: string | null) {
  if (!responsavel) return [] as LeadNovo[];
  const { data } = await sb().from("equipe_lembretes")
    .select("id, texto, link, created_at, lead_id, quando, responsavel, tipo, lead:leads(nome, loja, whatsapp, funil, origem, temperatura, etapa, crivo)")
    .eq("tipo", "lead_novo").eq("feito", false).eq("responsavel", responsavel).order("created_at", { ascending: false });
  // Lead com data marcada (ex.: Turma nova para 05/01) só entra no Meu dia nesse dia.
  const hj = hoje();
  return ((data ?? []) as unknown as LeadNovo[]).filter((l) => !l.quando || l.quando.slice(0, 10) <= hj);
}

/** O contador do menu: quantos leads novos esperam o primeiro contato de quem está logada. */
export async function contarMeusLeadsNovos() {
  const { data: u } = await sb().auth.getUser();
  if (!u.user) return 0;
  // A mesma lista do Meu dia (com a data já chegada), para o contador bater.
  return (await buscarLeadsNovos(u.user.id)).length;
}

/** Primeiro contato feito: o lead sai de Novo para Conversando (o banco fecha o aviso de todas) e o aviso fica feito. */
export async function primeiroContato(l: LeadNovo) {
  // Crivo: lead "A validar" (ou vetado) não sai de Novo; aqui só dá para marcar como visto.
  if (l.lead?.crivo && l.lead.crivo !== "Aprovada") throw new Error("lead ainda não passou no crivo da Camilla");
  if (l.lead_id && (l.lead?.etapa ?? "Novo") === "Novo") {
    const { error } = await sb().from("leads").update({ etapa: "Conversando", etapa_em: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", l.lead_id).select("id");
    if (error) throw new Error(error.message);
  }
  const { data, error } = await sb().from("equipe_lembretes").update({ feito: true }).eq("id", l.id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length && !l.lead_id) throw new Error("Não consegui salvar. Recarregue a página e tente de novo.");
  if (typeof window !== "undefined") window.dispatchEvent(new Event("leads-novos"));
}

/** Visto: fecha só o aviso de quem está vendo (o lead continua onde está). */
export async function marcarVisto(l: LeadNovo) {
  const { data, error } = await sb().from("equipe_lembretes").update({ feito: true }).eq("id", l.id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui salvar. Recarregue a página e tente de novo.");
  if (typeof window !== "undefined") window.dispatchEvent(new Event("leads-novos"));
}
