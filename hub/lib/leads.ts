"use client";

// Leads do Comercial: quadro por etapa, funil e a passagem para a Nova venda quando fecha.
import { supabaseBrowser } from "@/lib/supabase/client";
import { chaveDia, hojeChave } from "@/lib/agenda";
import { intervalo, type Periodo } from "@/lib/gestao-clientes";

export const ETAPAS_LEAD = ["Novo", "Conversando", "Proposta", "Fechou"] as const;
export type EtapaLead = (typeof ETAPAS_LEAD)[number] | "Perdido";
export type Lead = {
  id: string; nome: string; loja: string | null; whatsapp: string | null; instagram: string | null; origem: string | null;
  etapa: EtapaLead; valor_estimado: number | null; responsavel: string | null; proximo_contato: string | null; obs: string | null;
  motivo_perda: string | null; portal_id: string | null; created_at: string; etapa_em: string;
  /** Loja que indicou (Indique uma loja). */
  indicado_por: string | null;
  /** Formulário/funil de onde veio (Respondi): lista_fundadora, presencial, consultoria, palestras, direct, isca. */
  funil: string | null; temperatura: "quente" | "morno" | "frio" | null; prioridade: "alta" | "normal" | null;
  /** Quem precisa revisar (aplicação da consultoria, proposta de palestra): Camilla. */
  revisar_por: string | null; revisado_em: string | null;
  cidade: string | null; bairro_zona: string | null; segmento: string | null;
  /** Crivo da Camilla: só sai de Novo quando "Aprovada". Os leads antigos ficam sem crivo. */
  crivo: "A validar" | "Aprovada" | "Vetada" | null; crivo_motivo: string | null;
};
export type Toque = { id: string; lead_id: string; data: string; canal: string; resumo: string | null; proximo_passo: string | null; proximo_contato: string | null; criado_por: string | null };
export type FormularioRespondi = { form_id: string; funil: string; nome: string | null; ativo: boolean };

export const SEGMENTOS = ["Multimarca dona-gestora", "Multimarca com gerentes", "Marca/franquia", "Grupo/rede", "Decisora (pessoa)"] as const;
export const CRIVOS = ["A validar", "Aprovada", "Vetada"] as const;
export const CANAIS_TOQUE = ["DM Instagram", "WhatsApp", "Comentário", "E-mail", "Ligação"] as const;
export const AVISO_CRIVO = "lead ainda não passou no crivo da Camilla";
/** Lead que ainda não pode sair de Novo (crivo existe e não é "Aprovada"). */
export const travadoNoCrivo = (l: Pick<Lead, "crivo">) => !!l.crivo && l.crivo !== "Aprovada";
const MULTIMARCA = /^Multimarca/;
const zonaChave = (t: string | null) => (t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** Formação 2027.1: exclusividade por bairro/zona entre multimarcas. Devolve a loja que já fechou na mesma zona. */
export function conflitoZona(leads: Lead[], l: Lead) {
  if (l.funil !== "presencial" || !MULTIMARCA.test(l.segmento ?? "") || !zonaChave(l.bairro_zona)) return null;
  const outro = leads.find((x) => x.id !== l.id && x.funil === "presencial" && x.etapa === "Fechou" && MULTIMARCA.test(x.segmento ?? "") && zonaChave(x.bairro_zona) === zonaChave(l.bairro_zona));
  return outro ? (outro.loja || outro.nome) : null;
}

/** Funis que chegam pelo Respondi (mesmos nomes de respondi_funis). */
export const FUNIS: Record<string, string> = {
  lista_fundadora: "Lista Fundadora", presencial: "Formação 2027.1", consultoria: "Consultoria",
  palestras: "Palestras para marcas", direct: "Palavra-chave do direct", isca: "Isca",
  evento_online: "Evento online", mentoria_turma: "Turma nova da Mentoria", historico: "Histórico do Respondi",
};
/** Estrutura comercial atual: só as sócias Camilla e Claudia atendem leads. */
const SOCIAS = /^(camilla|claudia)\b/i;

const sb = () => supabaseBrowser();
const COLUNAS = "id, nome, loja, whatsapp, instagram, origem, etapa, valor_estimado, responsavel, proximo_contato, obs, motivo_perda, portal_id, created_at, etapa_em, indicado_por, funil, temperatura, prioridade, revisar_por, revisado_em, cidade, bairro_zona, segmento, crivo, crivo_motivo";
const txt = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max) || null;
const num = (v: string | null) => { if (!v) return null; const n = Number(v.replace(/\./g, "").replace(",", ".")); return Number.isNaN(n) ? null : n; };

export async function buscarLeads() {
  const [{ data: leads }, { data: equipe }, { data: toques }, { data: formularios }] = await Promise.all([
    sb().from("leads").select(COLUNAS).order("created_at", { ascending: false }).limit(1000),
    sb().from("perfis").select("id, nome").eq("papel", "equipe").order("nome"),
    sb().from("leads_toques").select("id, lead_id, data, canal, resumo, proximo_passo, proximo_contato, criado_por").order("data", { ascending: false }).order("created_at", { ascending: false }).limit(5000),
    sb().from("respondi_formularios").select("form_id, funil, nome, ativo").order("created_at"),
  ]);
  const lista = (leads ?? []) as Lead[];
  // Nome das lojas que indicaram, para o selo "indicada por".
  const ids = [...new Set(lista.map((l) => l.indicado_por).filter(Boolean))] as string[];
  const { data: lojas } = ids.length ? await sb().from("portais").select("id, loja").in("id", ids) : { data: [] };
  const indicadoras = Object.fromEntries((lojas ?? []).map((p) => [p.id as string, p.loja as string]));
  const socias = ((equipe ?? []) as { id: string; nome: string | null }[]).filter((p) => SOCIAS.test((p.nome ?? "").trim()));
  return { leads: lista, equipe: socias, indicadoras, toques: (toques ?? []) as Toque[], formularios: (formularios ?? []) as FormularioRespondi[] };
}

export async function buscarLead(id: string) {
  const { data } = await sb().from("leads").select(COLUNAS).eq("id", id).maybeSingle();
  return (data ?? null) as Lead | null;
}

/** Cria (id nulo) ou atualiza um lead com os campos do formulário. */
export async function salvarLead(id: string | null, f: FormData, porNome: string) {
  const nome = txt(f, "nome", 200);
  if (!nome) throw new Error("Preencha o nome.");
  const dados = {
    nome, loja: txt(f, "loja", 200), whatsapp: txt(f, "whatsapp", 60), instagram: txt(f, "instagram", 200), origem: txt(f, "origem", 200),
    valor_estimado: num(txt(f, "valor_estimado", 30)), responsavel: txt(f, "responsavel", 100), proximo_contato: txt(f, "proximo_contato", 10),
    obs: txt(f, "obs", 4000), updated_at: new Date().toISOString(),
    cidade: txt(f, "cidade", 120), bairro_zona: txt(f, "bairro_zona", 120),
    segmento: (SEGMENTOS as readonly string[]).includes(String(f.get("segmento"))) ? String(f.get("segmento")) : null,
    temperatura: ["quente", "morno", "frio"].includes(String(f.get("temperatura"))) ? String(f.get("temperatura")) : null,
    prioridade: f.get("prioridade") === "alta" ? "alta" : "normal",
    ...(f.has("funil") ? { funil: txt(f, "funil", 60) } : {}),
    // O crivo só vem no formulário da Camilla.
    ...(f.has("crivo") ? { crivo: (CRIVOS as readonly string[]).includes(String(f.get("crivo"))) ? String(f.get("crivo")) : null, crivo_motivo: txt(f, "crivo_motivo", 500) } : {}),
  };
  const { data, error } = id ? await sb().from("leads").update(dados).eq("id", id).select("id") : await sb().from("leads").insert({ ...dados, criado_por: porNome }).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui salvar. Recarregue a página e tente de novo.");
}

/** Crivo da Camilla direto no cartão: aprovar ou vetar (com o motivo). */
export async function marcarCrivo(id: string, crivo: (typeof CRIVOS)[number], motivo?: string | null) {
  const { data, error } = await sb().from("leads").update({ crivo, crivo_motivo: motivo?.trim().slice(0, 500) || null, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui salvar o crivo. Recarregue a página e tente de novo.");
}

/** Toque com o lead (data, canal, resumo, próximo passo). Com "próximo contato", o lead passa a mostrar essa data. */
export async function salvarToque(id: string | null, leadId: string, f: FormData, porNome: string) {
  const canal = String(f.get("canal") ?? "");
  if (!(CANAIS_TOQUE as readonly string[]).includes(canal)) throw new Error("Escolha o canal.");
  const dados = { data: txt(f, "data", 10) ?? hojeChave(), canal, resumo: txt(f, "resumo", 2000), proximo_passo: txt(f, "proximo_passo", 500), proximo_contato: txt(f, "proximo_contato", 10) };
  const { data, error } = id ? await sb().from("leads_toques").update(dados).eq("id", id).select("id") : await sb().from("leads_toques").insert({ ...dados, lead_id: leadId, criado_por: porNome }).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui salvar o toque. Recarregue a página e tente de novo.");
}
export async function excluirToque(id: string) {
  const { data, error } = await sb().from("leads_toques").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui excluir. Recarregue a página e tente de novo.");
}

/** Mapa formulário do Respondi → funil. */
export async function salvarFormulario(formId: string, funil: string, nome: string | null, ativo: boolean) {
  const id = formId.trim();
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) throw new Error("O código do formulário é a parte final do link do Respondi (ex.: 5KUUbsp3).");
  const { data, error } = await sb().from("respondi_formularios").upsert({ form_id: id, funil, nome: nome?.trim() || null, ativo }).select("form_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui salvar o formulário.");
}
export async function excluirFormulario(formId: string) {
  const { data, error } = await sb().from("respondi_formularios").delete().eq("form_id", formId).select("form_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui excluir.");
}

/** A Camilla marca a aplicação/proposta como revisada. */
export async function marcarRevisado(id: string, revisado: boolean) {
  const { data, error } = await sb().from("leads").update({ revisado_em: revisado ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não consegui marcar. Recarregue a página e tente de novo.");
}

export async function moverLead(id: string, etapa: EtapaLead, motivo?: string) {
  const agora = new Date().toISOString();
  const { data, error } = await sb().from("leads").update({ etapa, etapa_em: agora, updated_at: agora, motivo_perda: etapa === "Perdido" ? (motivo?.trim().slice(0, 300) || null) : null }).eq("id", id).select("id");
  if (error) throw new Error(error.message.includes("crivo") ? AVISO_CRIVO : error.message);
  if (!data?.length) throw new Error("Não consegui mover. Recarregue a página e tente de novo.");
}

/** Depois de registrar a venda: o lead fica como Fechou e guarda o portal criado. */
export async function fecharLead(id: string, portalId: string) {
  const agora = new Date().toISOString();
  await sb().from("leads").update({ etapa: "Fechou", portal_id: portalId, etapa_em: agora, updated_at: agora }).eq("id", id);
}

/** Funil dos leads criados no período. "Chegaram até" soma a etapa e as seguintes; perdidos ficam à parte. */
export function funil(leads: Lead[], periodo: Periodo) {
  const { de, ate } = intervalo(periodo);
  const l = leads.filter((x) => { const d = chaveDia(x.created_at); return (!de || d >= de) && d <= ate; });
  const n = (e: EtapaLead) => l.filter((x) => x.etapa === e).length;
  const soma = (es: EtapaLead[], campo: "valor_estimado" = "valor_estimado") => l.filter((x) => es.includes(x.etapa)).reduce((s, x) => s + (Number(x[campo]) || 0), 0);
  const chegaram = {
    Novo: n("Novo") + n("Conversando") + n("Proposta") + n("Fechou"),
    Conversando: n("Conversando") + n("Proposta") + n("Fechou"),
    Proposta: n("Proposta") + n("Fechou"),
    Fechou: n("Fechou"),
  };
  const conversao = (de: keyof typeof chegaram, para: keyof typeof chegaram) => (chegaram[de] ? Math.round((chegaram[para] / chegaram[de]) * 100) : null);
  return {
    total: l.length, perdidos: n("Perdido"), chegaram,
    conversao: { Conversando: conversao("Novo", "Conversando"), Proposta: conversao("Conversando", "Proposta"), Fechou: conversao("Proposta", "Fechou"), geral: conversao("Novo", "Fechou") },
    valorAberto: soma(["Novo", "Conversando", "Proposta"]), valorFechado: soma(["Fechou"]),
  };
}

export const atrasado = (l: Lead) => !!l.proximo_contato && l.etapa !== "Fechou" && l.etapa !== "Perdido" && l.proximo_contato < hojeChave();

export const linkWhatsapp = (tel: string | null) => {
  const d = (tel ?? "").replace(/\D/g, "");
  return d.length >= 10 ? `https://wa.me/${d.length <= 11 ? `55${d}` : d}` : null;
};
