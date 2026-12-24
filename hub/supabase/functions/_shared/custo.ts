// Custo medido por análise (regra 5 da Camilla, 23/12/2026): toda chamada de IA do Hub registra loja, análise,
// modelo e tokens em analise_custos; o custo estimado sai no banco pela tabela modelo_precos (um lugar só para o preço).
// Nunca derruba a análise: se o registro falhar, só avisa no log.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AsyncLocalStorage } from "node:async_hooks";

// A loja da análise em andamento, para a chamada de IA que fica num ajudante sem o portal à mão.
const contexto = new AsyncLocalStorage<{ portal_id: string | null }>();
/** A loja da análise em andamento (ou null). */
export function contextoAtual(): string | null {
  return contexto.getStore()?.portal_id ?? null;
}
export function comLoja<T>(portal_id: string | null | undefined, fn: () => Promise<T>): Promise<T> {
  return contexto.run({ portal_id: portal_id || null }, fn);
}

type Uso = {
  input_tokens?: number | null; output_tokens?: number | null;
  cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null;
} | null | undefined;

// deno-lint-ignore no-explicit-any
let cliente: any = null;
// deno-lint-ignore no-explicit-any
function sb(): any {
  cliente ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  return cliente;
}

export type RegistroCusto = {
  portal_id?: string | null; analise: string; etapa?: string | null;
  /** O modelo que de fato respondeu (msg.model), que pode ser o de reserva. */
  modelo?: string | null; uso: Uso; lote?: boolean; detalhe?: Record<string, unknown>;
};

export async function registrarCusto(r: RegistroCusto) {
  try {
    const u = r.uso ?? {};
    const uuid = (x: string | null | undefined) => (x && /^[0-9a-f-]{36}$/i.test(x) ? x : null);
    const { error } = await sb().from("analise_custos").insert({
      portal_id: uuid(r.portal_id) ?? uuid(contexto.getStore()?.portal_id) ?? null, analise: r.analise, etapa: r.etapa ?? null, modelo: r.modelo ?? "desconhecido",
      entrada: u.input_tokens ?? 0, saida: u.output_tokens ?? 0,
      cache_leitura: u.cache_read_input_tokens ?? 0, cache_escrita: u.cache_creation_input_tokens ?? 0,
      lote: !!r.lote, detalhe: r.detalhe ?? {},
    });
    if (error) console.warn("custo: não registrou", error.message);
  } catch (e) {
    console.warn("custo: não registrou", (e as Error).message);
  }
}
