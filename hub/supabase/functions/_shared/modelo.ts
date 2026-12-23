// Modelo certo por tarefa (regra 2 da Camilla, 23/12/2026), em piloto: a chave hub_config "modelos_piloto" diz,
// por análise, qual modelo roda e em quais lojas (só as do piloto mudam; as outras seguem no modelo de sempre).
// Com "comparar" ligado, a PRIMEIRA chamada de cada análise em cada loja do piloto roda nos dois modelos sobre a
// mesma entrada (uma vez só): o resultado que vale é o do modelo de sempre, o novo fica guardado em
// analise_comparacoes para a Camilla comparar custo e qualidade. Depois disso, o piloto usa o modelo novo.
import { createClient } from "npm:@supabase/supabase-js@2";
import { comLoja, contextoAtual, registrarCusto } from "./custo.ts";

type Config = { portais?: string[]; modelos?: Record<string, string>; comparar?: boolean };
type Msg = { model: string; usage?: unknown; content: unknown[]; stop_reason?: string | null };

// deno-lint-ignore no-explicit-any
let cliente: any = null;
// deno-lint-ignore no-explicit-any
function sb(): any {
  cliente ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  return cliente;
}
let cache: { em: number; cfg: Config } | null = null;
async function config(): Promise<Config> {
  if (cache && Date.now() - cache.em < 60_000) return cache.cfg;
  const { data } = await sb().from("hub_config").select("valor").eq("chave", "modelos_piloto").maybeSingle();
  cache = { em: Date.now(), cfg: (data?.valor ?? {}) as Config };
  return cache.cfg;
}

/** O pedido de reserva (fallback no servidor) só vale para Opus e Sonnet; o Haiku não tem e recusa o parâmetro. */
export function reserva(modelo: string): Record<string, unknown> {
  return /haiku/i.test(modelo) ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
}

const texto = (m: Msg | null) => {
  const b = (m?.content ?? []).find((x) => (x as { type?: string }).type === "text") as { text?: string } | undefined;
  return b?.text ?? null;
};

/** Faz a chamada com o modelo que vale para esta análise e esta loja (e, no piloto, a comparação uma vez). */
export async function chamarComPiloto<T extends Msg>(o: {
  analise: string; etapa?: string | null; portal_id?: string | null; padrao: string;
  chamar: (modelo: string) => Promise<T>;
}): Promise<T> {
  const portal = o.portal_id ?? contextoAtual() ?? null;
  let cfg: Config = {};
  try { cfg = await config(); } catch { /* sem a chave, segue no modelo de sempre */ }
  const novo = portal && (cfg.portais ?? []).includes(portal) ? cfg.modelos?.[o.analise] : undefined;
  if (!novo || novo === o.padrao) return o.chamar(o.padrao);
  if (cfg.comparar) {
    const { data: ja } = await sb().from("analise_comparacoes").select("id").eq("portal_id", portal).eq("analise", o.analise).limit(1);
    if (!(ja ?? []).length) {
      const [atual, outro] = await Promise.all([o.chamar(o.padrao), o.chamar(novo).catch((e: Error) => e)]);
      const m2 = outro instanceof Error ? null : outro;
      // A chamada extra é custo de comparação: entra na tela marcada assim.
      if (m2) await comLoja(portal, () => registrarCusto({ portal_id: portal, analise: o.analise, etapa: o.etapa ?? null, modelo: m2.model, uso: m2.usage as never, detalhe: { comparacao: true } }));
      await sb().from("analise_comparacoes").insert({
        portal_id: portal, analise: o.analise, etapa: o.etapa ?? null, modelo_atual: atual.model, modelo_novo: m2?.model ?? novo,
        saida_atual: texto(atual), saida_nova: m2 ? texto(m2) : null, erro_novo: outro instanceof Error ? outro.message.slice(0, 500) : null,
        uso_atual: atual.usage ?? null, uso_novo: m2?.usage ?? null,
      });
      return atual;
    }
  }
  return o.chamar(novo);
}
