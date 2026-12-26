"use client";

// Plano do mês: o plano de ação do mês, montado com a loja no jeito da Camilla planejar.
// 1. Meta: o mesmo mês do ano passado + 20% (a loja pode mudar). 2. O que foi feito no ano passado e se repete.
// 3. Datas especiais. 4. Produtos em destaque. 5. As 4 semanas (foco, conteúdo e exposição). Depois vai para a Camilla.
import { juntarMural } from "@/lib/mural-juntar";
import { supabaseBrowser } from "@/lib/supabase/client";
import { MESES } from "@/lib/conteudo";
import { fimDoMes, nomeMes, somarMes } from "@/lib/caixa";
import { hoje } from "@/lib/formato";

export const CRESCIMENTO_PADRAO = 20;
/** O plano do mês vai para a Camilla até este dia do mês anterior. */
export const DIA_PRAZO = 20;

export type Resultado = "repetir" | "melhorar" | "trocar";
export const RESULTADOS: { chave: Resultado; nome: string }[] = [
  { chave: "repetir", nome: "Foi bom: repetir" },
  { chave: "melhorar", nome: "Repetir melhorando" },
  { chave: "trocar", nome: "Não foi bom: trocar" },
];
export type AcaoPassada = { titulo: string; resultado: Resultado | ""; obs: string };
export type AcaoNova = { titulo: string; inicio: string; acao_id?: string };
export type DataPlano = { titulo: string; dia: number | null; trabalhar: boolean; acao: string };
export type SemanaPlano = { foco: string; conteudo: string; exposicao: string };
export type DadosPlano = {
  base: number | null;
  base_fonte: string;
  crescimento: number;
  acoes_passadas: AcaoPassada[];
  datas: DataPlano[];
  acoes: AcaoNova[];
  produtos: string[];
  semanas: SemanaPlano[];
  obs: string;
  /** Meta do mês de cada vendedora que a lojista ajustou (id da pessoa → R$). As outras dividem o resto por igual. */
  metas?: Record<string, number>;
  /** O que o time ganha ao bater a meta (regras da premiação). */
  premiacao?: string;
  /** Lojas com mais de um canal (loja, site, atacado): a meta de cada canal em 3 faixas. */
  canais?: MetaCanal[];
  /** Bônus de quem cuida de todos os canais (ex.: supervisor), pago quando TODOS batem a mesma faixa. */
  bonus_geral?: { quem: string; valores: number[] };
  /** A meta de cada campanha do mês (id da campanha → R$ e % das peças, declarado). Fonte única: a campanha lê daqui.
   *  Campanha que ocupa o mês inteiro não tem valor próprio: a meta dela é a meta do mês. */
  campanhas?: Record<string, { reais?: number | null; pecas_pct?: number | null }>;
};
/** Uma faixa de meta: o valor, a comissão do time (%) e a da gerente (%). */
export type FaixaMeta = { valor: number; comissao: number; gerente: number };
export type MetaCanal = { canal: string; base: number | null; faixas: FaixaMeta[] };
export const NOMES_FAIXA = ["Meta 1", "Meta 2", "Meta 3"];
/** A loja pode abrir uma 4ª meta (ex.: R$ 34, 39, 44 e 49 mil). */
export const MAX_FAIXAS = 4;
export const nomeFaixa = (k: number) => `Meta ${k + 1}`;
const NOME_CANAL: Record<string, string> = { loja: "Loja", site: "Site", atacado: "Atacado" };
/** Os canais do plano: os já salvos e, se faltar, um em branco para cada canal da loja (a loja física sempre). */
export function canaisDoPlano(d: Partial<DadosPlano>, canaisDaLoja: string[]): MetaCanal[] {
  const salvos = d.canais ?? [];
  if (!canaisDaLoja.length && !salvos.length) return [];
  const nomes = ["Loja", ...canaisDaLoja.filter((c) => c !== "varejo").map((c) => NOME_CANAL[c] ?? c)];
  const vazio = (canal: string): MetaCanal => ({ canal, base: null, faixas: NOMES_FAIXA.map(() => ({ valor: 0, comissao: 0, gerente: 0 })) });
  return [...salvos, ...nomes.filter((n) => !salvos.some((c) => c.canal === n)).map(vazio)];
}
/** Qual faixa o canal bateu com o valor vendido (0 = nenhuma). */
export const faixaBatida = (c: MetaCanal, vendido: number) => c.faixas.filter((f) => f.valor > 0 && vendido >= f.valor).length;
export type StatusPlano = "rascunho" | "enviado" | "ok" | "ajustar";
export type LinhaPlano = {
  portal_id: string; mes: string; dados: Partial<DadosPlano>; status: StatusPlano;
  enviado_em: string | null; retorno: string | null; retorno_em: string | null; updated_at: string;
};

export const STATUS_PLANO: Record<StatusPlano, { texto: string; classe: string }> = {
  rascunho: { texto: "em montagem", classe: "andamento" },
  enviado: { texto: "com a Camilla", classe: "espera" },
  ok: { texto: "aprovado ✓", classe: "feito" },
  ajustar: { texto: "ajustar", classe: "alerta" },
};

// ───── Datas e contas (sem banco, dá para testar) ─────

export const mesDoPlano = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1];
export { nomeMes, somarMes };
/** Prazo para mandar o plano: dia 20 do mês anterior. */
export const prazoDoPlano = (mes: string) => `${somarMes(mes, -1)}-${DIA_PRAZO}`;

/** As 4 semanas do mês: 1–7, 8–14, 15–21 e 22 até o fim. */
export function semanasDoMes(mes: string) {
  const fim = Number(fimDoMes(mes).slice(8));
  return [[1, 7], [8, 14], [15, 21], [22, fim]].map(([de, ate], i) => ({ n: i + 1, de, ate }));
}
/** Índice (0–3) da semana do mês em que o dia cai. */
export const semanaDoDia = (diaDoMes: number) => Math.min(3, Math.floor((diaDoMes - 1) / 7));

/** Dias de loja aberta entre duas datas (inclusive): todos menos os domingos. */
export function diasDeLoja(de: string, ate: string) {
  let n = 0;
  for (let t = Date.parse(`${de}T12:00:00Z`); t <= Date.parse(`${ate}T12:00:00Z`); t += 86_400_000) if (new Date(t).getUTCDay() !== 0) n++;
  return n;
}

/** A meta de cada vendedora: a que a lojista ajustou; o resto da meta da loja dividido por igual entre as outras. */
export function metasDoTime(meta: number | null, ids: string[], ajustes: Record<string, number> | undefined) {
  const out: Record<string, number> = {};
  if (!meta || !ids.length) return out;
  const fixas = ids.filter((id) => ajustes?.[id] != null);
  const resto = Math.max(0, meta - fixas.reduce((s, id) => s + (ajustes![id] ?? 0), 0));
  const livres = ids.filter((id) => ajustes?.[id] == null);
  for (const id of fixas) out[id] = ajustes![id];
  for (const id of livres) out[id] = Math.round(resto / livres.length);
  return out;
}

const CANAIS_DE_VENDA = ["Loja", "Site", "Atacado"];
/** A meta do mês. Com a loja: a do canal com o nome dela (portal com mais de uma loja). Sem a loja: a da loja física
 *  (canal "Loja"); portal com mais de uma loja, a soma das metas de cada loja. */
export const metaDoPlano = (d: Partial<DadosPlano>, loja?: string) => {
  const canais = d.canais ?? [];
  const doCanal = (nome: string) => canais.find((c) => c.canal === nome)?.faixas[0]?.valor || 0;
  if (loja && doCanal(loja)) return doCanal(loja);
  if (doCanal("Loja")) return doCanal("Loja");
  const dasLojas = canais.filter((c) => !CANAIS_DE_VENDA.includes(c.canal)).reduce((t, c) => t + (c.faixas[0]?.valor || 0), 0);
  if (dasLojas) return dasLojas;
  return d.base ? Math.round((d.base * (1 + (d.crescimento ?? CRESCIMENTO_PADRAO) / 100)) / 100) * 100 : null;
};

/** A campanha ocupa o mês inteiro (do dia 1 ao último dia)? Aí a meta dela é a meta do mês. */
export const campanhaDoMesInteiro = (c: { inicio: string; fim: string }, mes: string) => c.inicio <= `${mes}-01` && c.fim >= fimDoMes(mes);
/** A meta da campanha (fonte única no Plano do mês): o mês inteiro = a meta do mês; senão, o valor gravado para ela. */
export function metaDaCampanha(d: Partial<DadosPlano> | null | undefined, c: { id: string; inicio: string; fim: string; loja?: string | null }, mes: string) {
  if (!d) return { reais: null as number | null, pecas_pct: null as number | null, doMes: false };
  const doMes = campanhaDoMesInteiro(c, mes);
  const g = d.campanhas?.[c.id];
  return { reais: doMes ? metaDoPlano(d, c.loja || undefined) : g?.reais ?? null, pecas_pct: g?.pecas_pct ?? null, doMes };
}

/** A meta do mês de cada pessoa: a meta da loja dela dividida entre as vendedoras daquela loja (ou o que a lojista ajustou). */
export function metasDasPessoas(d: Partial<DadosPlano>, pessoas: { id: string; loja?: string | null }[]) {
  const nomes = new Set((d.canais ?? []).map((c) => c.canal));
  const grupos = new Map<string, string[]>();
  for (const p of pessoas) { const k = p.loja && nomes.has(p.loja) ? p.loja : ""; grupos.set(k, [...(grupos.get(k) ?? []), p.id]); }
  const out: Record<string, number> = {};
  // Com meta por loja, quem não tem loja no cadastro (trabalha nas duas, apoio) não divide a meta da empresa inteira:
  // só tem meta se ela foi combinada no plano (ajuste por pessoa).
  const porLoja = [...nomes].some((c) => !CANAIS_DE_VENDA.includes(c));
  for (const [k, ids] of grupos) {
    if (k === "" && porLoja) { for (const id of ids) if (d.metas?.[id] != null) out[id] = d.metas[id]; continue; }
    Object.assign(out, metasDoTime(metaDoPlano(d, k), ids, d.metas));
  }
  return out;
}

export function planoVazio(datas: { dia: number | null; titulo: string }[]): DadosPlano {
  return {
    base: null, base_fonte: "", crescimento: CRESCIMENTO_PADRAO,
    acoes_passadas: [], acoes: [], produtos: [], obs: "",
    datas: datas.map((d) => ({ titulo: d.titulo, dia: d.dia, trabalhar: true, acao: "" })),
    semanas: Array.from({ length: 4 }, () => ({ foco: "", conteudo: "", exposicao: "" })),
  };
}

/** Junta o salvo com o padrão (planos antigos ou incompletos não quebram a tela). */
export function completar(d: Partial<DadosPlano> | undefined, datas: { dia: number | null; titulo: string }[]): DadosPlano {
  const v = planoVazio(datas);
  const semanas = v.semanas.map((s, i) => ({ ...s, ...(d?.semanas?.[i] ?? {}) }));
  // Datas novas do calendário entram; as que a loja já marcou ficam como estão.
  const salvas = d?.datas ?? [];
  const todas = [...salvas, ...v.datas.filter((x) => !salvas.some((s) => s.titulo === x.titulo))];
  return { ...v, ...d, semanas, datas: todas, crescimento: d?.crescimento ?? CRESCIMENTO_PADRAO } as DadosPlano;
}

const lista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/**
 * Sugestão das 4 semanas a partir do que a loja respondeu: datas que vai trabalhar, ações novas e produtos.
 * Datas comerciais pedem campanha ANTES da data; lançamento tem espera nos stories 3 dias e 1 dia antes.
 */
export function sugerirSemanas(mes: string, d: DadosPlano): SemanaPlano[] {
  const semanas = semanasDoMes(mes);
  const datas = d.datas.filter((x) => x.trabalhar);
  const prods = d.produtos.filter(Boolean);
  const prod = (i: number) => (prods.length ? prods[i % prods.length] : "");
  return semanas.map((s, i) => {
    const naSemana = (dia: number | null) => dia != null && dia >= s.de && dia <= s.ate;
    // A data da semana seguinte já entra na campanha desta. O Natal vende desde a 1ª semana de dezembro: entra em todas as semanas até o dia.
    const antes = (x: { titulo: string }) => (/natal/i.test(x.titulo) ? 31 : 7);
    const datasAqui = datas.filter((x) => naSemana(x.dia) || (x.dia != null && x.dia > s.ate && x.dia <= s.ate + antes(x)));
    const lancamentos = d.acoes.filter((a) => a.titulo && a.inicio.startsWith(mes) && naSemana(Number(a.inicio.slice(8))));
    const p = prod(i);

    const foco: string[] = [];
    for (const a of lancamentos) foco.push(`Lançamento: ${a.titulo} (começa dia ${Number(a.inicio.slice(8))})`);
    for (const x of datasAqui) foco.push(naSemana(x.dia) ? `${x.titulo}${x.acao ? `: ${x.acao}` : ""}`
      : /natal/i.test(x.titulo) ? `Natal: venda de presentes desde já (dia ${x.dia})` : `Preparar ${x.titulo} (dia ${x.dia})`);
    // Data sem dia certo (ex.: início da campanha de Natal) entra na última semana.
    if (i === 3) for (const x of datas.filter((x) => x.dia == null)) foco.push(`${x.titulo}${x.acao ? `: ${x.acao}` : ""}`);
    if (!foco.length) {
      if (i === 0) foco.push("Abrir o mês com a meta clara para o time e contato com as clientes da carteira");
      else if (i === 3) foco.push("Reta final da meta: chamar as clientes que ainda não compraram no mês");
      else foco.push(p ? `Destaque: ${p}` : "Carteira Ativa: contato com as clientes da carteira");
    }
    if (p && !foco.some((f) => f.includes(p))) foco.push(`Produto da semana: ${p}`);

    const conteudo: string[] = [];
    // A espera começa 3 dias antes: entra na semana em que a espera começa.
    for (const a of d.acoes.filter((a) => a.titulo && a.inicio.startsWith(mes))) {
      const dia = Number(a.inicio.slice(8));
      if (semanaDoDia(Math.max(1, dia - 3)) === i) conteudo.push(`Stories de espera 3 dias e 1 dia antes de ${a.titulo}, e reels no dia ${dia}.`);
    }
    for (const x of datasAqui) conteudo.push(`Peças para ${x.titulo} antes da data (dia ${x.dia}): da mais simples à mais especial.`);
    if (p) conteudo.push(`Reels mostrando ${p} combinado com outras peças e prova social de cliente usando.`);
    if (i === 3) conteudo.push("Últimas peças e chamada para a loja: quem ainda não veio no mês.");

    const temas = datasAqui.filter((x) => naSemana(x.dia)).map((x) => x.titulo);
    const exposicao = p || temas.length
      ? `Vitrine e entrada da loja${p ? ` com ${p}` : ""}${temas.length ? `, no clima de ${lista(temas)}` : ""}.`
      : "";
    return { foco: foco.join("\n"), conteudo: conteudo.join("\n"), exposicao };
  });
}

/** O que falta para mandar o plano. */
export function faltaNoPlano(d: DadosPlano) {
  const f: string[] = [];
  if (!metaDoPlano(d)) f.push("a meta do mês");
  if (!d.produtos.filter(Boolean).length) f.push("os produtos em destaque");
  if (d.semanas.some((s) => !s.foco.trim())) f.push("o foco de cada semana");
  return f;
}

// ───── Banco ─────

const sb = () => supabaseBrowser();

export async function buscarPlano(portalId: string, mes: string) {
  const { data } = await sb().from("loja_plano_mes").select("*").eq("portal_id", portalId).eq("mes", mes).maybeSingle();
  return (data ?? null) as LinhaPlano | null;
}

export async function buscarPlanos(portalId: string) {
  const { data } = await sb().from("loja_plano_mes").select("*").eq("portal_id", portalId).order("mes", { ascending: false });
  return (data ?? []) as LinhaPlano[];
}

/** Grava o plano. Com `antes` (o que a página carregou ou gravou por último), manda só o que mudou, por cima do que está
 *  no banco agora: uma página aberta há tempo não apaga o que mudou por fora (a meta, as ações, a premiação). */
export async function salvarPlano(portalId: string, mes: string, dados: DadosPlano, status?: StatusPlano, antes?: DadosPlano) {
  let gravar: unknown = dados;
  if (antes) {
    const { data } = await sb().from("loja_plano_mes").select("dados").eq("portal_id", portalId).eq("mes", mes).maybeSingle();
    if (data?.dados) gravar = juntarMural(data.dados as Record<string, unknown>, antes as unknown as Record<string, unknown>, dados as unknown as Record<string, unknown>, ["metas"]);
  }
  const linha: Record<string, unknown> = { portal_id: portalId, mes, dados: gravar, updated_at: new Date().toISOString() };
  if (status) linha.status = status;
  if (status === "enviado") linha.enviado_em = new Date().toISOString();
  const { error } = await sb().from("loja_plano_mes").upsert(linha, { onConflict: "portal_id,mes" });
  if (error) throw new Error(error.message);
}

/** Equipe: "está ok" ou pedir ajuste, com o comentário. */
export async function responderPlano(portalId: string, mes: string, status: "ok" | "ajustar", retorno: string) {
  const { error } = await sb().from("loja_plano_mes")
    .update({ status, retorno: retorno.trim().slice(0, 4000) || null, retorno_em: new Date().toISOString() })
    .eq("portal_id", portalId).eq("mes", mes);
  if (error) throw new Error(error.message);
}

/** Venda de um mês: fonte única no banco (venda_do_mes): caixa → relatório de vendas por produto → Diagnóstico (declarado). */
export async function vendaDoMes(portalId: string, mes: string, loja = ""): Promise<{ valor: number; fonte: string; origem: "caixa" | "relatorio" | "diagnostico" } | null> {
  const { data, error } = await sb().rpc("venda_do_mes", { p_portal: portalId, p_mes: mes, p_loja: loja });
  if (error) throw new Error(error.message);
  const r = data as { valor: number; fonte: "caixa" | "relatorio" | "diagnostico"; rotulo: string } | null;
  return r ? { valor: Math.round(Number(r.valor)), fonte: `${r.rotulo} de ${nomeMes(mes).toLowerCase()}`, origem: r.fonte } : null;
}

/** Vendas do mesmo mês no ano anterior (a mesma fonte única). */
export const vendaDoAnoPassado = (portalId: string, mes: string, loja = "") => vendaDoMes(portalId, somarMes(mes, -12), loja);

/** O mês que a loja deveria estar planejando agora (o próximo) e o plano deste mês, para o Início. */
export function mesesDoInicio() {
  const atual = hoje().slice(0, 7);
  return { atual, proximo: somarMes(atual, 1) };
}

/** As metas de um canal no plano do mês atual (ou do próximo, se o atual não tiver). */
export async function metasDoCanal(portalId: string, canal: string) {
  const atual = hoje().slice(0, 7);
  for (const mes of [atual, somarMes(atual, 1)]) {
    const linha = await buscarPlano(portalId, mes).catch(() => null);
    const c = linha?.dados.canais?.find((x) => x.canal === canal);
    if (c && c.faixas.some((f) => f.valor)) return { mes, nome: nomeMes(mes), canal: c };
  }
  return null;
}
