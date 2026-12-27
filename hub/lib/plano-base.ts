// Os 3 blocos que abrem o Plano Mensal (método da Camilla). Nenhum dado próprio: cada bloco LÊ da fonte única.
//  a) Esse mês no ano passado: venda_do_mes (caixa → relatório → Diagnóstico), campeões por categoria do período
//     e as ações daquele mês (campanhas da loja e ações ativadas) com o resultado; REPETIR/TROCAR fica em
//     loja_plano_mes.dados.acoes_passadas (o mesmo campo do Planeje).
//  b) Meta do mês: proposta = ano passado + 20%, com a conta; a meta que vale é metaDoPlano (a mesma das outras telas).
//  c) Estoque de hoje: parados por categoria (mesma foto e conta do Diagnóstico) e o que chegou (Minhas compras e
//     data de entrada do relatório de estoque).
import { supabaseBrowser } from "@/lib/supabase/client";
import { fimDoMes, somarMes } from "@/lib/caixa";
import { buscarPlano, metaDoPlano, vendaDoMes, type AcaoPassada, type DadosPlano, type Resultado } from "@/lib/plano-mes";
import { buscarEstoqueDetalhe } from "@/lib/frentes";
import { hoje } from "@/lib/formato";
import { MODELOS, janelaDoModelo } from "@/lib/campanhas-modelo";

const sb = () => supabaseBrowser();
/** Categoria como nome (a mesma escrita dos parados e dos campeões). */
const nomeCat = (c: string | null | undefined) => (c?.trim() ? c.trim().toLowerCase().replace(/(^|\s)\p{L}/gu, (l) => l.toUpperCase()) : "Sem categoria");
export const CRESCIMENTO_METODO = 20;

export type CategoriaVendida = { categoria: string; pecas: number; valor: number };
export type AcaoDoAno = { titulo: string; de: string; ate: string; vendido: number | null; origem: "campanha" | "acao" | "anotada"; resultado: Resultado | "" };
export type Novidade = { categoria: string; pecas: number; valor: number | null; quando: string; fonte: string };

export async function buscarBaseDoMes(portalId: string, mes: string, loja = "") {
  const antes = somarMes(mes, -12);
  const de = `${antes}-01`, ate = fimDoMes(antes);
  const [venda, camp, plano, campanhas, ativadas, estoque, compras, doMes] = await Promise.all([
    vendaDoMes(portalId, antes, loja).catch(() => null),
    sb().rpc("campeoes_por_categoria", { p_portal: portalId, p_de: de, p_ate: ate, p_loja: loja }),
    buscarPlano(portalId, mes).catch(() => null),
    sb().from("loja_campanhas").select("nome, inicio, fim, loja").eq("portal_id", portalId).lte("inicio", ate).gte("fim", de),
    sb().from("loja_acoes").select("id, acao:acoes(titulo, inicio, venda_inicio, data_acao, fim)").eq("portal_id", portalId),
    buscarEstoqueDetalhe(portalId, loja).catch(() => null),
    sb().from("loja_compras").select("dia, categoria, pecas, valor, loja").eq("portal_id", portalId).gte("dia", somaDias(hoje(), -30)),
    // Campanhas da loja que caem NESTE mês (a campanha oficial é a loja_campanhas): viram semanas de CAMPANHA.
    sb().from("loja_campanhas").select("nome, inicio, fim, loja").eq("portal_id", portalId).lte("inicio", fimDoMes(mes)).gte("fim", `${mes}-01`),
  ]);
  const dados = (plano?.dados ?? null) as Partial<DadosPlano> | null;
  const anotadas = (dados?.acoes_passadas ?? []) as AcaoPassada[];
  const marca = (titulo: string) => anotadas.find((a) => a.titulo.trim().toLowerCase() === titulo.trim().toLowerCase())?.resultado ?? "";

  // Venda no período de cada ação (caixa da loja), o resultado que a Camilla olha para decidir repetir ou trocar.
  const vendaPeriodo = async (ini: string, fim: string) => {
    let q = sb().from("loja_caixa").select("faturamento").eq("portal_id", portalId).gte("dia", ini).lte("dia", fim);
    if (loja) q = q.eq("loja", loja);
    const { data } = await q;
    const v = (data ?? []).reduce((t, x) => t + Number(x.faturamento || 0), 0);
    return v > 0 ? Math.round(v) : null;
  };
  const acoes: AcaoDoAno[] = [];
  for (const c of (campanhas.data ?? []) as { nome: string; inicio: string; fim: string; loja: string | null }[]) {
    if (loja && c.loja && c.loja !== loja) continue;
    acoes.push({ titulo: c.nome, de: c.inicio, ate: c.fim, vendido: await vendaPeriodo(c.inicio, c.fim), origem: "campanha", resultado: marca(c.nome) });
  }
  for (const r of (ativadas.data ?? []) as unknown as { acao: { titulo: string; inicio: string; venda_inicio: string | null; data_acao: string; fim: string } | null }[]) {
    const a = r.acao;
    if (!a || a.fim < de || (a.venda_inicio ?? a.data_acao) > ate) continue;
    acoes.push({ titulo: a.titulo, de: a.venda_inicio ?? a.data_acao, ate: a.fim, vendido: await vendaPeriodo(a.venda_inicio ?? a.data_acao, a.fim), origem: "acao", resultado: marca(a.titulo) });
  }
  // Ações que a loja anotou no Planeje para aquele mês (sem registro no Hub) também aparecem, com a marcação dela.
  for (const a of anotadas) if (a.titulo.trim() && !acoes.some((x) => x.titulo.trim().toLowerCase() === a.titulo.trim().toLowerCase()))
    acoes.push({ titulo: a.titulo, de, ate, vendido: null, origem: "anotada", resultado: a.resultado });

  const cats = (camp.data ?? null) as { categorias: CategoriaVendida[]; sem_categoria: { pecas: number; valor: number }; pecas_total: number } | null;
  const meta = dados ? metaDoPlano(dados, loja) : null;
  const proposta = venda ? Math.round((venda.valor * (1 + CRESCIMENTO_METODO / 100)) / 100) * 100 : null;

  // O que chegou nos últimos 30 dias: Minhas compras e, no relatório de estoque, a data da última entrada.
  const novidades: Novidade[] = [];
  for (const c of (compras.data ?? []) as { dia: string; categoria: string | null; pecas: number | null; valor: number | null; loja?: string | null }[]) {
    if (loja && c.loja && c.loja !== loja) continue;
    novidades.push({ categoria: nomeCat(c.categoria), pecas: Number(c.pecas || 0), valor: c.valor != null ? Number(c.valor) : null, quando: c.dia, fonte: "Minhas compras" });
  }
  for (const x of estoque?.unico?.vigentes ?? []) for (const e of x.resumo.entradas_30 ?? [])
    novidades.push({ categoria: nomeCat(e.nome), pecas: e.pecas, valor: e.valor, quando: e.ate, fonte: `Relatório de estoque de ${x.data.split("-").reverse().join("/")} (data de entrada)` });
  const fotoIds = estoque?.foto?.ids ?? [];
  if (fotoIds.length) {
    const { data: entradas } = await sb().from("loja_estoque_posicao").select("categoria, quantidade, custo, ultima_entrada").in("foto_id", fotoIds).gte("ultima_entrada", somaDias(hoje(), -30)).limit(2000);
    const g = new Map<string, Novidade>();
    for (const p of (entradas ?? []) as { categoria: string | null; quantidade: number | null; custo: number | null; ultima_entrada: string }[]) {
      const k = nomeCat(p.categoria);
      const n = g.get(k) ?? { categoria: k, pecas: 0, valor: 0, quando: p.ultima_entrada, fonte: "Relatório de estoque (data de entrada)" };
      n.pecas += Number(p.quantidade || 0); n.valor = (n.valor ?? 0) + Number(p.quantidade || 0) * Number(p.custo || 0);
      if (p.ultima_entrada > n.quando) n.quando = p.ultima_entrada;
      g.set(k, n);
    }
    novidades.push(...g.values());
  }

  return {
    mesPassado: antes,
    venda, categorias: cats?.categorias ?? [], semCategoria: cats?.sem_categoria ?? { pecas: 0, valor: 0 }, pecasVendidas: cats?.pecas_total ?? 0,
    acoes, meta, proposta, crescimento: CRESCIMENTO_METODO, statusPlano: plano?.status ?? null,
    estoque: estoque ? { foto: estoque.foto, parados: estoque.parados, resumo: estoque.resumo, motivoParado: "motivoParado" in estoque ? estoque.motivoParado : null } : null,
    novidades,
    campanhasDoMes: campanhasDoMes(mes, ((doMes.data ?? []) as { nome: string; inicio: string; fim: string; loja: string | null }[]).filter((c) => !loja || !c.loja || c.loja === loja)),
    semanas: ((dados as { semanas_metodo?: Record<string, import("@/lib/plano-semanas-calculo").SemanasDaLoja> } | null)?.semanas_metodo?.[loja]) ?? null,
  };
}
export type BaseDoMes = Awaited<ReturnType<typeof buscarBaseDoMes>>;

/** Campanhas que tocam o mês: as da loja (oficiais) e as campanhas-modelo do varejo cujo ciclo cai no mês
 *  (ex.: o Despertar do Natal começa em novembro). Modelo que a loja já montou não se repete. */
function campanhasDoMes(mes: string, daLoja: { nome: string; inicio: string; fim: string }[]) {
  const ini = `${mes}-01`, fim = fimDoMes(mes), ano = Number(mes.slice(0, 4));
  const modelos = [ano, ano + 1].flatMap((a) => MODELOS.map((m) => ({ ...janelaDoModelo(m, a), nome: `${m.nome} (modelo do varejo — montar no Planejador)`, base: m.nome })))
    .filter((j) => j.inicio <= fim && j.fim >= ini && !daLoja.some((c) => c.nome.toLowerCase().includes(j.base.toLowerCase())));
  return [...daLoja.map((c) => ({ nome: c.nome, inicio: c.inicio, fim: c.fim })), ...modelos.map(({ nome, inicio, fim: f }) => ({ nome, inicio, fim: f }))];
}

function somaDias(d: string, n: number) {
  const x = new Date(`${d}T12:00:00`);
  x.setDate(x.getDate() + n);
  return x.toISOString().slice(0, 10);
}

/** REPETIR ou TROCAR uma ação do ano passado: grava no plano do mês (o mesmo campo do Planeje, sem cópia). */
export async function marcarAcaoPassada(portalId: string, mes: string, titulo: string, resultado: Resultado) {
  const { data: linha, error: e1 } = await sb().from("loja_plano_mes").select("dados").eq("portal_id", portalId).eq("mes", mes).maybeSingle();
  if (e1) throw new Error(e1.message);
  if (!linha) throw new Error("Este mês ainda não tem plano. Abra o Planeje para começar o plano do mês.");
  const dados = (linha.dados ?? {}) as Partial<DadosPlano>;
  const lista = [...(dados.acoes_passadas ?? [])];
  const i = lista.findIndex((a) => a.titulo.trim().toLowerCase() === titulo.trim().toLowerCase());
  if (i >= 0) lista[i] = { ...lista[i], resultado }; else lista.push({ titulo, resultado, obs: "" });
  const { data, error } = await sb().from("loja_plano_mes").update({ dados: { ...dados, acoes_passadas: lista }, updated_at: new Date().toISOString() })
    .eq("portal_id", portalId).eq("mes", mes).select("mes");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não gravou: nada mudou no banco.");
}
