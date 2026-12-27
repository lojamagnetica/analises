"use client";

// Fechamento de caixa: os números de cada dia da loja e o que o Resultado do mês calcula com eles.
// PA = peças ÷ vendas · TKM (ticket médio) = faturamento ÷ vendas · PM (preço médio) = faturamento ÷ peças. TKM = PA × PM.
import { diaDeLoja } from "@/lib/feriados";
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje, moeda } from "@/lib/formato";
import { MESES, type Respostas } from "@/lib/conteudo";
import { numeroBR } from "@/lib/numero-br";
import { reais, valeDe } from "@/lib/caixa-trava";
import { comTotalDoRelatorio, estoqueVigente, type EstoqueEmLeitura, type FotoComPartes } from "@/lib/numeros-calculo";
import { buscarEstoqueUnico } from "@/lib/estoque-unico";
import { fotoUnica } from "@/lib/estoque-unico-calculo";

export const FORMAS = [
  { chave: "pix", nome: "Pix" },
  { chave: "credito", nome: "Crédito" },
  { chave: "debito", nome: "Débito" },
  { chave: "dinheiro", nome: "Dinheiro" },
  { chave: "cheque", nome: "Cheque" },
  { chave: "crediario", nome: "Crediário" },
] as const;
export type Forma = (typeof FORMAS)[number]["chave"];
/** Reais por forma de pagamento (só as que tiveram valor). */
export type Pagamentos = Partial<Record<Forma, number>>;

/** Um dia de uma vendedora (pessoa_id null = outras vendas: a dona, o online). */
/** Cliente que comprou com a vendedora no dia: vira o pós-venda dela no dia seguinte (no link pessoal). */
export type Compradora = { nome: string; whatsapp: string };
/** dono: marcado pelo banco ao salvar (venda no nome do dono conta no total da loja, fora do ranking e da meta por pessoa). */
export type LinhaVendedora = { pessoa_id: string | null; nome: string; faturamento: number; vendas: number; pecas: number; clientes?: Compradora[]; dono?: boolean };

/** "Quem comprou hoje": uma cliente por linha, com o WhatsApp se tiver (ex.: "Ana Souza 73 99999-1234"). */
export function lerCompradoras(texto: string): Compradora[] {
  return texto.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const zap = (l.match(/\+?\d[\d\s().-]{7,}\d/) ?? [""])[0];
    const nome = l.replace(zap, "").replace(/[-–·,;:|]+\s*$/, "").replace(/^\s*[-–·,;:|]+/, "").trim();
    return { nome: nome.slice(0, 80), whatsapp: zap.replace(/\D/g, "") };
  }).filter((c) => c.nome.length > 1).slice(0, 60);
}
export const textoCompradoras = (l?: Compradora[]) => (l ?? []).map((c) => `${c.nome}${c.whatsapp ? ` ${c.whatsapp}` : ""}`).join("\n");

/** A parte do dia vendida por malinha (a cliente leva as peças para provar em casa, enviadas ou retiradas na loja). O resto é loja física. */
export type Malinha = { faturamento: number; vendas: number; pecas: number; /** Malinhas que saíram da loja no dia (vem do sistema), vendidas ou não. */ saidas?: number };

export type Caixa = {
  id: string; loja: string | null; dia: string; faturamento: number; vendas: number; pecas: number; obs: string | null;
  pagamentos: Pagamentos | null; vendedoras: LinhaVendedora[] | null; malinha: Malinha | null;
  /** Clientes novas cadastradas no dia (null = não informou). */
  cadastros: number | null;
  /** "canais": o dia foi montado pelas vendas do link da equipe. */
  origem?: string | null;
  /** O motivo que a loja escreveu para fechar o dia com algo faltando ou que não bate. */
  justificativa?: string | null;
  /** A equipe salvou com as formas diferentes do faturamento: o motivo e quem forçou (o banco carimba quem e quando). */
  forcado_motivo?: string | null; forcado_por?: string | null; forcado_em?: string | null;
};
export type NovoCaixa = Omit<Caixa, "id" | "cadastros" | "origem" | "forcado_por" | "forcado_em"> & { id?: string; cadastros?: number | null };

/** Peças por atendimento ideal do método. */
export const PA_IDEAL = 2.5;

// ───── Meses ("2026-10") ─────

const dois = (n: number) => String(n).padStart(2, "0");
export const mesDeHoje = () => hoje().slice(0, 7);
export const mesValido = (v: string | null | undefined): v is string => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
export function somarMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${dois((t % 12) + 1)}`;
}
export function fimDoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${dois(new Date(Date.UTC(a, m, 0)).getUTCDate())}`;
}
export function nomeMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}
/** "2026-10-24" → "sáb". */
export const diaDaSemana = (d: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short" }).format(new Date(`${d}T12:00:00Z`)).replace(".", "");

// ───── Banco ─────

const sb = () => supabaseBrowser();

export async function buscarCaixa(portalId: string, mes: string) {
  const { data } = await sb().from("loja_caixa").select("id, loja, dia, faturamento, vendas, pecas, obs, pagamentos, vendedoras, malinha, cadastros, origem, justificativa, forcado_motivo, forcado_por, forcado_em")
    .eq("portal_id", portalId).gte("dia", `${mes}-01`).lte("dia", fimDoMes(mes))
    .order("dia", { ascending: false }).order("loja");
  return (data ?? []).map((l) => ({ ...l, faturamento: Number(l.faturamento), vendas: Number(l.vendas), pecas: Number(l.pecas) })) as Caixa[];
}

/** Com id corrige o dia; sem id lança (se o dia já tem fechamento daquela loja, troca pelos números novos). */
export async function salvarCaixa(portalId: string, c: NovoCaixa) {
  const linha = {
    portal_id: portalId, loja: c.loja || null, dia: c.dia,
    faturamento: c.faturamento, vendas: c.vendas, pecas: c.pecas, obs: c.obs?.trim().slice(0, 500) || null,
    pagamentos: c.pagamentos && Object.keys(c.pagamentos).length ? c.pagamentos : null,
    vendedoras: c.vendedoras?.length ? c.vendedoras : null,
    malinha: c.malinha && (c.malinha.faturamento || c.malinha.vendas || c.malinha.pecas || c.malinha.saidas) ? c.malinha : null,
    cadastros: c.cadastros ?? null,
    // Só a equipe força, e quem confere é o banco (gatilho caixa_trava_formas): sem motivo, dia divergente é recusado.
    forcado_motivo: c.forcado_motivo?.trim().slice(0, 500) || null,
    // Só mexe no motivo quando o lançamento manda (o relatório do sistema não manda).
    ...(c.justificativa !== undefined ? { justificativa: c.justificativa?.trim().slice(0, 500) || null } : {}),
  };
  const { error } = c.id
    ? await sb().from("loja_caixa").update(linha).eq("id", c.id)
    : await sb().from("loja_caixa").upsert(linha, { onConflict: "portal_id,loja,dia" });
  if (error) throw new Error(error.code === "23505" ? "Já tem um fechamento neste dia para esta loja. Corrija aquele dia na lista." : error.message);
}

export async function removerCaixa(id: string) {
  const { error } = await sb().from("loja_caixa").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ───── Contas (sem banco, dá para testar) ─────

/** "18.000,50", "18000.5" ou "R$ 180" → número (vazio ou inválido = null). */
export function numeroDe(v: unknown) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/[R$\s]/g, "");
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t);
  return Number.isFinite(n) ? n : null;
}

/** Soma das formas de pagamento (0 se nenhuma foi informada). */
export const somaPagamentos = (p: Pagamentos | null | undefined) => FORMAS.reduce((s, f) => s + (p?.[f.chave] ?? 0), 0);

/** "Pix R$ 800 · Vale-troca R$ 898 (entra no faturamento; não é dinheiro em caixa)": as formas do dia, uma redação só em todas as telas. */
export function textoFormas(p: Pagamentos | null | undefined, comNota = true) {
  const vale = valeDe(p);
  return [...FORMAS.filter((x) => p?.[x.chave]).map((x) => `${x.nome} ${moeda(p![x.chave]!)}`),
    ...(vale ? [`Vale-troca ${Number.isInteger(vale) ? moeda(vale) : reais(vale)}${comNota ? " (entra no faturamento; não é dinheiro em caixa)" : ""}`] : [])].join(" · ");
}

/** O que está faltando ou não bate num dia de caixa, em frases curtas para a loja.
 * comEquipe: a loja tem time cadastrado no Hub (aí a venda por vendedora é obrigatória). */
/** formasSeparadas: a loja tem venda (relatório de vendas) e dinheiro que entrou (relatório de faturamento) diferentes
 *  por regra dela (Regras do caixa: consórcio, vale-crédito); aí as formas de pagamento não precisam bater com a venda. */
export function problemasDoCaixa(c: Pick<Caixa, "faturamento" | "vendas" | "pecas" | "pagamentos" | "vendedoras"> & { origem?: string | null; justificativa?: string | null; dia?: string }, comEquipe: boolean, formasSeparadas = false): string[] {
  // Dia fechado com o motivo escrito pela loja: não volta para a lista de correção.
  if (c.justificativa?.trim()) return [];
  const fat = Number(c.faturamento) || 0, vendas = Number(c.vendas) || 0, pecas = Number(c.pecas) || 0;
  // Soma todas as formas gravadas (inclusive as que vêm do sistema com outro nome, como "cartão" ou "espécie").
  const pag = Object.values(c.pagamentos ?? {}).reduce((s: number, v) => s + (Number(v) || 0), 0);
  const vend = (c.vendedoras ?? []).reduce((s, v) => s + (Number(v.faturamento) || 0), 0);
  const out: string[] = [];
  // Dia salvo todo zerado (fora domingo e feriado, quando a loja costuma fechar): esconde o dia sem número.
  const fechado = !!c.dia && !diaDeLoja(c.dia);
  if (fat === 0 && vendas === 0 && pecas === 0 && !fechado) out.push("o dia está zerado (sem faturamento, vendas e peças)");
  if (fat > 0 && vendas === 0) out.push("falta o número de vendas");
  if (vendas > 0 && pecas === 0) out.push("falta o número de peças");
  if (pecas > 0 && pecas < vendas) out.push(`tem menos peças (${pecas}) que vendas (${vendas})`);
  // O dia montado pelas vendas do link da equipe (canais) não traz as formas: lá não se pergunta.
  if (fat > 0 && pag === 0 && c.origem !== "canais") out.push("faltam as formas de pagamento");
  if (!formasSeparadas && pag > 0 && Math.abs(pag - fat) > 1) out.push(`as formas de pagamento somam ${moeda(pag)} e o faturamento é ${moeda(fat)}`);
  if (comEquipe && fat > 0 && !(c.vendedoras ?? []).length) out.push("falta a venda por vendedora");
  if ((c.vendedoras ?? []).length && Math.abs(vend - fat) > 1) out.push(`a soma das vendedoras (${moeda(vend)}) é diferente do faturamento (${moeda(fat)})`);
  return out;
}
/** Junta as frases: "a, b e c". */
export const juntar = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** Total de cada forma no período. */
export function somarPagamentos(lista: Pick<Caixa, "pagamentos">[]): Pagamentos {
  const t: Pagamentos = {};
  for (const c of lista) for (const f of FORMAS) {
    const v = c.pagamentos?.[f.chave];
    if (v) t[f.chave] = (t[f.chave] ?? 0) + v;
  }
  return t;
}

/** Total da malinha no período e quanto ela pesa no faturamento (a loja física é o resto). */
export function somarMalinha(lista: Pick<Caixa, "faturamento" | "malinha">[]) {
  const m = { faturamento: 0, vendas: 0, pecas: 0, saidas: 0 };
  let total = 0;
  for (const c of lista) {
    total += c.faturamento;
    if (c.malinha) { m.faturamento += c.malinha.faturamento; m.vendas += c.malinha.vendas; m.pecas += c.malinha.pecas; m.saidas += c.malinha.saidas ?? 0; }
  }
  // Conversão: das malinhas que saíram, quantas viraram venda.
  const conversao = m.saidas > 0 ? Math.round((m.vendas / m.saidas) * 100) : null;
  return { ...m, total, fisica: total - m.faturamento, pct: total > 0 ? Math.round((m.faturamento / total) * 100) : null, conversao };
}

/** Cadastro de clientes no período: quantas clientes novas entraram e quantas para cada 100 vendas (só dos dias em que a loja informou). */
export function somarCadastros(lista: Pick<Caixa, "vendas" | "cadastros">[]) {
  const informados = lista.filter((c) => c.cadastros != null);
  const cadastros = informados.reduce((s, c) => s + (c.cadastros ?? 0), 0);
  const vendas = informados.reduce((s, c) => s + c.vendas, 0);
  return { cadastros, dias: informados.length, vendas, por100: vendas > 0 ? Math.round((cadastros / vendas) * 100) : null };
}

/** Total de cada vendedora no período (pela pessoa; "outras vendas" juntas). */
export function somarVendedoras(lista: Pick<Caixa, "vendedoras">[]) {
  const t = new Map<string, LinhaVendedora & { dias: number }>();
  for (const c of lista) for (const v of c.vendedoras ?? []) {
    const k = v.pessoa_id ?? "outras";
    const a = t.get(k) ?? { ...v, faturamento: 0, vendas: 0, pecas: 0, dias: 0 };
    a.faturamento += v.faturamento; a.vendas += v.vendas; a.pecas += v.pecas; a.dias += v.vendas > 0 ? 1 : 0; a.nome = v.nome;
    t.set(k, a);
  }
  return [...t.values()];
}

/** O fechamento do dia em texto de WhatsApp, para mandar para a dona ou para o grupo da loja. */
export function mensagemCaixa(c: Omit<Caixa, "id" | "cadastros"> & { cadastros?: number | null }, loja: string, mes: { faturamento: number; dias: number; meta: number | null }) {
  const i = indicadores({ faturamento: c.faturamento, vendas: c.vendas, pecas: c.pecas, dias: 1 });
  const ind = (x: { faturamento: number; vendas: number; pecas: number }) => {
    const k = indicadores({ ...x, dias: 1 });
    return k.pa != null ? `PA ${fmtPa(k.pa)} · TKM ${moeda(k.tkm!)}` : "";
  };
  const [, m, d] = c.dia.split("-");
  const linhas = [
    `📊 *Fechamento de caixa · ${loja}${c.loja ? ` · ${c.loja}` : ""}*`,
    `${diaDaSemana(c.dia)}, ${d}/${m}`,
    "",
    `💰 Faturamento: *${moeda(c.faturamento)}*`,
    `🛍️ ${c.vendas} ${c.vendas === 1 ? "venda" : "vendas"} · ${c.pecas} ${c.pecas === 1 ? "peça" : "peças"}`,
    // Sem peças lançadas (só o total do dia), não há PA nem preço médio: mostra só o ticket.
    i.pm != null ? `PA ${fmtPa(i.pa!)} · Ticket ${moeda(i.tkm!)} · Preço médio ${moeda(i.pm)}` : i.tkm != null ? `Ticket ${moeda(i.tkm)}` : "",
  ];
  const vs = (c.vendedoras ?? []).filter((v) => v.faturamento || v.vendas);
  if (vs.length) {
    linhas.push("", "👥 *Por vendedora*");
    for (const v of vs) linhas.push(`• ${v.nome}: ${moeda(v.faturamento)} · ${v.vendas} ${v.vendas === 1 ? "venda" : "vendas"}${ind(v) ? ` · ${ind(v)}` : ""}`);
  }
  if (c.malinha && (c.malinha.faturamento || c.malinha.vendas || c.malinha.saidas)) {
    const pct = c.faturamento > 0 ? ` (${Math.round((c.malinha.faturamento / c.faturamento) * 100)}% do dia)` : "";
    linhas.push("", `📦 *Malinha (levada para provar em casa):* ${moeda(c.malinha.faturamento)} · ${c.malinha.vendas} ${c.malinha.vendas === 1 ? "venda" : "vendas"} · ${c.malinha.pecas} ${c.malinha.pecas === 1 ? "peça" : "peças"}${pct}${c.malinha.saidas ? ` · saíram ${c.malinha.saidas} ${c.malinha.saidas === 1 ? "malinha" : "malinhas"}` : ""}`,
      `🏬 Loja física: ${moeda(c.faturamento - c.malinha.faturamento)}`);
  }
  if (c.cadastros != null) linhas.push("", `🪪 Clientes novas cadastradas: ${c.cadastros}`);
  if (c.pagamentos && Object.keys(c.pagamentos).length) {
    linhas.push("", "💳 *Formas de pagamento*", textoFormas(c.pagamentos));
  }
  linhas.push("", `📅 *No mês:* ${moeda(mes.faturamento)} em ${mes.dias} ${mes.dias === 1 ? "dia" : "dias"}`);
  if (mes.meta) linhas.push(`🎯 Meta ${moeda(mes.meta)} · ${Math.round((mes.faturamento / mes.meta) * 100)}% · ${mes.faturamento >= mes.meta ? "meta batida! 🎉" : `faltam ${moeda(mes.meta - mes.faturamento)}`}`);
  if (c.obs) linhas.push("", `📝 ${c.obs}`);
  return linhas.filter((l, n, a) => l !== "" || (n > 0 && a[n - 1] !== "")).join("\n").trim();
}

export type Totais = { faturamento: number; vendas: number; pecas: number; dias: number };
export type Indicadores = Totais & { pa: number | null; tkm: number | null; pm: number | null };

export function somar(lista: Pick<Caixa, "dia" | "faturamento" | "vendas" | "pecas">[]): Totais {
  return {
    faturamento: lista.reduce((s, c) => s + c.faturamento, 0),
    vendas: lista.reduce((s, c) => s + c.vendas, 0),
    pecas: lista.reduce((s, c) => s + c.pecas, 0),
    dias: new Set(lista.map((c) => c.dia)).size,
  };
}

export function indicadores(t: Totais): Indicadores {
  return {
    ...t,
    pa: t.vendas > 0 ? t.pecas / t.vendas : null,
    tkm: t.vendas > 0 ? t.faturamento / t.vendas : null,
    pm: t.pecas > 0 ? t.faturamento / t.pecas : null,
  };
}

/** O lançamento entra no filtro? ("" = todas as lojas). */
export const daLoja = (c: { loja: string | null }, filtro: string) => !filtro || c.loja === filtro;

/** fonte "relatorio": do relatório de estoque mais recente; "declarado": o que a loja digitou nos Dados da loja. */
export type PmEstoque = { valor: number; estimado: boolean; calculado: boolean; fonte: "relatorio" | "declarado"; data?: string };
/** A foto do relatório de estoque mais recente (loja_estoque_foto). */
export type FotoEstoqueVigente = { data: string; valor_custo: number | null; valor_venda: number | null; pecas: number | null };

/** Preço médio do estoque. Com relatório de estoque, ele manda (venda ÷ peças da foto mais recente); o que a loja digitou
 *  na etapa 8 dos Dados da loja (pm_estoque ou valor_estoque ÷ pecas_estoque) só vale sem relatório, como "declarado". */
export function pmDoEstoque(r: Respostas | undefined, foto?: FotoEstoqueVigente | null): PmEstoque | null {
  const venda = Number(foto?.valor_venda) || 0, pecasF = Number(foto?.pecas) || 0;
  if (foto && venda > 0 && pecasF > 0) return { valor: venda / pecasF, estimado: false, calculado: true, fonte: "relatorio", data: foto.data };
  if (!r) return null;
  const st = (c: string) => r[`${c}__st`];
  // Declarado à mão: só no formato brasileiro (ambíguo, como "416.59494", espera a loja confirmar nos Dados da loja).
  const ler = (c: string) => (st(c) === "nao_tenho" ? null : numeroBR(r[c]));
  const pm = ler("pm_estoque");
  if (pm != null && pm > 0) return { valor: pm, estimado: st("pm_estoque") === "estimado", calculado: false, fonte: "declarado" };
  const valor = ler("valor_estoque");
  const pecas = ler("pecas_estoque");
  if (valor != null && pecas != null && valor > 0 && pecas > 0) {
    return { valor: valor / pecas, estimado: st("valor_estoque") === "estimado" || st("pecas_estoque") === "estimado", calculado: true, fonte: "declarado" };
  }
  return null;
}

/** PA com uma casa, como a loja lê ("1,8"). */
export const fmtPa = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const umaCasa = (n: number) => Math.round(n * 10) / 10;
/** Ganho em reais arredondado para ler fácil (7.743 → 7.700). */
export function arredondarGanho(v: number) {
  if (v >= 1000) return Math.round(v / 100) * 100;
  if (v >= 100) return Math.round(v / 10) * 10;
  return Math.round(v);
}

export type Foco = {
  tipo: "pa" | "pm";
  /** Valor de hoje e para onde vai (PA ou PM). */
  de: number; para: number;
  tkmHoje: number; tkmNovo: number;
  /** Aumento do TKM (0,39 = +39%). */
  pct: number;
  /** Reais a mais no mês, com o mesmo número de vendas. */
  ganho: number;
};
export type Diagnostico = {
  paOk: boolean;
  /** null = sem preço médio do estoque para comparar. */
  pmOk: boolean | null;
  tkmIdeal: number | null;
  tkmOk: boolean | null;
  /** Do maior para o menor ganho. */
  focos: Foco[];
  /** Com PA e PM no ideal ao mesmo tempo. */
  ganhoTotal: number | null;
};

export function diagnosticar(i: Indicadores, pmEstoque: number | null): Diagnostico | null {
  if (i.pa == null || i.tkm == null || i.pm == null) return null;
  const { pa, tkm, pm, vendas } = i;
  const paOk = umaCasa(pa) >= PA_IDEAL;
  const pmOk = pmEstoque == null ? null : Math.round(pm) >= Math.round(pmEstoque);
  const tkmIdeal = pmEstoque == null ? null : pmEstoque * PA_IDEAL;
  const focos: Foco[] = [];
  const foco = (tipo: Foco["tipo"], de: number, para: number, tkmNovo: number) =>
    focos.push({ tipo, de, para, tkmHoje: tkm, tkmNovo, pct: tkmNovo / tkm - 1, ganho: (tkmNovo - tkm) * vendas });
  // Mais peças por venda, no mesmo preço médio.
  if (!paOk) foco("pa", pa, PA_IDEAL, PA_IDEAL * pm);
  // Vender no preço médio do estoque, com o mesmo PA.
  if (pmOk === false && pmEstoque != null) foco("pm", pm, pmEstoque, pa * pmEstoque);
  focos.sort((a, b) => b.ganho - a.ganho);
  return {
    paOk, pmOk, tkmIdeal, focos,
    tkmOk: tkmIdeal == null ? null : Math.round(tkm) >= Math.round(tkmIdeal),
    ganhoTotal: tkmIdeal == null ? null : Math.max(0, (tkmIdeal - tkm) * vendas),
  };
}

/** A frase do impacto em reais. mesFechado = o mês já acabou (senão o ganho é só dos dias lançados). */
export function fraseFoco(f: Foco, mesFechado: boolean) {
  const pct = `+${Math.round(f.pct * 100)}%`;
  const fim = mesFechado
    ? `Com o seu número de vendas, isso dá +${moeda(arredondarGanho(f.ganho))} no mês.`
    : `Só com as vendas lançadas até agora, isso já dá +${moeda(arredondarGanho(f.ganho))} neste mês.`;
  if (f.tipo === "pa") {
    return `Seu TKM hoje é ${moeda(f.tkmHoje)}. Só levando o PA de ${fmtPa(f.de)} para ${fmtPa(f.para)}, com o mesmo preço médio, ele vai para ${moeda(f.tkmNovo)} (${pct}). ${fim}`;
  }
  return `Seu preço médio vendido é ${moeda(f.de)} e o do estoque é ${moeda(f.para)}. Vendendo no preço médio do estoque, com o mesmo PA, o TKM vai de ${moeda(f.tkmHoje)} para ${moeda(f.tkmNovo)} (${pct}). ${fim}`;
}

/** O que o agente achou nos arquivos do caixa que a loja anexou no dia (null: sem arquivo ou sem leitura). */
export type LidoDoArquivo = {
  achou: boolean; faturamento: number | null; vendas: number | null; pecas: number | null;
  pagamentos: Partial<Record<Forma, number>> | null; vendedoras: { nome: string; faturamento: number; vendas: number; pecas: number }[] | null; observacao: string;
};
/** O nome que veio do arquivo do sistema é desta pessoa do time? Aceita o login do sistema ("traz.mell" → Mellany,
 *  "traz.millene" → Milene): tira o prefixo da loja, ignora acento e letra dobrada e vale começo de nome. */
export function mesmaPessoa(nomeDoTime: string, nomeDoArquivo: string) {
  const limpo = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/(.)\1+/g, "$1");
  const prim = limpo(nomeDoTime).trim().split(/\s+/)[0] ?? "";
  if (!prim) return false;
  const partes = limpo(nomeDoArquivo).split(/[\s._@-]+/).filter((x) => x.length >= 3);
  return partes.some((x) => x === prim || prim.startsWith(x) || x.startsWith(prim));
}

/** Pessoa do time com os outros nomes dela (cadastro único: "Maria Clara" no sistema é a Clara do time). */
export type PessoaComApelidos = { id: string; nome: string; apelidos?: string[] | null };
/** Acha a pessoa do time pelo nome que veio do arquivo ou do relatório: nome completo (ou apelido) primeiro;
 *  pelo primeiro nome ou pelo login do sistema só se uma pessoa só combinar. Sem certeza, devolve undefined. */
export function acharPessoa<T extends PessoaComApelidos>(time: T[], nomeDoArquivo: string): T | undefined {
  const cheio = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
  const prim = (n: string) => cheio(n).split(" ")[0] ?? "";
  const nomes = (e: T) => [e.nome, ...(e.apelidos ?? [])].filter((x) => x && x.trim());
  const alvo = cheio(nomeDoArquivo);
  if (!alvo) return undefined;
  const igual = time.find((e) => nomes(e).some((n) => cheio(n) === alvo));
  if (igual) return igual;
  const mesmos = time.filter((e) => nomes(e).some((n) => prim(n) === prim(alvo)));
  if (mesmos.length === 1) return mesmos[0];
  const parecidos = time.filter((e) => nomes(e).some((n) => mesmaPessoa(n, nomeDoArquivo)));
  return parecidos.length === 1 ? parecidos[0] : undefined;
}

export async function lerArquivosDoCaixa(portalId: string, dia: string, loja: string): Promise<LidoDoArquivo | null> {
  const { data, error } = await sb().functions.invoke("caixa-arquivos", { body: { portal_id: portalId, dia, loja } });
  // O agente não conseguiu ler (ex.: chave da IA inválida): avisa, para a loja digitar à mão em vez de ver "zerado".
  if (error) throw new Error("O Hub não conseguiu ler os arquivos agora. Digite os números à mão (os arquivos continuam guardados).");
  return (data?.lido ?? null) as LidoDoArquivo | null;
}

/** O estoque vigente (fonte única de Início, Estoque, OTB e Diagnóstico de estoque): em cada loja, a última foto
 *  COMPLETA do relatório; relatório mais novo ainda em leitura (partes) só aparece como aviso. Ver estoqueVigente. */
export async function buscarEstoqueVigente(portalId: string, loja = "") {
  const unico = await buscarEstoqueUnico(portalId, loja);
  if (unico) { const f = fotoUnica(unico); return { fotos: f ? [f] : [], emLeitura: [] as EstoqueEmLeitura[], unico }; }
  const { data } = await sb().from("loja_estoque_foto").select("id, loja, data, criado_em, arquivo, valor_custo, valor_venda, total_relatorio_custo, total_relatorio_venda, pecas, completa, partes_total, partes_lidas, partes_falhas")
    .eq("portal_id", portalId).order("data", { ascending: false }).limit(60);
  return estoqueVigente(((data ?? []) as FotoComPartes[]).map(comTotalDoRelatorio), loja);
}
/** A foto do estoque vigente da loja (a mesma do Diagnóstico de estoque, do Início e da OTB). */
export async function buscarFotoEstoque(portalId: string, loja = ""): Promise<FotoEstoqueVigente | null> {
  return (await buscarEstoqueVigente(portalId, loja)).fotos[0] ?? null;
}
