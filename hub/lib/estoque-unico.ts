"use client";

// A porta de leitura da fonte única do estoque. Por enquanto só a equipe vê (até a ativação de janeiro):
// para a loja, e em "ver como a loja", a função devolve null e a tela de hoje continua igual.
import { supabaseBrowser } from "@/lib/supabase/client";
import { lerComoLoja } from "@/lib/hub";
import type { EstoqueUnico } from "@/lib/estoque-unico-calculo";

export async function buscarEstoqueUnico(portalId: string, loja = ""): Promise<EstoqueUnico | null> {
  if (lerComoLoja()) return null;
  const { data, error } = await supabaseBrowser().rpc("estoque_unico", { p_portal: portalId, p_loja: loja });
  // Falha não vira "vale o número antigo": a tela mostra o erro e o "Tentar de novo".
  if (error) throw new Error(error.message);
  return data && Array.isArray((data as EstoqueUnico).vigentes) ? (data as EstoqueUnico) : null;
}
