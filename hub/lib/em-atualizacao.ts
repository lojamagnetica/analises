// Selo "⟳ Em atualização": a equipe liga por superfície do portal (qualquer loja), sem deploy.
// Fonte única: portal_em_atualizacao. O selo nunca esconde o dado; desligado, some.
import { supabaseBrowser } from "@/lib/supabase/client";

export type Superficie = { id: string; nome: string; onde: string[] };

/** As superfícies que podem levar o selo, com onde ele aparece na visão da loja. */
export const SUPERFICIES: Superficie[] = [
  { id: "campeoes_ranking", nome: "Campeões de vendas e ranking de vendedoras", onde: ["Início › ranking de vendas do mês", "Diagnóstico do estoque (/estoque) › Campeões", "Envios › Ranking da semana"] },
  { id: "saudacao", nome: "Saudação do Início", onde: ["Início › topo (\"Que bom ter você aqui…\")"] },
  { id: "metas_vendedoras", nome: "Metas das vendedoras", onde: ["Início › Seu time no mês", "Fechamento de caixa › Por vendedora no mês", "Mural › Meta da semana por vendedora"] },
  { id: "mural", nome: "Mural", onde: ["Mural (/mural) › topo"] },
  { id: "paginas_vendedoras", nome: "Páginas individuais das vendedoras", onde: ["Pessoas › ficha de cada vendedora (/pessoas/pessoa)"] },
  { id: "estoque_parados", nome: "Produtos parados (Diagnóstico do estoque)", onde: ["Diagnóstico do estoque (/estoque) › Produtos parados"] },
  { id: "caixa_boletos", nome: "Linha de boletos do caixa", onde: ["Fechamento de caixa › Boletos do mês"] },
  { id: "total_mes", nome: "Total do mês", onde: ["Fechamento de caixa › Total do mês", "Início › Seu mês"] },
];

export type Marca = { portal_id: string; superficie: string; loja: string; ligado: boolean; nota: string | null; ligado_em: string };

// Uma busca por portal, dividida por todos os selos da tela; a equipe ao mudar avisa e todos releem.
const cache = new Map<string, Promise<Marca[]>>();
const ouvintes = new Set<() => void>();

export function buscarMarcas(portalId: string): Promise<Marca[]> {
  let p = cache.get(portalId);
  if (!p) {
    p = (async () => {
      const { data, error } = await supabaseBrowser().from("portal_em_atualizacao").select("portal_id, superficie, loja, ligado, nota, ligado_em").eq("portal_id", portalId).eq("ligado", true);
      if (error) return [];
      return (data ?? []) as Marca[];
    })();
    cache.set(portalId, p);
  }
  return p;
}

export function ouvirMarcas(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; }
export function marcasMudaram() { cache.clear(); ouvintes.forEach((f) => f()); }

/** O selo aparece? Marca sem loja vale em toda visão; marca de uma loja, na visão dela e na das lojas juntas. */
export function marcaAtiva(marcas: Marca[], superficie: string, lojaFoco: string): Marca | null {
  return marcas.find((m) => m.ligado && m.superficie === superficie && (!m.loja || !lojaFoco || m.loja === lojaFoco)) ?? null;
}

/** Liga ou desliga (desligar só marca ligado = false: nada se apaga). Confere o retorno. */
export async function marcar(portalId: string, superficie: string, loja: string, ligado: boolean, nota = ""): Promise<string | null> {
  const db = supabaseBrowser();
  const { data: u } = await db.auth.getUser();
  const { data, error } = await db.from("portal_em_atualizacao")
    .upsert({ portal_id: portalId, superficie, loja, ligado, nota: nota.trim() || null, ligado_por: u.user?.id ?? null, ...(ligado ? { ligado_em: new Date().toISOString() } : {}) }, { onConflict: "portal_id,superficie,loja" })
    .select("superficie");
  if (error) return error.message;
  if (!data?.length) return "Nada mudou. Confira se você está entrando como equipe.";
  marcasMudaram();
  return null;
}
