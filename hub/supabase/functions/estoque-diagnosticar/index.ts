// Diagnóstico do estoque (interno, só a equipe vê). A IA recebe só o resumo calculado da extração completa (estoque_extracoes.resumo),
// nunca o arquivo. Antes de cada chamada, confere o teto da rodada e para ANTES de estourar. Falhou: registra e para, sem tentar de novo.
// Quem chama: o banco (x-aviso) ou a equipe. Corpo: { id, rodada }.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { registrarCusto } from "../_shared/custo.ts";
import { emPortugues, itensDesconhecidos, naoConferidos, paradoSemBase, textosDe } from "../_shared/estoque-conferencia.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!, SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const MODELO = "claude-opus-5-5";
const MAX_SAIDA = 12000;
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-aviso", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const t = { type: "string" };
const obj = (p: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(p), properties: p });
const lista = (items: unknown) => ({ type: "array", items });
const ESQUEMA = obj({
  saude: obj({ veredito: { type: "string", enum: ["saudavel", "atencao", "critico", "sem_base"] }, porque: t }),
  parado: obj({ texto: t, onde: lista(obj({ nome: t, texto: t })) }),
  encalhadas: lista(obj({ nome: t, texto: t })),
  marca: obj({ texto: t, itens: lista(obj({ nome: t, texto: t })) }),
  repor: obj({ texto: t, itens: lista(obj({ nome: t, texto: t })) }),
  acoes: lista(obj({ movimento: { type: "string", enum: ["exposicao", "desejo", "oferta"] }, itens: lista(t), acao: t })),
  limites: lista(t),
});

const SISTEMA = `Você analisa o estoque de uma loja de moda para a equipe da mentoria Loja Magnética. Você recebe o resumo já calculado por código a partir do relatório inteiro da loja. Você não faz conta: você lê os números e diz o que eles significam para a loja.

REGRAS DOS NÚMEROS
- Use só números que estão no resumo, escritos como estão (R$ pode ser arredondado para o real inteiro; percentual, como está). Nunca some, subtraia, divida ou estime. Se o número que você queria não está no resumo, não cite.
- Percentuais ("pct") são sobre o valor total do estoque, no preço indicado em "valor_em".
- Nomes de produto, categoria, marca e fornecedor: copie exatamente como estão no resumo, inteiros.

O QUE RESPONDER
1. saude: o estoque está saudável ou não, e o porquê em números. Use o que houver: parados (% do valor), cobertura em meses, tempo desde a última entrada. Sem histórico de vendas por produto e sem data de entrada, o veredito é "sem_base" e o texto diz o que falta e o que dá para ver (onde o dinheiro está).
2. parado: quanto está parado em R$ e % e onde (categoria; sem categoria, fornecedor ou marca se houver; sem nenhum, os produtos). Sem histórico de vendas ("vendas.tem" falso), escreva claramente que não dá para afirmar o que está parado e por quê, e deixe "onde" vazio.
3. encalhadas: as linhas ou produtos encalhados que mais prendem dinheiro, com peças e R$. Sem histórico de vendas, só pode falar de peças antigas (tempo desde a última entrada), se o relatório trouxer a data; senão, lista vazia.
4. marca: SÓ se "tem.marca" for verdadeiro. Se for falso, texto = "O relatório não traz a marca." seguido da leitura por categoria (ou, se também não houver categoria, dizendo isso), e itens vazios. Nunca deduza marca pelo nome do produto nem troque fornecedor por marca.
5. repor: o que não pode faltar (lista "repor": vendeu bem e tem pouco). Sem histórico de vendas, diga que não dá para afirmar e deixe itens vazios.
6. acoes: ações de giro para os itens parados reais, no método da casa: exposicao (mudar de lugar, vitrine, look montado, prova), desejo (conteúdo, lançamento de look, mensagem da vendedora para a carteira dela), oferta (só depois dos dois primeiros, com começo e fim, para o que está parado há mais tempo). Cada ação cita os itens pelo nome exato. Sem histórico de vendas, ligue as ações só ao que tem data de entrada antiga; sem isso, lista vazia. Não proponha percentual de desconto nem meta de venda.
7. limites: o que este relatório não permite afirmar (ex.: não traz marca, histórico de vendas curto, sem preço de venda, categoria em branco em parte das peças).

CUIDADOS
- "vendas.janela_curta" verdadeiro: o parado foi medido em poucos dias. Diga o período e trate como indício, nunca como certeza; não chame de crítico só por isso.
- "vendas.dias_cobertos" menor que "vendas.dias": o Hub só tem vendas por produto desses dias, com buracos no período. Diga os dois números.
- "vendas.base" = "coluna do relatório": a venda é o acumulado do sistema da loja até a data do relatório, sem a data de início ("sem_inicio"). Diga isso sempre que falar de parado e trate como indício, nunca como certeza.
- Todo texto que cita parado diz o período das vendas comparadas.
- "vendas.tem" falso: escreva o motivo que está em "vendas.motivo" e não cite nenhum número de parado, encalhado ou reposição. Nesse caso, para dizer onde o dinheiro está, use "o produto com mais dinheiro em estoque", nunca "dinheiro parado".
- Categoria "Sem nome no relatório": são peças sem categoria no cadastro. Diga que o cadastro precisa ser completado; não adivinhe o que são.
- "unidades" preenchido: a loja mistura metro, quilo e peça. Nunca fale em total de peças; fale de cada unidade.
- Português do Brasil, simples e direto, frases curtas, palavras do dia a dia. Nunca use "balcão", "composição", "refino", "sobras" nem travessão. Fale das peças e do estoque, nunca acuse a dona ou o time.`;

type Extracao = Record<string, unknown> & { id: string; portal_id: string; status: string; vigente: boolean; resumo: Record<string, unknown> };

const dadosDe = (x: Extracao) => ({ data_do_relatorio: x.data, loja: x.loja || null, colunas_do_relatorio: x.colunas, produtos: x.produtos, pecas: x.pecas, preco_de_custo: x.custo, preco_de_venda: x.venda, unidades: x.unidades, itens_com_saldo_negativo: x.negativos, ...x.resumo });

/** Confere o texto da IA contra o resumo e acerta o formato dos números. Nada aqui chama a IA. */
// deno-lint-ignore no-explicit-any
function conferir(bruta: any, x: Extracao, dados: unknown) {
  // Os nomes de produto (nome, itens) ficam exatamente como no relatório.
  // deno-lint-ignore no-explicit-any
  const acertar = (v: any, k = ""): any => typeof v === "string" ? (k === "nome" || k === "itens" ? v : emPortugues(v, dados)) : Array.isArray(v) ? v.map((i) => acertar(i, k)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([c, i]) => [c, acertar(i, c)])) : v;
  const { avisos: _antes, ...resto } = bruta;
  const a = acertar(resto);
  // Trava em código: sem coluna de marca, nenhuma marca aparece, mesmo que a IA escreva.
  const tem = (x.resumo.tem ?? {}) as Record<string, boolean>;
  if (!tem.marca) a.marca.itens = [];
  const semVendas = !(x.resumo.vendas as { tem?: boolean } | undefined)?.tem;
  if (semVendas) { a.parado.onde = []; a.repor.itens = []; if (!tem.entrada) a.encalhadas = []; }
  const itens = [...a.parado.onde, ...a.encalhadas, ...a.marca.itens, ...a.repor.itens].map((i: { nome: string }) => i.nome).concat(a.acoes.flatMap((i: { itens: string[] }) => i.itens));
  const avisos = [...naoConferidos(textosDe(a).join("\n"), dados).map((n) => `número que não está no resumo: ${n}`), ...itensDesconhecidos(itens, dados).map((n) => `item que não está no resumo: ${n}`), ...(semVendas && !tem.entrada ? paradoSemBase(textosDe(a).join("\n")).map((f) => `fala em parado sem histórico de vendas que feche: ${f}`) : [])];
  return { analise: { ...a, avisos }, analise_status: avisos.length ? "com_aviso" : "conferida", analise_motivo: null };
}

async function diagnosticar(admin: SupabaseClient, x: Extracao, rodada: string) {
  const marcar = async (c: Record<string, unknown>) => { const { error } = await admin.from("estoque_extracoes").update({ ...c, analise_em: new Date().toISOString(), rodada }).eq("id", x.id); if (error) console.error("diagnóstico do estoque", error.message); };
  try {
    const chave = Deno.env.get("ANTHROPIC_API_KEY");
    if (!chave) throw new Error("a chave da IA não está configurada");
    const dados = dadosDe(x);
    // Só o resumo, sem tentar de novo: uma falha fica registrada e para.
    const client = new Anthropic({ apiKey: chave, maxRetries: 0 });
    const msg = await client.beta.messages.stream({
      model: MODELO, max_tokens: MAX_SAIDA, system: SISTEMA,
      // @ts-ignore: output_config pode não estar no tipo desta versão do SDK
      output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA } },
      messages: [{ role: "user", content: `Resumo calculado do estoque:\n${JSON.stringify(dados)}` }],
    }).finalMessage();
    await registrarCusto({ portal_id: x.portal_id, analise: "estoque_diagnostico", etapa: "diagnostico", modelo: msg.model, uso: msg.usage, detalhe: { rodada, extracao: x.id } });
    if (msg.stop_reason !== "end_turn") throw new Error(`a resposta não terminou (${msg.stop_reason})`);
    const a = JSON.parse(msg.content.map((c) => (c.type === "text" ? c.text : "")).join(""));
    await marcar(conferir(a, x, dados));
  } catch (e) {
    await marcar({ analise_status: "falhou", analise_motivo: (e as Error).message.slice(0, 400) });
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(URL_SB, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: cfg } = await admin.rpc("push_config");
    const aviso = String(cfg?.aviso_chave ?? "");
    if (!aviso || req.headers.get("x-aviso") !== aviso) {
      const usuario = createClient(URL_SB, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: equipe } = await usuario.rpc("is_equipe");
      if (!equipe) return json({ erro: "Só a equipe roda o Diagnóstico do estoque." }, 403);
    }
    const b = await req.json().catch(() => ({}));
    const rodada = String(b?.rodada ?? "");
    if (!b?.id || !rodada) return json({ erro: "falta a extração ou a rodada" }, 400);
    const { data: x } = await admin.from("estoque_extracoes").select("*").eq("id", b.id).maybeSingle();
    if (!x || x.status !== "completa" || !x.vigente || !x.resumo) return json({ erro: "o diagnóstico só sai de leitura completa e vigente" }, 409);
    // Refaz só a conferência do texto que já existe: sem IA e sem custo.
    if (b?.reconferir) {
      if (!x.analise || x.analise_status === "analisando") return json({ erro: "ainda não há texto para conferir" }, 409);
      const c = conferir(x.analise, x as Extracao, dadosDe(x as Extracao));
      const { error } = await admin.from("estoque_extracoes").update(c).eq("id", x.id);
      if (error) throw new Error(error.message);
      return json({ status: c.analise_status, avisos: c.analise.avisos });
    }
    // Teto da rodada: para e avisa ANTES de estourar. A pior conta desta chamada é a saída inteira mais o resumo.
    const [{ data: regra }, { data: gasto }, { data: preco }] = await Promise.all([
      admin.from("hub_config").select("valor").eq("chave", "estoque_regra_unica").single(),
      admin.rpc("estoque_gasto_rodada", { p_rodada: rodada }),
      admin.from("modelo_precos").select("entrada, saida").eq("modelo", MODELO).single(),
    ]);
    const teto = Number(rodada.startsWith("semana") ? regra?.valor?.teto_semanal : regra?.valor?.teto_grande);
    const tokens = (SISTEMA.length + JSON.stringify(x.resumo).length) / 2.5 + 2000;
    const pior = (tokens * Number(preco?.entrada) + MAX_SAIDA * Number(preco?.saida)) / 1e6;
    if (!(teto > 0) || gasto == null || !(pior > 0)) return json({ erro: "não deu para conferir o teto de custo: nada foi chamado" }, 409);
    if (Number(gasto) + pior > teto) {
      const motivo = `parado antes do teto: a rodada já gastou US$ ${Number(gasto).toFixed(2)} de US$ ${teto.toFixed(2)}`;
      await admin.from("estoque_extracoes").update({ analise_status: "teto", analise_motivo: motivo }).eq("id", x.id);
      return json({ erro: motivo }, 409);
    }
    // Uma chamada por vez para a mesma extração.
    const { data: minha } = await admin.from("estoque_extracoes").update({ analise_status: "analisando", analise_motivo: null }).eq("id", x.id).or("analise_status.is.null,analise_status.neq.analisando").select("id");
    if (!minha?.length) return json({ erro: "o diagnóstico desta leitura já está rodando" }, 409);
    // @ts-ignore: EdgeRuntime existe nas Edge Functions do Supabase
    EdgeRuntime.waitUntil(diagnosticar(admin, x as Extracao, rodada));
    return json({ ok: true, gasto_ate_aqui: gasto }, 202);
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
