"use client";

// O mapa do Club Lojas Magnéticas para quem ainda não abre os outros fundamentos: só nomes e descrições (club_mapa, no banco).
import { supabaseBrowser } from "@/lib/supabase/client";

/** O fundamento onde mora o programa Calendário Estratégico 2027. */
export const FUNDAMENTO_DO_CALENDARIO = "04.2";
/** Endereço da página de apresentação e venda do Club. Vazio = os botões "Conhecer o Club" não aparecem. */
export const PAGINA_DO_CLUB = "";
export type ModuloDoMapa = { id: string; titulo: string; promessa: string | null; fundamentos: { codigo: string; titulo: string; promessa: string | null }[]; bonus: string[] };

/** null = quem está logado não tem acesso ao programa. */
export async function buscarMapa(): Promise<ModuloDoMapa[] | null> {
  const { data, error } = await supabaseBrowser().rpc("club_mapa");
  if (error) throw new Error(error.message);
  return (data as ModuloDoMapa[] | null) ?? null;
}
