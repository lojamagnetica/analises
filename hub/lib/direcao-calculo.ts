// Direção do dia no Início da loja (sem banco, dá para testar): a ação nº 1, a lista única da semana,
// as frases das 4 frentes e a projeção do mês. Regra: nenhum número sem a frase do que ele significa e o botão do que fazer.
// Rode com: node --experimental-strip-types lib/direcao-calculo.test.ts

import { portaPeloTexto } from "./mapa-final.ts";
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const meses = (m: number) => m.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

// ───── Lista única da semana ─────

export type TipoPend = "caixa" | "numeros" | "foco" | "relatorio" | "combinado" | "plano" | "plano_mes" | "planeje" | "dados";
export type Pend = {
  chave: string; tipo: TipoPend; texto: string;
  /** "AAAA-MM-DD"; sem prazo vai para o fim da lista. */
  prazo: string | null;
  href: string; botao: string;
  detalhe?: string;
  /** Combinado: dá para marcar como feito ali mesmo. */
  combinadoId?: string;
};

/** Ordem por prazo (atrasado primeiro, sem prazo no fim). */
export function ordenarSemana(lista: Pend[]): Pend[] {
  return [...lista].sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") || a.texto.localeCompare(b.texto));
}
export const atrasada = (p: Pend, hoje: string) => !!p.prazo && p.prazo < hoje;
export const paraHoje = (p: Pend, hoje: string) => p.prazo === hoje;

// ───── Ação nº 1 do dia ─────

export type EstadoDia = {
  hoje: string;
  /** Dias de loja desta semana, até ontem, sem caixa lançado. */
  caixaFaltam: string[];
  /** Loja sem a Gestão no menu: manda só os números da semana passada. */
  numerosFaltam: boolean;
  vendaDiaria: boolean;
  focoSemAcordo: boolean;
  /** Relatórios do mapa de fontes ainda não enviados, com o prazo. */
  relatorios: { titulo: string; prazo: string; mensal?: boolean }[];
  /** Ritmo do dia (do placar do Meu dia). */
  meta: { metaHoje: number; ontem: number | null; metaOntem: number | null; abaixo: number | null; frase?: string | null } | null;
  /** Clientes da Carteira para chamar: o que está pendente e o que vence até amanhã. */
  chamar: { pendentes: number; vencendo: number; prazo: string | null };
  /** Posts da semana com data que já passou e ainda não marcados como publicados. */
  conteudoAtrasado: number;
  /** Plano Mensal: tarefas e marcos abertos do mês com prazo até hoje (o que vence primeiro vem antes). */
  planoMes?: { texto: string; prazo: string; responsavel?: string | null }[];
};

export type Acao = { chave: string; titulo: string; porque: string; href: string; botao: string; urgente: boolean };

/** Uma ação só, pela ordem de prioridade do método. Resolvida a nº 1, a próxima assume. */
export function acaoNumeroUm(e: EstadoDia): Acao | null {
  return filaDoDia(e)[0] ?? null;
}

/** A fila inteira, na ordem: o Início mostra só a primeira. */
export function filaDoDia(e: EstadoDia): Acao[] {
  const fila: Acao[] = [];
  // 1) Caixa atrasado: sem o dado, nada funciona.
  if (e.caixaFaltam.length) {
    const n = e.caixaFaltam.length;
    fila.push({
      chave: "caixa", urgente: true,
      titulo: e.vendaDiaria ? `Registrar as vendas ${n === 1 ? `de ${ddmm(e.caixaFaltam[0])}` : `de ${n} dias da semana`}` : n === 1 ? `Lançar o caixa de ${ddmm(e.caixaFaltam[0])}` : `Lançar os ${n} dias de caixa que faltam`,
      porque: "Sem o caixa lançado, a meta de hoje, o ritmo do time e a análise da semana ficam sem número.",
      href: e.vendaDiaria ? "/gestao/vendas" : "/gestao/caixa", botao: e.vendaDiaria ? "Registrar agora" : "Lançar o caixa",
    });
  } else if (e.numerosFaltam) {
    fila.push({ chave: "numeros", urgente: true, titulo: "Mandar os números da semana passada", porque: "É com eles que a Camilla faz a sua análise da semana.", href: "/inicio#caixa-semana", botao: "Mandar os números" });
  }
  // 2) Contrato de Foco esperando o de acordo da loja.
  if (e.focoSemAcordo) {
    fila.push({ chave: "foco", urgente: true, titulo: "Dar o seu de acordo no Contrato de Foco", porque: "É o resultado nº 1 dos próximos 90 dias: ele vira o norte do seu plano.", href: "/painel", botao: "Ver o contrato" });
  }
  // 3) Relatório devido pelo mapa de fontes (o mais urgente primeiro).
  const rel = [...e.relatorios].sort((a, b) => a.prazo.localeCompare(b.prazo))[0];
  if (rel) {
    const resto = e.relatorios.length - 1;
    fila.push({
      chave: "relatorio", urgente: rel.prazo <= e.hoje,
      titulo: `Enviar ${rel.titulo.toLowerCase()}${resto ? ` (e mais ${resto})` : ""}`,
      porque: `${rel.prazo < e.hoje ? `Venceu em ${ddmm(rel.prazo)}` : rel.prazo === e.hoje ? "Vence hoje" : `Vence ${ddmm(rel.prazo)}`}: ${rel.mensal ? "é com ele que a Camilla fecha a análise do mês que passou." : "é com ele que o Hub mostra o seu estoque e o seu crediário de verdade."}`,
      href: portaPeloTexto(rel.titulo), botao: "Enviar agora",
    });
  }
  // 3b) Plano Mensal: a tarefa do plano do mês que venceu (ou vence hoje).
  const tp = [...(e.planoMes ?? [])].sort((a, b) => a.prazo.localeCompare(b.prazo))[0];
  if (tp) {
    const resto = (e.planoMes?.length ?? 1) - 1;
    fila.push({
      chave: "plano_mes", urgente: tp.prazo < e.hoje,
      titulo: `${tp.texto}${resto ? ` (e mais ${resto} do plano)` : ""}`,
      porque: `${tp.prazo < e.hoje ? `Era para ${ddmm(tp.prazo)}` : "Vence hoje"}${tp.responsavel ? `, com ${tp.responsavel}` : ""}: é um passo do seu Plano Mensal.`,
      href: "/plano-mensal", botao: "Abrir o Plano Mensal",
    });
  }
  // 4) Meta de hoje em risco pelo ritmo (ontem abaixo da meta ou ritmo 10% abaixo do que precisa).
  const m = e.meta;
  if (m && m.metaHoje > 0) {
    const ontemAbaixo = m.ontem != null && m.metaOntem != null && m.ontem < m.metaOntem;
    const ritmoAbaixo = (m.abaixo ?? 0) >= 0.1;
    if (ontemAbaixo || ritmoAbaixo) {
      fila.push({
        chave: "meta", urgente: false,
        titulo: ontemAbaixo ? `Recuperar hoje os ${brl(m.metaOntem! - m.ontem!)} que faltaram ontem` : "Acelerar o ritmo do mês hoje",
        porque: ontemAbaixo ? `Ontem a loja fez ${brl(m.ontem!)} e a meta de ontem era ${brl(m.metaOntem!)}: a diferença entrou na meta de hoje.` : m.frase ?? `Faltam ${brl(m.metaHoje)} por dia para a meta do mês.`,
        href: "/clientes", botao: "Chamar clientes agora",
      });
    }
  }
  // 5) Clientes para chamar vencendo.
  if (e.chamar.vencendo > 0) {
    fila.push({
      chave: "chamar", urgente: false,
      titulo: `Cobrar do time ${plural(e.chamar.vencendo, "cliente", "clientes")} para chamar`,
      porque: `A lista vence ${!e.chamar.prazo || e.chamar.prazo <= e.hoje ? "hoje" : `em ${ddmm(e.chamar.prazo)}`}: confira com o time quem ainda não foi chamada. Cada cliente chamada é uma chance de venda esta semana.`,
      href: "/gestao/vez", botao: "Ver quem já chamou",
    });
  }
  // 6) Conteúdo da semana não publicado.
  if (e.conteudoAtrasado > 0) {
    fila.push({
      chave: "conteudo", urgente: false,
      titulo: `Publicar ${e.conteudoAtrasado === 1 ? "o post que ficou para trás" : `os ${e.conteudoAtrasado} posts que ficaram para trás`}`,
      porque: "Conteúdo planejado e não postado é cliente que não viu a loja esta semana.",
      href: "/conteudo/semana", botao: "Abrir o conteúdo",
    });
  }
  return fila;
}

// ───── As 4 frentes ─────

export type Cor = "verde" | "amarelo" | "vermelho" | "apagada";
export type FrenteDia = { id: "estoque" | "pessoas" | "clientes" | "conteudo"; nome: string; cor: Cor; frase: string; href: string; botao: string };

/** Parados da mesma conta de Estoque e do Plano (parados() sobre a foto vigente): as categorias que mais seguram dinheiro. */
export type ParadosDoDia = { n: number; soma: number; parcial?: boolean; periodo?: string; categorias?: { categoria: string; valor: number; dias: number | null }[] };
export type EntradaFrentes = {
  estoque: { semFonte: boolean; naoSeAplica: boolean; valor: number | null; meses: number | null; parados: ParadosDoDia | null; ativar: string;
    /** Leitura suspeita de parcial (o total pode não ter vindo inteiro): sem cor, sem meses, sem orientação. */
    suspeita?: string | null; provada?: boolean; declarado?: number | null; daLoja?: boolean; vendaRelatorio?: number | null };
  pessoas: { solo: boolean; vendedoras: { nome: string; problema: string; faltaRitmo: number | null; vendas: number }[]; carteira?: string | null };
  clientes: { crediario: { semFonte: boolean; naoSeAplica: boolean; vencido: number | null; aReceber: number | null; emAtraso: number | null } ; chamar: number; ativar: string };
  conteudo: { planejados: number; publicados: number; campanha: string | null };
};

export function frentesDoDia(e: EntradaFrentes): FrenteDia[] {
  return [frenteEstoque(e.estoque), frentePessoas(e.pessoas), frenteClientes(e.clientes), frenteConteudo(e.conteudo)];
}

function frenteEstoque(x: EntradaFrentes["estoque"]): FrenteDia {
  const base = { id: "estoque" as const, nome: "Estoque", href: "/estoque", botao: "Ver o estoque" };
  if (x.naoSeAplica) return { ...base, cor: "apagada", frase: "Esta frente não se aplica à sua loja." };
  if (x.valor == null) return { ...base, cor: "apagada", frase: `Sem base: esta frente acende quando o relatório de estoque começar a subir. ${x.ativar}`, href: "/estoque-compras/relatorios#relatorios", botao: "Enviar o estoque" };
  // Número que só a loja digitou: aparece como declarado, sem meses e sem orientação de compra.
  if (x.daLoja) return { ...base, cor: "apagada", frase: `Sem base no relatório. Declarado pela loja: ${brl(x.valor)}. A orientação de compra acende com o relatório de estoque. ${x.ativar}`, href: "/estoque-compras/relatorios#relatorios", botao: "Enviar o estoque" };
  // Proteção (23/12/2026): leitura parcial nunca vira selo, meses de venda ou "siga comprando".
  const suspeita = x.suspeita ?? (!x.provada && x.meses != null && x.meses < 1 ? "deu menos de 1 mês de venda, pouco demais para o total inteiro" : null);
  if (suspeita) return { ...base, cor: "apagada", frase: `Análise parcial: o Hub leu ${brl(x.valor)} do relatório, mas ${suspeita}. Este número não é o total do estoque: sem orientação de compra até a leitura completa.${x.declarado ? ` Declarado pela loja: ${brl(x.declarado)}.` : ""}`, href: "/estoque-compras/relatorios#relatorios", botao: "Ver o relatório" };
  // O declarado nos Dados da loja é a preço de venda: compara com o preço de venda do relatório.
  if (x.declarado && x.vendaRelatorio && Math.max(x.vendaRelatorio, x.declarado) / Math.min(x.vendaRelatorio, x.declarado) > 1.5) return { ...base, cor: "apagada", frase: `Relatório: ${brl(x.vendaRelatorio)} a preço de venda · Declarado pela loja: ${brl(x.declarado)}. Os dois não batem: sem orientação de compra até conferir.`, href: "/estoque-compras/relatorios#relatorios", botao: "Ver o relatório" };
  // As 3 categorias que mais seguram dinheiro parado (com o tempo parado). Análise parcial nunca esconde: diz que é parcial.
  const cats = (x.parados?.categorias ?? []).slice(0, 3).map((c) => `${c.categoria} (${brl(c.valor)}${c.dias != null ? `, ${c.dias} dias` : ""})`);
  const par = x.parados && x.parados.n
    ? ` Gire os ${plural(x.parados.n, "produto parado", "produtos parados")} (${brl(x.parados.soma)}) antes de comprar${cats.length ? `: ${cats.join(", ")}` : ""}.${x.parados.periodo ? ` Parado medido em ${x.parados.periodo}${x.parados.parcial ? ": indício, não certeza" : ""}.` : x.parados.parcial ? " Análise parcial." : ""}`
    : " Gire o que está parado antes de comprar.";
  if (x.meses == null) return { ...base, cor: "apagada", frase: `${brl(x.valor)} em estoque. ${x.provada && x.vendaRelatorio == null ? "O relatório não traz o preço de venda, por isso não dá para dizer quantos meses de venda ele cobre." : "Os meses de venda aparecem quando a loja tiver um mês de caixa fechado no Hub."}${x.parados?.n ? par : ""}` };
  // Poucos meses de venda no total não quer dizer estoque na medida: com mais de 30% do valor sem venda, primeiro girar.
  const presoNoParado = !!x.provada && !!x.parados && x.parados.soma > 0.3 * x.valor;
  const cor: Cor = x.meses > 4.5 ? "vermelho" : x.meses > 3 || presoNoParado ? "amarelo" : "verde";
  return { ...base, cor, frase: `${brl(x.valor)} = ${meses(x.meses)} ${x.meses >= 1.5 ? "meses" : "mês"} de venda.${cor === "verde" ? " Estoque na medida: siga comprando pelo que mais vende." : par}` };
}

function frentePessoas(x: EntradaFrentes["pessoas"]): FrenteDia {
  const base = { id: "pessoas" as const, nome: "Pessoas", href: "/inicio#seu-time", botao: "Ver o time" };
  if (x.solo) return { ...base, cor: "apagada", frase: "Loja sem equipe: o seu ritmo está em Hoje e no Mês.", href: "/gestao/resultado", botao: "Ver o resultado" };
  const comVenda = x.vendedoras.filter((v) => v.vendas > 0 && v.problema !== "sem");
  if (!x.vendedoras.length) return { ...base, cor: "apagada", frase: "Esta frente acende quando o time estiver cadastrado em Minha equipe.", href: "/pessoas", botao: "Cadastrar o time" };
  if (!comVenda.length) return { ...base, cor: "apagada", frase: "Esta frente acende quando o caixa for lançado por vendedora.", href: "/gestao/caixa", botao: "Lançar o caixa" };
  const atencao = comVenda.filter((v) => ["pa", "pm", "volume"].includes(v.problema));
  const ok = comVenda.length - atencao.length;
  const cor: Cor = !atencao.length ? "verde" : atencao.length * 2 > comVenda.length ? "vermelho" : "amarelo";
  const motivo = (v: (typeof atencao)[number]) => v.problema === "pa" ? "está vendendo uma peça só" : v.problema === "pm" ? "está vendendo as peças mais baratas" : v.faltaRitmo ? `está ${brl(v.faltaRitmo)} abaixo do ritmo` : "está abaixo do ritmo";
  const frase = !atencao.length ? `${plural(comVenda.length, "vendedora", "vendedoras")} no ritmo da meta. Reconheça o time na direção de hoje.`
    : `${ok} de ${comVenda.length} no ritmo da meta. ${atencao[0].nome} ${motivo(atencao[0])}${atencao.length > 1 ? ` (e mais ${atencao.length - 1})` : ""}: o feedback está pronto.`;
  return { ...base, cor, frase: x.carteira ? `${frase} ${x.carteira}.` : frase };
}

function frenteClientes(x: EntradaFrentes["clientes"]): FrenteDia {
  const base = { id: "clientes" as const, nome: "Clientes", href: "/clientes", botao: "Abrir as clientes" };
  const c = x.crediario;
  const temCred = !c.naoSeAplica && c.aReceber != null;
  if (!temCred && !x.chamar) {
    if (!c.naoSeAplica && c.semFonte) return { ...base, cor: "apagada", frase: `Esta frente acende quando o relatório de crediário começar a subir. ${x.ativar}`, href: "/clientes/crediario#relatorios", botao: "Enviar o crediário" };
    return { ...base, cor: "verde", frase: "Nenhuma cliente para chamar hoje. Aproveite para fazer o pós-venda de quem comprou ontem." };
  }
  const partes: string[] = [];
  if (temCred) partes.push(c.vencido ? `Venceu ${brl(c.vencido)} no crediário${c.emAtraso ? ` (${plural(c.emAtraso, "cliente", "clientes")})` : ""}` : "Crediário em dia");
  if (x.chamar) partes.push(`${plural(x.chamar, "cliente", "clientes")} para o time chamar`);
  const pctVenc = temCred && c.aReceber ? (c.vencido ?? 0) / c.aReceber : 0;
  const cor: Cor = pctVenc > 0.1 ? "vermelho" : (c.vencido ?? 0) > 0 || x.chamar > 0 ? "amarelo" : "verde";
  const acao = (c.vencido ?? 0) > 0 ? " Cobre primeiro quem venceu há mais tempo." : x.chamar ? " A mensagem de cada uma já está no link de cada vendedora." : "";
  return { ...base, cor, frase: `${partes.join("; ")}.${acao}`, ...(x.chamar && !(c.vencido ?? 0) ? { href: "/gestao/vez", botao: "Ver quem já chamou" } : {}) };
}

function frenteConteudo(x: EntradaFrentes["conteudo"]): FrenteDia {
  const base = { id: "conteudo" as const, nome: "Conteúdo", href: "/conteudo/semana", botao: "Abrir o conteúdo" };
  // A campanha com o status único (statusCampanha): "em preparação" ou "vendendo".
  const camp = x.campanha ? ` Campanha ${x.campanha}.` : "";
  if (!x.planejados) return { ...base, cor: "apagada", frase: `Esta frente acende quando o conteúdo da semana estiver planejado no Hub.${camp}` };
  const pct = x.publicados / x.planejados;
  const cor: Cor = pct >= 1 ? "verde" : pct >= 0.6 ? "amarelo" : "vermelho";
  const falta = x.planejados - x.publicados;
  return { ...base, cor, frase: `${x.publicados} de ${x.planejados} posts da semana publicados.${falta ? ` ${falta === 1 ? "Falta 1" : `Faltam ${falta}`}: poste ou marque como publicado.` : " Semana em dia."}${camp}` };
}

// ───── Seu mês ─────

/** Projeção pelo ritmo até ontem: o que a loja fecha se continuar vendendo como vendeu até aqui. */
export function projecaoDoMes(p: { ate: number; ritmo: number | null; restantes: number }): number | null {
  return p.ritmo == null ? null : Math.round(p.ate + p.ritmo * p.restantes);
}

export function fraseDoMes(p: { meta: number | null; vendido: number; projecao: number | null; porDia: number | null }): string {
  if (!p.meta) return `${brl(p.vendido)} vendidos no mês. Sem meta no plano do mês: monte o plano e o Hub mostra o ritmo.`;
  if (p.vendido >= p.meta) return `Meta do mês batida: ${brl(p.vendido)} de ${brl(p.meta)}. Tudo o que vier agora é acima da meta.`;
  if (p.projecao == null) return `Faltam ${brl(p.meta - p.vendido)} para a meta. A projeção aparece depois do primeiro dia de caixa do mês.`;
  if (p.projecao >= p.meta) return `No ritmo atual, fecha em ${brl(p.projecao)}: acima da meta de ${brl(p.meta)}. Mantenha o ritmo.`;
  return `No ritmo atual, fecha em ${brl(p.projecao)}. Faltam ${brl(p.porDia ?? 0)} por dia para a meta de ${brl(p.meta)}.`;
}

// ───── Curva do mês (Seu mês) ─────

export type DiaCurva = { dia: string; valor: number; domingo: boolean; futuro: boolean; hoje: boolean; abaixo: boolean; semCaixa: boolean };
/** Venda de cada dia do mês × o ritmo esperado (a meta dividida pelos dias de loja aberta; domingo não conta).
 *  `abaixo` marca o dia de loja aberta, já fechado e com caixa lançado, que vendeu menos que o ritmo.
 *  Dia sem caixa lançado não conta como abaixo do ritmo (não se sabe quanto vendeu): fica `semCaixa`. */
export function curvaDoMes(p: { hoje: string; caixa: { dia: string; faturamento: number }[]; meta: number | null }) {
  const mes = p.hoje.slice(0, 7);
  const [a, m] = mes.split("-").map(Number);
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const porDia = new Map<string, number>();
  for (const c of p.caixa) if (c.dia.startsWith(mes)) porDia.set(c.dia, (porDia.get(c.dia) ?? 0) + (Number(c.faturamento) || 0));
  const dias: DiaCurva[] = [];
  let abertos = 0;
  for (let i = 1; i <= total; i++) {
    const dia = `${mes}-${String(i).padStart(2, "0")}`;
    const domingo = new Date(`${dia}T12:00:00Z`).getUTCDay() === 0;
    if (!domingo) abertos++;
    dias.push({ dia, valor: Math.round(porDia.get(dia) ?? 0), domingo, futuro: dia > p.hoje, hoje: dia === p.hoje, abaixo: false, semCaixa: !porDia.has(dia) });
  }
  const alvo = p.meta && abertos ? Math.round(p.meta / abertos) : null;
  if (alvo) for (const d of dias) d.abaixo = !d.domingo && !d.semCaixa && d.dia < p.hoje && d.valor < alvo;
  const teto = Math.max(alvo ?? 0, ...dias.map((d) => d.valor), 1);
  return { dias, alvo, teto, diasAbaixo: dias.filter((d) => d.abaixo).length, diasFechados: dias.filter((d) => !d.domingo && !d.semCaixa && d.dia < p.hoje).length };
}
export type Curva = ReturnType<typeof curvaDoMes>;
