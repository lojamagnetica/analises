// Contrato de Foco: a partir da Solução do Diagnóstico (resultado Nº 1, frase e escolha da Camilla), escreve o
// foco curto, o resultado de 90 dias, o indicador e os 4 fundamentos da ficha da loja. O "Aplicar" do Diagnóstico
// chama esta função e leva o contrato para a ficha (só nos campos vazios). Só quem monta (Camilla e CS) chama.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { comLoja, registrarCusto } from "../_shared/custo.ts";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CHAVE = Deno.env.get("ANTHROPIC_API_KEY");
const MODELO = "claude-opus-5-5";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

const FUNDAMENTOS = [
  "01.1 Indicadores", "01.2 Curva ABC", "01.3 Estoque com giro", "01.4 Metas",
  "02.1 Papéis e combinados", "02.2 Rotina diária", "02.3 Atendimento padrão", "02.4 Reunião semanal",
  "03.1 Carteira de clientes", "03.2 Pós-venda", "03.3 Recompra", "03.4 Ações estratégicas",
  "04.1 Perfil magnético", "04.2 Calendário estratégico", "04.3 Vitrine", "04.4 Atrair clientes novos",
];
const t = { type: "string" };
const ESQUEMA = {
  type: "object", additionalProperties: false, required: ["foco_curto", "resultado_n1", "indicador", "fundamentos"],
  properties: { foco_curto: t, resultado_n1: t, indicador: t, fundamentos: { type: "array", items: { type: "string", enum: FUNDAMENTOS } } },
};
const TAREFA = [
  "Escreva o Contrato de Foco da ficha desta loja, tirado da Solução do Diagnóstico abaixo. Português do Brasil, na linguagem da cliente, simples e direto.",
  "foco_curto: uma linha de até 90 caracteres para o Início, logo abaixo do nome da loja. Ex.: \"Faturar R$ 30 mil por mês com as vendas registradas no Hub\".",
  "resultado_n1: uma frase completa de até 175 caracteres com o resultado e o prazo de 90 dias. Ex.: \"Faturar R$ 30 mil por mês, com 100% das vendas registradas no Hub e o crediário controlado, até o fim de janeiro/2027.\"",
  "indicador: \"início · hoje · meta\" com os números da Solução. Ex.: \"R$ 16.980 (outubro) · R$ 16.980 · R$ 30 mil por mês\".",
  "fundamentos: exatamente os 4 fundamentos do método mais ligados ao foco.",
  "Quem lê é a dona da loja: fale com ela na segunda pessoa (\"você\"), nunca pelo nome dela em terceira pessoa (ex.: \"sem tudo passar por você\", e não \"sem tudo passar pela Fulana\"). O nome da equipe pode aparecer.",
  "Não invente números: use só os que estão na Solução.",
].join("\n");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);
  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
  // O próprio Hub também chama (jornada depois da liberação do Diagnóstico), com a chave interna "diagnostico".
  const interno = req.headers.get("x-hub-interno");
  let liberado = false;
  if (interno) {
    const { data } = await admin.from("chaves_internas").select("valor").eq("nome", "diagnostico").maybeSingle();
    liberado = !!data?.valor && data.valor.length >= 32 && data.valor === interno;
  }
  if (!liberado) {
    const usuario = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: monta } = await usuario.rpc("pode_montar");
    if (monta !== true) return json({ erro: "Só a Camilla e a CS usam o agente do Diagnóstico." }, 403);
  }
  if (!CHAVE) return json({ erro: "Falta a chave do Claude no Supabase." }, 412);
  const { portal_id, salvar } = await req.json().catch(() => ({}));
  if (!portal_id) return json({ erro: "Informe a loja." }, 400);

  const { data: prep } = await admin.from("diagnostico_preparo").select("solucao, escolha, guia").eq("portal_id", portal_id).maybeSingle();
  const s = prep?.solucao as Record<string, unknown> | null;
  const g = prep?.guia as { mapa?: unknown; resumo?: { frase?: string } } | null;
  if (!s && !g) return json({ erro: "Esta loja ainda não tem a Solução montada." }, 400);
  // O guia (padrão novo) traz o Mapa de Ouro com o Resultado Nº 1 já ajustado depois das respostas da loja.
  const material = JSON.stringify({ escolha: prep?.escolha, frase: s?.frase ?? g?.resumo?.frase, resultado1: s?.resultado1, solucao: s?.solucao, pdf: s?.pdf, mapa_de_ouro: g?.mapa });

  try {
    const client = new Anthropic({ apiKey: CHAVE });
    const msg = await client.messages.create({
      model: MODELO, max_tokens: 2000,
      messages: [{ role: "user", content: `${TAREFA}\n\nSolução do Diagnóstico:\n${material}` }],
      // @ts-ignore: saída estruturada
      output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } },
    }) as Anthropic.Message;
    await registrarCusto({ portal_id: portal_id, analise: "contrato_de_foco", etapa: null, modelo: msg.model, uso: msg.usage });
    const bloco = msg.content.find((b) => b.type === "text");
    if (!bloco || bloco.type !== "text") return json({ erro: "O Claude não devolveu o contrato." }, 502);
    const c = JSON.parse(bloco.text);
    const contrato = { ...c, foco_curto: String(c.foco_curto ?? "").slice(0, 90), fundamentos: (c.fundamentos ?? []).slice(0, 4) };
    // Só a chamada interna grava direto na ficha, e só nos campos vazios (o que a Camilla já escreveu fica).
    if (salvar && liberado) {
      const { data: f } = await admin.from("fichas").select("foco_curto, resultado_n1, indicador, fundamentos_trabalhando").eq("portal_id", portal_id).maybeSingle();
      const x: Record<string, unknown> = {};
      if (!f?.foco_curto?.trim() && contrato.foco_curto?.trim()) x.foco_curto = contrato.foco_curto.trim();
      if (!f?.resultado_n1?.trim() && contrato.resultado_n1?.trim()) x.resultado_n1 = contrato.resultado_n1.trim();
      if (!f?.indicador?.trim() && contrato.indicador?.trim()) x.indicador = contrato.indicador.trim();
      if (!(f?.fundamentos_trabalhando ?? []).length && contrato.fundamentos?.length) x.fundamentos_trabalhando = contrato.fundamentos;
      if (Object.keys(x).length) await admin.from("fichas").update({ ...x, updated_at: new Date().toISOString() }).eq("portal_id", portal_id);
    }
    return json({ contrato });
  } catch (e) {
    return json({ erro: `Não deu para montar o contrato agora: ${(e as Error).message}` }, 502);
  }
});
