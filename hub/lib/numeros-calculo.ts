// Os números das 4 frentes (interligação dos dados), sem banco: dá para testar.
// Fonte única: a Início, o Resultado, o Mural e a visão da equipe usam estas contas, para nenhuma tela divergir.
// Rode com: node --experimental-strip-types lib/numeros-calculo.test.ts

const dia = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const fimDoMes = (mes: string) => { const [a, m] = mes.split("-").map(Number); return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10); };
/** Dias de loja aberta (segunda a sábado) entre duas datas, incluídas. */
export function diasDeLoja(de: string, ate: string) {
  let n = 0;
  for (let t = Date.parse(`${de}T12:00:00Z`); t <= Date.parse(`${ate}T12:00:00Z`); t += 86_400_000) if (new Date(t).getUTCDay() !== 0) n++;
  return n;
}

// ───── Vendas × meta ─────
export type VendaMeta = {
  mes: string; meta: number | null; vendido: number; ontem: number | null; diaOntem: string;
  pct: number | null;        // do mês, 0-1
  esperado: number | null;   // quanto já devia ter vendido até ontem, no ritmo da meta
  noRitmo: boolean | null;
  falta: number | null;      // para bater a meta
  porDia: number | null;     // o que falta dividido pelos dias de loja que restam (hoje incluído)
  diasRestantes: number;
};
/** Venda do mês × meta: tudo o que está lançado no mês (igual ao Resultado); o ritmo é medido até ontem. */
export function vendaMeta(caixa: { dia: string; faturamento: number }[], meta: number | null, hoje: string): VendaMeta {
  const mes = hoje.slice(0, 7);
  const ontem = dia(hoje, -1);
  const doMes = caixa.filter((c) => c.dia.startsWith(mes) && c.dia <= hoje);
  const vendido = doMes.reduce((t, c) => t + Number(c.faturamento || 0), 0);
  const deOntem = caixa.filter((c) => c.dia === ontem);
  const totalDias = diasDeLoja(`${mes}-01`, fimDoMes(mes));
  const passados = ontem >= `${mes}-01` ? diasDeLoja(`${mes}-01`, ontem) : 0;
  const diasRestantes = diasDeLoja(hoje, fimDoMes(mes));
  const esperado = meta ? (meta * passados) / Math.max(1, totalDias) : null;
  const falta = meta ? Math.max(0, meta - vendido) : null;
  return {
    mes, meta, vendido, diaOntem: ontem,
    ontem: deOntem.length ? deOntem.reduce((t, c) => t + Number(c.faturamento || 0), 0) : null,
    pct: meta ? vendido / meta : null, esperado,
    noRitmo: esperado == null ? null : vendido >= esperado * 0.97,
    falta, porDia: falta != null ? falta / Math.max(1, diasRestantes) : null, diasRestantes,
  };
}
/** Sem caixa no mês: a venda vem da fonte única (venda_do_mes: relatório de vendas ou declarado) e a conta da meta segue igual. */
export function comVendaDaFonte(vm: VendaMeta, valor: number): VendaMeta {
  if (vm.vendido > 0 || !(valor > 0)) return vm;
  const falta = vm.meta ? Math.max(0, vm.meta - valor) : null;
  return { ...vm, vendido: valor, pct: vm.meta ? valor / vm.meta : null, noRitmo: vm.esperado == null ? null : valor >= vm.esperado * 0.97,
    falta, porDia: falta != null ? falta / Math.max(1, vm.diasRestantes) : null };
}
/** A venda média por mês dos últimos meses fechados (para os meses de estoque). */
export function mediaMensal(caixa: { dia: string; faturamento: number }[], hoje: string, meses = 3): number | null {
  const atual = hoje.slice(0, 7);
  const por = new Map<string, number>();
  for (const c of caixa) { const m = c.dia.slice(0, 7); if (m < atual) por.set(m, (por.get(m) ?? 0) + Number(c.faturamento || 0)); }
  const ult = [...por.keys()].sort().reverse().slice(0, meses);
  return ult.length ? ult.reduce((t, m) => t + (por.get(m) ?? 0), 0) / ult.length : null;
}

// ───── Estoque ─────
export type FotoEstoque = { data: string; valor_custo: number | null; valor_venda: number | null; pecas: number | null };
export type ResumoEstoque = { valor: number | null; base: "custo" | "venda" | null; meses: number | null; variacao: number | null; data: string | null;
  /** Os dois preços da mesma foto, sempre lado a lado na tela (null = não veio no relatório). */
  custo: number | null; venda: number | null; varCusto: number | null; varVenda: number | null };
/** "Preço de custo R$ X · Preço de venda R$ Y": o estoque sempre com os dois valores, sem etiqueta de base. */
export function doisPrecos(custo: number | null, venda: number | null, fmt: (v: number) => string) {
  return `Preço de custo ${custo != null ? fmt(custo) : "não veio no relatório"} · Preço de venda ${venda != null ? fmt(venda) : "não veio no relatório"}`;
}
/** Estoque hoje = R$ X = Y meses de venda. Meses pela venda (preço de venda) ou, sem ele, pelo custo (aproximado). */
export function resumoEstoque(fotos: FotoEstoque[], vendaMediaMes: number | null): ResumoEstoque {
  // Só vale a foto que trouxe valor (a custo ou a venda): um relatório só com peças não apaga o número da foto anterior.
  const [a, b] = [...fotos].filter((f) => f.valor_custo != null || f.valor_venda != null).sort((x, y) => y.data.localeCompare(x.data));
  if (!a) return { valor: null, base: null, meses: null, variacao: null, data: null, custo: null, venda: null, varCusto: null, varVenda: null };
  const base = a.valor_custo != null ? "custo" : a.valor_venda != null ? "venda" : null;
  const valor = base === "custo" ? Number(a.valor_custo) : base === "venda" ? Number(a.valor_venda) : null;
  const paraMeses = a.valor_venda != null ? Number(a.valor_venda) : valor;
  const ant = b ? (base === "custo" ? b.valor_custo : b.valor_venda) : null;
  return {
    valor, base, data: a.data,
    meses: paraMeses != null && vendaMediaMes ? paraMeses / vendaMediaMes : null,
    variacao: valor != null && ant != null ? valor - Number(ant) : null,
    custo: a.valor_custo != null ? Number(a.valor_custo) : null,
    venda: a.valor_venda != null ? Number(a.valor_venda) : null,
    varCusto: a.valor_custo != null && b?.valor_custo != null ? Number(a.valor_custo) - Number(b.valor_custo) : null,
    varVenda: a.valor_venda != null && b?.valor_venda != null ? Number(a.valor_venda) - Number(b.valor_venda) : null,
  };
}
/** Foto de estoque com a leitura das partes (relatório grande entra em partes; ver migração 0310). */
export type FotoComPartes = FotoEstoque & { id: string; loja: string | null; arquivo?: string | null; criado_em?: string | null; completa?: boolean | null; partes_total?: number | null; partes_lidas?: number | null; partes_falhas?: number | null };
/** Relatório mais novo que ainda está sendo lido: não vira número, só o aviso "X de Y partes". */
export type EstoqueEmLeitura = { loja: string; data: string; lidas: number; total: number; falhas: number };
export type FotoVigente = FotoEstoque & { ids: string[]; lojas: { loja: string; data: string }[];
  /** Total provado contra o arquivo inteiro (fonte única, lib/estoque-unico.ts): as suspeitas de leitura parcial não se aplicam. */
  provada?: boolean;
  /** Leitura suspeita de parcial (o total do relatório pode não ter vindo inteiro): o motivo. Sem selo nem orientação. */
  suspeita?: string | null;
  /** Relatórios mais novos que trouxeram só parte do estoque: ficaram de lado (não substituem o total). */
  parciais?: { loja: string; data: string; valor_custo: number | null; valor_venda: number | null; pecas: number | null }[] };
/** A foto mais nova traz só uma parte da anterior? Compara no mesmo preço (venda com venda, custo com custo) e as peças. */
export function parcialFrente(nova: FotoEstoque, anterior: FotoEstoque): boolean {
  const r = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null && Number(b) > 0 ? Number(a) / Number(b) : null);
  const rv = r(nova.valor_venda, anterior.valor_venda) ?? r(nova.valor_custo, anterior.valor_custo);
  const rp = r(nova.pecas, anterior.pecas);
  return (rv != null && rv < 0.4) || (rp != null && rp < 0.4);
}

/** O total que vale é o do próprio relatório (rodapé "Total CUSTO * ESTOQUE"), quando ele traz: a soma lida fica como conferência. */
export function comTotalDoRelatorio<T extends { valor_custo: number | null; valor_venda: number | null; total_relatorio_custo?: number | null; total_relatorio_venda?: number | null }>(f: T): T {
  return { ...f, valor_custo: f.total_relatorio_custo ?? f.valor_custo, valor_venda: f.total_relatorio_venda ?? f.valor_venda };
}

/** Sinais de que a foto não traz o total do relatório (proteção imediata, 23/12/2026): o mesmo relatório lido em
 *  partes separadas na mesma data (totais muito diferentes entre si) ou um total que despencou desde a foto anterior. */
export function suspeitaDaFoto(atual: FotoComPartes, daLoja: FotoComPartes[]): string | null {
  const v = (f: FotoComPartes) => Number(f.valor_custo ?? f.valor_venda ?? 0);
  const mesmaData = daLoja.filter((f) => f.data === atual.data && f.completa !== false && (f.valor_custo != null || f.valor_venda != null));
  const arquivos = new Set(mesmaData.map((f) => f.arquivo ?? f.id));
  if (arquivos.size > 2 || /_parte\d+/i.test(atual.arquivo ?? "")) {
    const vs = mesmaData.map(v).filter((x) => x > 0);
    if (vs.length > 2 || /_parte\d+/i.test(atual.arquivo ?? "")) return `o relatório chegou em ${arquivos.size} partes, lidas como relatórios separados`;
  }
  if (arquivos.size === 2) {
    const vs = mesmaData.map(v).filter((x) => x > 0);
    if (vs.length === 2 && Math.max(...vs) / Math.min(...vs) > 1.5) return "dois relatórios do mesmo dia com totais muito diferentes";
  }
  const anterior = daLoja.find((f) => f.data < atual.data && f.completa !== false && v(f) > 0);
  // No mesmo preço (custo com custo, venda com venda): misturar os dois dá queda que não existe.
  const mesmo = (f: FotoComPartes) => Number((atual.valor_custo != null && f.valor_custo != null ? f.valor_custo : atual.valor_venda != null && f.valor_venda != null ? f.valor_venda : null) ?? 0);
  const va = anterior ? (atual.valor_custo != null && anterior.valor_custo != null ? Number(atual.valor_custo) : atual.valor_venda != null && anterior.valor_venda != null ? Number(atual.valor_venda) : 0) : 0;
  if (anterior && va > 0 && mesmo(anterior) > 0 && va < mesmo(anterior) * 0.4) return `o total caiu ${Math.round((1 - va / mesmo(anterior)) * 100)}% desde a foto de ${anterior.data.split("-").reverse().join("/")}: a leitura pode ter ficado pela metade`;
  return null;
}

/** Meses de estoque abaixo de 1 em loja de moda não é estoque enxuto: é sinal de total lido pela metade. */
export const MESES_MINIMO_CONFIAVEL = 1;
/** Valor declarado pela loja muito diferente do relatório: mostra os dois, sem orientação. */
export function divergeDoDeclarado(relatorio: number | null, declarado: number | null) {
  if (!relatorio || !declarado) return false;
  return Math.max(relatorio, declarado) / Math.min(relatorio, declarado) > 1.5;
}
/** Estoque vigente: em cada loja, a foto COMPLETA mais recente (parcial nunca vira o número de cabeça).
 *  Com várias lojas e nenhuma escolhida, soma a última foto completa de cada uma; a data é a base mais antiga.
 *  Devolve [atual, anterior] (para a variação) e os relatórios mais novos ainda em leitura. */
export function estoqueVigente(todas: FotoComPartes[], loja = ""): { fotos: FotoVigente[]; emLeitura: EstoqueEmLeitura[] } {
  const k = (f: FotoComPartes) => (f.loja ?? "").trim();
  const chaves = [...new Set(todas.map(k))];
  const usar = loja ? (chaves.includes(loja) ? [loja] : chaves.includes("") ? [""] : [])
    : (chaves.some((c) => c) ? chaves.filter((c) => c) : [""]);
  const porLoja = usar.map((c) => {
    // Mesma data: vale a que chegou por último.
    const daLoja = todas.filter((f) => k(f) === c).sort((a, b) => b.data.localeCompare(a.data) || (b.criado_em ?? "").localeCompare(a.criado_em ?? ""));
    // Foto sem valor (a custo nem a venda) não vira o número: só peças não apaga o estoque da foto anterior.
    const todasCompletas = daLoja.filter((f) => f.completa !== false && (f.valor_custo != null || f.valor_venda != null));
    // Relatório parcial nunca substitui o total (adendo do Envio 2, 23/12/2026): a foto mais nova que trouxe só uma parte
    // do estoque da anterior (valor no mesmo preço ou peças abaixo de 40%) fica de lado, com o aviso; vale a anterior.
    const parciais: FotoComPartes[] = [];
    let completas = todasCompletas;
    while (completas.length > 1 && parcialFrente(completas[0], completas[1])) { parciais.push(completas[0]); completas = completas.slice(1); }
    const atual = completas[0];
    const nova = daLoja.find((f) => f.completa === false && (!atual || f.data > atual.data));
    return { c, completas, nova, parciais };
  });
  const soma = (fs: FotoComPartes[], campo: "valor_custo" | "valor_venda" | "pecas") => {
    const v = fs.map((f) => f[campo]).filter((x) => x != null);
    return v.length ? v.reduce((t: number, x) => t + Number(x), 0) : null;
  };
  const deLado = porLoja.flatMap((x) => x.parciais);
  const juntar = (fs: FotoComPartes[], comSuspeita = false): FotoVigente => ({
    parciais: comSuspeita && deLado.length ? deLado.map((f) => ({ loja: k(f), data: f.data, valor_custo: f.valor_custo, valor_venda: f.valor_venda, pecas: f.pecas })) : undefined,
    data: fs.map((f) => f.data).sort()[0], valor_custo: soma(fs, "valor_custo"), valor_venda: soma(fs, "valor_venda"), pecas: soma(fs, "pecas"),
    ids: fs.map((f) => f.id), lojas: fs.map((f) => ({ loja: k(f), data: f.data })),
    suspeita: comSuspeita ? fs.map((f) => { const m = suspeitaDaFoto(f, todas.filter((g) => k(g) === k(f)).sort((a, b) => b.data.localeCompare(a.data))); return m ? `${k(f) ? `${k(f)}: ` : ""}${m}` : null; }).filter(Boolean).join(" · ") || null : null,
  });
  const fotos: FotoVigente[] = [];
  const atuais = porLoja.map((x) => x.completas[0]).filter(Boolean);
  if (atuais.length) {
    fotos.push(juntar(atuais, true));
    // Variação só quando todas as lojas têm a foto anterior (senão a conta mistura lojas).
    const anteriores = porLoja.map((x) => x.completas[1]);
    if (porLoja.every((x) => x.completas[0]) && anteriores.every(Boolean)) fotos.push(juntar(anteriores as FotoComPartes[]));
  }
  const emLeitura = porLoja.filter((x) => x.nova).map((x) => ({ loja: x.c, data: x.nova!.data, lidas: x.nova!.partes_lidas ?? 0, total: x.nova!.partes_total ?? 0, falhas: x.nova!.partes_falhas ?? 0 }));
  return { fotos, emLeitura };
}
/** A frase do relatório em leitura, para ficar ao lado do número vigente. */
export function fraseEmLeitura(l: EstoqueEmLeitura[], nomeLoja: (s: string) => string = (s) => s): string {
  return l.map((x) => `${x.loja ? `${nomeLoja(x.loja)}: ` : ""}relatório de ${x.data.split("-").reverse().join("/")} em leitura, ${x.lidas} de ${x.total} partes${x.falhas ? ` (${x.falhas} não ${x.falhas === 1 ? "abriu" : "abriram"}: a equipe vai pedir de novo)` : ""}`).join(" · ");
}
export type Posicao = { produto: string; codigo: string | null; quantidade: number | null; custo: number | null; venda: number | null; ultima_entrada: string | null; categoria?: string | null };
export type ItemVendido = { produto: string; codigo: string | null; quantidade: number; valor: number; dia: string };
const chave = (p: { produto: string; codigo: string | null }) => (p.codigo?.trim() || p.produto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim());
/** Produtos parados: estão no estoque e não venderam nos últimos X dias (só com o detalhe de vendas cobrindo esse período). */
/** Parados (sem venda há X dias) entre os produtos da posição do estoque. A posição pode vir parcial (relatório longo: o Hub
 *  guarda os produtos de maior valor parado primeiro); `cobertura` = peças da posição ÷ peças do relatório. Abaixo de 90%,
 *  "parcial" = a lista vale só para os produtos lidos e nunca pode virar "nenhum parado". */
/** Leitura total do estoque: análise de produto (parados, marcas) só com a lista cobrindo 98% das peças do relatório. */
export const COBERTURA_MINIMA = 0.98;
export function parados(posicao: Posicao[], vendidos: ItemVendido[], hoje: string, dias = 60, pecasDoRelatorio: number | null = null) {
  const desde = dia(hoje, -dias);
  const venderam = new Set(vendidos.filter((v) => v.dia >= desde && v.quantidade > 0).map(chave));
  const lista = posicao.filter((p) => (p.quantidade ?? 0) > 0 && !venderam.has(chave(p)))
    .map((p) => ({ ...p, valor: (p.quantidade ?? 0) * (p.custo ?? p.venda ?? 0) }))
    .sort((a, b) => b.valor - a.valor);
  const pecasPos = posicao.reduce((t, p) => t + Math.max(0, Number(p.quantidade ?? 0)), 0);
  const cobertura = pecasDoRelatorio && pecasDoRelatorio > 0 ? Math.min(1, pecasPos / Number(pecasDoRelatorio)) : 1;
  const somaDe = (k: "custo" | "venda") => lista.some((p) => p[k] != null) ? lista.reduce((t, p) => t + (p.quantidade ?? 0) * (Number(p[k]) || 0), 0) : null;
  // Por categoria do cadastro (a mesma da lista de estoque): peças, preço de custo, preço de venda e tempo parado
  // (dias desde a última entrada, quando o relatório traz a data).
  const grupos = new Map<string, { categoria: string; produtos: number; pecas: number; custo: number | null; venda: number | null; dias: number[] }>();
  for (const p of lista) {
    const cat = p.categoria?.trim() ? p.categoria.trim().toLowerCase().replace(/(^|\s)\p{L}/gu, (l) => l.toUpperCase()) : "Sem categoria";
    const g = grupos.get(cat) ?? { categoria: cat, produtos: 0, pecas: 0, custo: null, venda: null, dias: [] };
    const q = Math.max(0, Number(p.quantidade ?? 0));
    g.produtos += 1; g.pecas += q;
    if (p.custo != null) g.custo = (g.custo ?? 0) + q * Number(p.custo);
    if (p.venda != null) g.venda = (g.venda ?? 0) + q * Number(p.venda);
    if (p.ultima_entrada && /^\d{4}-\d{2}-\d{2}/.test(p.ultima_entrada)) g.dias.push(Math.max(0, Math.round((Date.parse(hoje) - Date.parse(p.ultima_entrada.slice(0, 10))) / 86_400_000)));
    grupos.set(cat, g);
  }
  const porCategoria = [...grupos.values()].map(({ dias: ds, ...g }) => ({ ...g, diasParado: ds.length ? Math.round(ds.reduce((t, x) => t + x, 0) / ds.length) : null }))
    .sort((a, b) => (b.custo ?? b.venda ?? 0) - (a.custo ?? a.venda ?? 0));
  return { n: lista.length, lista, soma: lista.reduce((t, p) => t + p.valor, 0), somaCusto: somaDe("custo"), somaVenda: somaDe("venda"), base: posicao.some((p) => p.custo != null) ? "custo" as const : "venda" as const,
    cobertura, parcial: cobertura < COBERTURA_MINIMA, produtosLidos: posicao.length, porCategoria, diasVendas: dias, parcialDias: dias < 60 };
}
/** Quantos dias de vendas por produto o Hub tem até hoje (no máximo 60): parado se mede nessa janela. */
export function diasDeVendas(vendidos: ItemVendido[], hoje: string) {
  if (!vendidos.length) return 0;
  const primeiro = vendidos.reduce((m, v) => (v.dia < m ? v.dia : m), vendidos[0].dia);
  return Math.min(60, Math.max(1, Math.round((Date.parse(hoje) - Date.parse(primeiro)) / 86_400_000) + 1));
}
/** Campeões: os mais vendidos (em valor) nos últimos X dias. */
export function campeoes(vendidos: ItemVendido[], hoje: string, dias = 30, n = 10) {
  const desde = dia(hoje, -dias);
  const por = new Map<string, { produto: string; quantidade: number; valor: number }>();
  for (const v of vendidos.filter((x) => x.dia >= desde)) {
    const k = chave(v); const a = por.get(k) ?? { produto: v.produto, quantidade: 0, valor: 0 };
    a.quantidade += Number(v.quantidade) || 0; a.valor += Number(v.valor) || 0; por.set(k, a);
  }
  return [...por.values()].sort((a, b) => b.valor - a.valor).slice(0, n);
}
/** O detalhe de vendas cobre os últimos X dias? (sem isso, "parado" seria falso). */
export const detalheCobre = (vendidos: ItemVendido[], hoje: string, dias = 60) => vendidos.some((v) => v.dia <= dia(hoje, -dias + 7));

// ───── Crediário ─────
export type FotoCrediario = { data: string; a_receber: number | null; vencido_1_30: number | null; vencido_31_60: number | null; vencido_60: number | null; recebido_semana: number | null; atrasados: { nome: string; whatsapp: string; valor: number; dias: number }[] };
/** A regra do crediário: o crediário vendido no mês não passa de 5% do que entrou (a mesma do Fechamento de caixa). */
export const REGRA_CREDIARIO = 0.05;
export function resumoCrediario(fotos: FotoCrediario[], crediarioVendidoMes: number | null, faturamentoMes: number) {
  const [a, b] = [...fotos].sort((x, y) => y.data.localeCompare(x.data));
  const vencido = a ? [a.vencido_1_30, a.vencido_31_60, a.vencido_60].reduce<number | null>((t, v) => (v == null ? t : (t ?? 0) + Number(v)), null) : null;
  const pct = crediarioVendidoMes != null && faturamentoMes > 0 ? crediarioVendidoMes / faturamentoMes : null;
  return {
    data: a?.data ?? null, aReceber: a?.a_receber != null ? Number(a.a_receber) : null, vencido,
    faixas: a ? { ate30: a.vencido_1_30, ate60: a.vencido_31_60, mais60: a.vencido_60 } : null,
    recebidoSemana: a?.recebido_semana != null ? Number(a.recebido_semana) : null,
    emAtraso: a?.atrasados?.length ?? 0, atrasados: a?.atrasados ?? [],
    variacao: a?.a_receber != null && b?.a_receber != null ? Number(a.a_receber) - Number(b.a_receber) : null,
    pctRegra: pct, dentroDaRegra: pct == null ? null : pct <= REGRA_CREDIARIO,
  };
}

/** Medidas do crediário que o Contrato de Foco de uma loja pode usar no lugar do padrão (onde o Foco mede diferente, vale o Foco). */
export type MedidaCrediario = "regra_5" | "recebido_do_vendido";
/** "% do vendido a prazo recebido no mês": o recebido do crediário no mês (soma do recebido das semanas, pelos relatórios de
 *  contas a receber com data no mês) ÷ o vendido a prazo no mês (crediário do Fechamento de caixa). */
export function recebidoDoVendido(fotos: FotoCrediario[], vendidoPrazoMes: number | null, mes: string) {
  const porData = new Map<string, number>();
  for (const f of fotos) if (f.data.startsWith(mes) && f.recebido_semana != null) porData.set(f.data, Number(f.recebido_semana));
  const recebido = porData.size ? [...porData.values()].reduce((t, v) => t + v, 0) : null;
  const pct = recebido != null && vendidoPrazoMes ? recebido / vendidoPrazoMes : null;
  const falta = vendidoPrazoMes == null ? "o caixa do mês com a venda a prazo" : !vendidoPrazoMes ? "venda a prazo no mês (ainda não houve)"
    : recebido == null ? "o recebido do crediário (relatório de contas a receber da semana)" : null;
  return { recebido, vendido: vendidoPrazoMes, pct, semanas: porData.size, falta };
}

