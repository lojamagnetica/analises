// Gasto das fotos automáticas (manequim invisível) no mês, visto pela equipe. A trava é da função `foto-manequim`,
// que lê a mesma configuração (hub_config `fotos_tratadas`) e o mesmo uso (`loja_fotos_peca_uso`).
import { supabaseBrowser } from "@/lib/supabase/client";

const sb = () => supabaseBrowser();

export type Cota = { por_loja: number; lojas: Record<string, number>; teto: number };
export const COTA_PADRAO: Cota = { por_loja: 30, lojas: {}, teto: 810 };
/** Preço do Google por imagem (gemini-3-pro-image, 1K/2K), em dólar. */
export const DOLAR_POR_FOTO = 0.134;

/** O começo do mês em Recife (UTC-3). */
export function inicioDoMes(agora = new Date()) {
  const r = new Date(agora.getTime() - 3 * 36e5);
  return new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), 1, 3)).toISOString();
}

export async function buscarFotosAutomaticas() {
  const s = sb();
  const [cfg, lojas] = await Promise.all([
    s.from("hub_config").select("valor").eq("chave", "fotos_tratadas").maybeSingle(),
    s.from("portais").select("id, loja").eq("ativo", true).order("loja"),
  ]);
  if (cfg.error || lojas.error) throw new Error("Não consegui abrir as fotos automáticas agora.");
  // De mil em mil: o banco devolve no máximo mil linhas por vez.
  const usos: Record<string, number> = {}; let total = 0;
  for (let de = 0; ; de += 1000) {
    const { data, error } = await s.from("loja_fotos_peca_uso").select("id, portal_id").gte("created_at", inicioDoMes()).order("id").range(de, de + 999);
    if (error) throw new Error("Não consegui contar as fotos do mês.");
    for (const u of data ?? []) { usos[u.portal_id] = (usos[u.portal_id] ?? 0) + 1; total++; }
    if ((data ?? []).length < 1000) break;
  }
  const cota: Cota = { ...COTA_PADRAO, ...((cfg.data?.valor ?? {}) as Partial<Cota>) };
  return { cota, usos, total, lojas: (lojas.data ?? []) as { id: string; loja: string }[] };
}

export async function salvarCota(valor: Cota) {
  const { data, error } = await sb().from("hub_config").upsert({ chave: "fotos_tratadas", valor, updated_at: new Date().toISOString() }).select("chave");
  if (error || !data?.length) throw new Error("Não consegui salvar. Tente de novo.");
}
