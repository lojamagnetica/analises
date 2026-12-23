"use client";

// Meu dia: o norte de gestão da loja. Junta o Fechamento de caixa (por vendedora), a meta do Plano do mês,
// o perfil de cada vendedora, a base de clientes e as ações do mês, e diz o que fazer hoje.
// As regras e os textos ficam aqui em cima, num lugar só, para a Camilla revisar.
import { buscarPlanner } from "@/lib/planner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { MESES } from "@/lib/conteudo";
import { hoje } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";
import { PA_IDEAL, buscarCaixa, fimDoMes, fmtPa, indicadores, somar, somarMes, type Caixa } from "@/lib/caixa";
import { buscarPlano, diasDeLoja, metaDoPlano, metasDasPessoas, semanaDoDia, vendaDoMes, type LinhaPlano } from "@/lib/plano-mes";
import { VANTAGEM, ehDono, principal, quemVende, type Letra } from "@/lib/pessoas";
import { FOCOS, focoSugerido } from "@/lib/missoes";
export { VANTAGEM };
import { moeda } from "@/lib/formato";
import { metasDasVendedoras } from "@/lib/metas-vendedoras";

// ───── Regras (para revisar) ─────

/** Abaixo disso o PA acende vermelho (o ideal do método é 2,5). */
export const PA_ALERTA = 2;
/** Preço médio vendido abaixo de 90% do preço médio do estoque: está vendendo as peças mais baratas. */
export const PM_ALERTA = 0.9;
/** Vendedora abaixo de 85% do ritmo da meta dela. */
export const RITMO_ALERTA = 0.85;
/** Mínimo de vendas no mês para ler os indicadores de uma vendedora. */
export const VENDAS_MINIMAS = 3;
/** Reta final: faltando estes dias e a loja abaixo do ritmo, é dia de reunião de reta final. */
export const DIAS_RETA_FINAL = 10;

export type Problema = "pa" | "pm" | "volume" | "ok" | "sem";

/** O que está acontecendo, a fala e as 3 ações de cada situação. */
export const SITUACOES: Record<Problema, { titulo: string; fala: string; acoes: string[] }> = {
  pa: {
    titulo: "PA baixo",
    fala: "você está vendendo, mas a cliente sai quase sempre com uma peça só.",
    acoes: [
      "Oferecer a peça que combina em todo atendimento: a escolhida e o que combina",
      "Meta de PA 2 até o fim da semana, conferida no fim de cada dia",
      "Treino de 10 minutos com o script da peça complementar",
    ],
  },
  pm: {
    titulo: "Vendendo as peças mais baratas",
    fala: "você está vendendo as peças mais baratas.",
    acoes: [
      "Começar o atendimento pelas peças campeãs de maior valor",
      "Falar do benefício (caimento, tecido, ocasião) antes do preço",
      "Separar 3 peças de valor para mostrar em todo atendimento",
    ],
  },
  volume: {
    titulo: "Poucas vendas para a meta",
    fala: "você está abaixo do ritmo da sua meta: o que falta são mais vendas.",
    acoes: [
      "Chamar 5 clientes da carteira dela por dia no WhatsApp",
      "Abordar toda cliente que entra em até 1 minuto",
      "Agendar 2 atendimentos na semana (horário marcado ou malinha)",
    ],
  },
  ok: {
    titulo: "No ritmo da meta",
    fala: "você está no ritmo da sua meta.",
    acoes: [
      "Reconhecer na frente do time",
      "Desafio da semana: superar o próprio PA",
      "Ensinar o que funciona para quem está abaixo",
    ],
  },
  sem: {
    titulo: "Sem vendas lançadas",
    fala: "",
    acoes: ["Lançar as vendas dela no Fechamento de caixa todo dia, para o Hub acompanhar"],
  },
};

/** Como abrir e fechar a conversa conforme o perfil (o como falar vem do método, em Gestão de Pessoas). */
export const JEITO: Record<Letra, { abre: string; fecha: string }> = {
  D: { abre: "Direto ao ponto, com o número:", fecha: "Quero ver esse número na sexta." },
  I: { abre: "Comece pelo que ela faz bem:", fecha: "Me conta no fim do dia como foi?" },
  S: { abre: "No particular, com calma:", fecha: "Eu estou junto com você nisso." },
  C: { abre: "Com o número na mão:", fecha: "Vamos acompanhar esse número todo dia." },
};

// ───── Tipos ─────

export type Config = { reuniao?: number; conteudo?: number; planejamento?: number };
export type Rotina = { config: Config; feitos: Record<string, string[]> };
/** Marcado no dia, na visão de todas as lojas ou de uma loja (chave "Loja:tarefa"). */
const temFeito = (l: string[], k: string) => l.some((x) => x === k || x.endsWith(`:${k}`));
export type Vendedora = {
  id: string; nome: string; letra: Letra | null;
  faturamento: number; vendas: number; pecas: number; meta: number | null;
  pa: number | null; tkm: number | null; pm: number | null; problema: Problema; diagnostico: string;
  /** Dona ou sócia que vende: aparece só com os números de venda, sem feedback nem ações. */
  dono?: boolean;
  /** Referências do feedback: o preço médio do estoque e quanto ela está abaixo do ritmo da meta. */
  pmEstoque?: number | null; fontePm?: "estoque" | "loja"; faltaRitmo?: number | null;
};
export type Tarefa = { chave: string; texto: string; href?: string; auto?: boolean };
export type Atitude = { tipo: "CRM" | "Conteúdo" | "Ação"; titulo: string; texto: string; href: string; botao: string };

/** Como a loja trabalha: sozinha (sem equipe), com Vendas do dia e Crediário, e quem ajuda no conteúdo. */
export type Modo = { solo?: boolean; vendaDiaria?: boolean; apoio?: string | null };

export const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dow = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

// ───── Banco ─────

const sb = () => supabaseBrowser();

export async function buscarMeuDia(portalId: string, modo: Modo = {}, lojaPlanner: string | null = "", lojaVenda = "") {
  const agora = hoje();
  const mes = agora.slice(0, 7);
  // Venda do mês: fonte única (venda_do_mes: caixa → relatório de vendas → declarado), da loja que vai ser mostrada.
  const vendaP = vendaDoMes(portalId, mes, lojaVenda).catch(() => null);
  const [caixa, plano, planoProx, { data: equipe }, { data: rot }, { data: clientes }, { data: datas }] = await Promise.all([
    buscarCaixa(portalId, mes),
    buscarPlano(portalId, mes).catch(() => null),
    buscarPlano(portalId, somarMes(mes, 1)).catch(() => null),
    sb().from("loja_equipe").select("id, nome, perfil, funcao, loja").eq("portal_id", portalId).eq("ativo", true).order("nome"),
    sb().from("loja_rotina").select("config, feitos").eq("portal_id", portalId).maybeSingle(),
    sb().from("loja_clientes").select("aniversario, ultima_compra, loja").eq("portal_id", portalId).limit(5000),
    sb().from("datas_comerciais").select("mes, dia, titulo"),
  ]);
  // Planner de gestão liberado: as demandas com dia fixo entram na rotina de hoje (e substituem os dias da "Minha rotina").
  // lojaPlanner null: várias lojas vistas juntas, sem planner (cada loja tem o seu).
  const planner = lojaPlanner === null ? null : await buscarPlanner(portalId, lojaPlanner).catch(() => null);
  // Crediário (loja na mão): as parcelas em aberto para cobrar.
  const { data: cred } = modo.vendaDiaria ? await sb().from("loja_crediario").select("parcelas").eq("portal_id", portalId) : { data: [] };
  // O caixa de ontem pode ser do mês passado (dia 1).
  const ontem = somarDias(agora, -1);
  const caixaOntem = ontem.slice(0, 7) === mes ? caixa.filter((c) => c.dia === ontem) : await buscarCaixa(portalId, ontem.slice(0, 7)).then((l) => l.filter((c) => c.dia === ontem));
  return {
    agora, caixa, caixaOntem, plano, planoProx,
    // Só quem vende entra na meta e no placar da semana (administrativo e financeiro ficam de fora).
    // Quem já tem venda lançada no caixa entra mesmo com função de estoque, cadastro ou envios.
    equipe: quemVende((equipe ?? []) as { id: string; nome: string; perfil: Record<Letra, number> | null; funcao: string | null; loja?: string | null }[],
      Array.from(new Set(caixa.flatMap((c) => (c.vendedoras ?? []).filter((v) => v.pessoa_id && v.vendas > 0).map((v) => v.pessoa_id as string))))),
    // O time ativo inteiro, como está no cadastro: a meta de cada vendedora sai dele (metasDasVendedoras).
    equipeToda: (equipe ?? []) as { id: string; nome: string; funcao: string | null; loja?: string | null }[],
    rotina: { config: (rot?.config ?? {}) as Config, feitos: (rot?.feitos ?? {}) as Record<string, string[]> },
    clientes: (clientes ?? []) as { aniversario: string | null; ultima_compra: string | null; loja?: string | null }[],
    datas: (datas ?? []) as { mes: number; dia: number | null; titulo: string }[],
    parcelas: ((cred ?? []) as { parcelas: { vence: string; valor: number; pago_em: string | null }[] }[]).flatMap((c) => c.parcelas ?? []).filter((x) => !x.pago_em),
    modo,
    planner: planner?.liberado ? planner : null,
    vendaMes: await vendaP,
    /** A loja marcada (meuDiaDaLoja); vazio = a empresa. */
    lojaFoco: "",
  };
}
export type DadosMeuDia = Awaited<ReturnType<typeof buscarMeuDia>>;

/** Portal com mais de uma loja: o Meu dia de uma loja só (caixa dela, meta do canal com o nome dela no Plano do mês).
 *  Pessoas e clientes sem loja marcada contam em todas. */
export function meuDiaDaLoja(d: DadosMeuDia, loja: string): DadosMeuDia {
  if (!loja) return d;
  const daLojaOuSem = (x: { loja?: string | null }) => !x.loja || x.loja === loja;
  // O plano fica como está (fonte única): a meta da loja é metaDoPlano com a loja e a de cada vendedora é
  // metasDasPessoas, as mesmas do Placar, do Mural, do Caixa e da Reunião.
  return {
    ...d, lojaFoco: loja,
    caixa: d.caixa.filter((c) => c.loja === loja),
    caixaOntem: d.caixaOntem.filter((c) => c.loja === loja),
    equipe: d.equipe.filter(daLojaOuSem),
    clientes: d.clientes.filter(daLojaOuSem),
  };
}

export async function salvarRotina(portalId: string, r: Rotina) {
  // Guarda só os últimos 60 dias de marcações.
  const limite = somarDias(hoje(), -60);
  const feitos = Object.fromEntries(Object.entries(r.feitos).filter(([d]) => d >= limite));
  const { error } = await sb().from("loja_rotina").upsert({ portal_id: portalId, config: r.config, feitos, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

// ───── Contas (sem banco, dá para testar) ─────

export function placar(d: DadosMeuDia) {
  const { agora, caixa, plano } = d;
  const meta = plano ? metaDoPlano(plano.dados, d.lojaFoco || undefined) : null;
  const doCaixa = somar(caixa.filter((c) => c.dia < agora)).faturamento;
  const deHoje = somar(caixa.filter((c) => c.dia === agora)).faturamento;
  // Sem caixa no mês, vale a venda do mês da fonte única (relatório de vendas ou declarado), com a origem escrita.
  const semCaixa = doCaixa + deHoje <= 0 && !!d.vendaMes && d.vendaMes.origem !== "caixa" && d.vendaMes.valor > 0;
  const ate = semCaixa ? d.vendaMes!.valor : doCaixa;
  const origem = semCaixa ? d.vendaMes!.fonte : caixa.length ? "Fechamento de caixa" : null;
  // Domingo não conta: a meta do dia divide o que falta pelos dias de loja aberta.
  const mes = agora.slice(0, 7);
  const ontemIso = somarDias(agora, -1);
  const restantes = Math.max(1, diasDeLoja(agora, fimDoMes(mes)));
  const passados = ontemIso.startsWith(mes) ? diasDeLoja(`${mes}-01`, ontemIso) : 0;
  const metaHoje = meta ? Math.max(0, (meta - ate) / restantes) : null;
  const ritmo = passados > 0 ? ate / passados : null;
  // Quanto do mês já passou (dias de loja aberta, até ontem): é o quanto da meta já deveria estar feito.
  const esperado = passados / Math.max(1, diasDeLoja(`${mes}-01`, fimDoMes(mes)));
  const ontemConta = ontemIso.startsWith(mes) && new Date(`${ontemIso}T12:00:00Z`).getUTCDay() !== 0;
  const ontem = somar(d.caixaOntem);
  return {
    meta, vendido: ate + deHoje, ate, deHoje, origem, restantes, metaHoje, ritmo, esperado,
    // Quanto o ritmo atual está abaixo do necessário (0,25 = 25% abaixo).
    abaixo: metaHoje && ritmo != null && metaHoje > 0 ? Math.max(0, 1 - ritmo / metaHoje) : null,
    ontem: d.caixaOntem.length ? ontem.faturamento : null,
    // Meta de ontem: o que faltava dividido pelos dias que restavam ontem.
    metaOntem: meta && ontemConta ? Math.max(0, (meta - (ate - ontem.faturamento)) / (restantes + 1)) : null,
  };
}

/** O ritmo do mês numa frase só (aprovado em 23/12/2026): onde a loja está, quanto o mês já pedia até ontem e o que falta
 *  por dia de loja. Sem percentual "abaixo" à parte: é a mesma conta das três telas (Meu dia, Direção do dia, ação nº 1). */
export function fraseDoRitmo(p: { meta: number | null; vendido: number; esperado: number; metaHoje: number | null; restantes: number }) {
  if (!p.meta) return null;
  const feito = Math.round((p.vendido / p.meta) * 100);
  const pedia = Math.round(p.esperado * 100);
  if (p.vendido >= p.meta) return `Você está em ${feito}% da meta: a meta do mês já foi batida.`;
  const dias = `${p.restantes} ${p.restantes === 1 ? "dia" : "dias"} de loja`;
  return `Você está em ${feito}% da meta${pedia > 0 ? `; até ontem o ritmo pedia ${pedia}%` : ""}. Faltam ${moeda(Math.round(p.metaHoje ?? 0))} por dia nos ${dias}.`;
}

export function vendedoras(d: DadosMeuDia, pmEstoque: number | null): Vendedora[] {
  const metas = d.plano ? metasDasVendedoras(d.plano.dados, d.equipeToda) : {};
  // Proporção do mês já passada (até ontem), em dias de loja aberta.
  const mes = d.agora.slice(0, 7);
  const ontemIso = somarDias(d.agora, -1);
  const passou = Math.max(1, ontemIso.startsWith(mes) ? diasDeLoja(`${mes}-01`, ontemIso) : 0) / Math.max(1, diasDeLoja(`${mes}-01`, fimDoMes(mes)));
  // Cada vendedora é comparada com o preço médio de venda da própria loja no mês (quem está bem abaixo do geral).
  // O estoque serve para ver o padrão da loja toda (padraoPm). Sem caixa, cai no estoque.
  const pmLoja = precoMedioLoja(d);
  const pmRef = pmLoja || pmEstoque;
  const fontePm = pmLoja ? "loja" : "estoque";
  return d.equipe.map((p) => {
    const linhas = d.caixa.filter((c) => c.dia < d.agora).flatMap((c) => (c.vendedoras ?? []).filter((v) => v.pessoa_id === p.id));
    const t = linhas.reduce((a, v) => ({ faturamento: a.faturamento + v.faturamento, vendas: a.vendas + v.vendas, pecas: a.pecas + v.pecas }), { faturamento: 0, vendas: 0, pecas: 0 });
    const i = indicadores({ ...t, dias: 1 });
    const metaV = metas[p.id] || null;
    const nome = p.nome.split(" ")[0];
    let problema: Problema = "ok";
    let diagnostico = "";
    if (t.vendas < VENDAS_MINIMAS) {
      problema = "sem";
      diagnostico = t.vendas ? `${nome} tem só ${t.vendas} ${t.vendas === 1 ? "venda lançada" : "vendas lançadas"} no mês: ainda é cedo para ler os números.` : `Ainda não há vendas da ${nome} lançadas no mês.`;
    } else if (i.pa != null && i.pa < PA_ALERTA) {
      problema = "pa";
      diagnostico = `${nome} está com PA ${fmtPa(i.pa)} no mês (o ideal é ${fmtPa(PA_IDEAL)}): vende, mas quase sempre uma peça só.`;
    } else if (pmRef && i.pm != null && i.pm < pmRef * PM_ALERTA) {
      problema = "pm";
      diagnostico = `O preço médio que a ${nome} vende é ${moeda(i.pm)}, e o ${fontePm === "estoque" ? "do estoque" : "da loja no mês"} é ${moeda(pmRef)}: ela está vendendo as peças mais baratas.`;
    } else if (metaV && t.faturamento < metaV * passou * RITMO_ALERTA) {
      problema = "volume";
      diagnostico = `${nome} está ${moeda(metaV * passou - t.faturamento)} abaixo do ritmo da meta dela: o PA está bom, faltam vendas.`;
    } else {
      diagnostico = `${nome} está no ritmo${metaV ? ` da meta (${moeda(t.faturamento)} de ${moeda(metaV)})` : ""}${i.pa != null ? `, com PA ${fmtPa(i.pa)}` : ""}.`;
    }
    const faltaRitmo = metaV ? Math.max(0, metaV * passou - t.faturamento) : null;
    return { id: p.id, nome, letra: principal(p.perfil)?.letra ?? null, ...t, meta: metaV, pa: i.pa, tkm: i.tkm, pm: i.pm, problema, diagnostico, pmEstoque: pmRef, fontePm, faltaRitmo, dono: ehDono(p.funcao) };
  });
}

// ───── Feedback na linha de gestão da Camilla ─────
// Auto-responsabilidade e maturidade do time: a fala é sempre na segunda pessoa ("você está vendendo...",
// nunca "as clientes estão levando..."). A ordem: 1) mostrar o problema, com número; 2) pontuar o que ela já faz
// bem e a vantagem do perfil dela; 3) demonstrar a solução na prática; 4) entender a dificuldade de execução;
// 5) o combinado sai dela (o quê, quanto e até quando).

const USO: Record<string, string> = {
  pm: "Use essa força para apresentar primeiro as peças de valor mais alto em todo atendimento.",
  pa: "Use essa força para conduzir a cliente para levar a peça que combina.",
  volume: "Use essa força para chamar a sua carteira e trazer a cliente para a loja.",
  ok: "Use essa força para ensinar o time o que está dando certo.",
};

export type PassoFeedback = { titulo: string; fala?: string; dica?: string };

/** Preço médio de venda da loja no mês (faturamento ÷ peças), até ontem. */
export function precoMedioLoja(d: DadosMeuDia) {
  const loja = somar(d.caixa.filter((c) => c.dia < d.agora));
  return loja.pecas ? loja.faturamento / loja.pecas : null;
}

/** Padrão da loja: o time todo vendendo bem abaixo do preço médio do estoque. */
export function padraoPm(d: DadosMeuDia, pmEstoque: number | null) {
  const pmLoja = precoMedioLoja(d);
  if (!pmLoja || !pmEstoque || pmLoja >= pmEstoque * PM_ALERTA) return null;
  return { pmLoja, pmEstoque, texto: `O time todo está vendendo abaixo do preço médio do estoque: a loja vende a ${moeda(pmLoja)} a peça, e o estoque está em ${moeda(pmEstoque)}. É um padrão da loja, não de uma pessoa: vale treinar o time todo a começar o atendimento pelas peças de maior valor e olhar se a compra está trazendo peças que o time consegue vender.` };
}

/** O feedback pronto em 5 passos, com os números dela e no jeito do perfil. */
export function feedback(v: Vendedora) {
  const s = SITUACOES[v.problema];
  if (!s.fala) return null;
  const j = v.letra ? JEITO[v.letra] : null;
  const pa = v.pa != null ? fmtPa(v.pa) : "—";
  const tkm = v.tkm != null ? moeda(v.tkm) : "—";
  const vantagemPerfil = v.letra ? `${VANTAGEM[v.letra]} ${USO[v.problema] ?? ""}`.trim() : "";
  const p = v.problema;
  const problema = p === "pm"
    ? `"${v.nome}, você está vendendo as peças mais baratas: o seu preço médio é ${v.pm != null ? moeda(v.pm) : "—"}${v.pmEstoque ? `, e o ${v.fontePm === "loja" ? "da loja no mês" : "do estoque"} é ${moeda(v.pmEstoque)}` : ""}."`
    : p === "pa"
      ? `"${v.nome}, você está vendendo, mas a cliente sai quase sempre com uma peça só: o seu PA está em ${pa}, e o ideal é ${fmtPa(PA_IDEAL)}."`
      : p === "volume"
        ? `"${v.nome}, você está ${moeda(v.faturamento)}${v.meta ? ` de ${moeda(v.meta)}` : ""}: ${v.faltaRitmo ? `${moeda(v.faltaRitmo)} abaixo do ritmo da sua meta` : "abaixo do ritmo da sua meta"}. O que está faltando são mais vendas."`
        : `"${v.nome}, você está no ritmo da sua meta: ${moeda(v.faturamento)}${v.meta ? ` de ${moeda(v.meta)}` : ""}, com PA ${pa}."`;
  const fazBem = p === "pm"
    ? (v.pa != null && v.pa >= PA_ALERTA ? `"O seu PA é ${pa}: a cliente já leva mais de uma peça com você."` : `"Você atende bastante: são ${v.vendas} vendas no mês."`)
    : p === "pa"
      ? `"Você atende bastante e fecha venda: são ${v.vendas} vendas no mês, com ticket de ${tkm}."`
      : p === "volume"
        ? `"Quando você atende, a cliente compra bem: PA ${pa} e ticket ${tkm}."`
        : `"O seu atendimento está funcionando: ${v.vendas} vendas, PA ${pa} e ticket ${tkm}."`;
  const solucao: Record<string, PassoFeedback> = {
    pm: { titulo: "3. A solução, mostrada na prática", dica: "Pegue uma peça que ela vende muito e mostre qual seria a opção com um valor um pouco maior que ela poderia ter oferecido, e como argumentaria (tecido, caimento, ocasião).", fala: `"Em todo atendimento, você começa pelas peças de maior valor e fala do benefício antes do preço."` },
    pa: { titulo: "3. A solução, mostrada na prática", dica: "Pegue a peça que ela mais vende e mostre com ela a combinação completa na frente dela: o que ofereceria junto e como falaria antes de ir para o caixa.", fala: `"Depois que a cliente escolhe, você mostra a peça que combina com a escolhida antes de ir para o caixa."` },
    volume: { titulo: "3. A solução, mostrada na prática", dica: "Escolham juntas, agora, 5 clientes da carteira dela, e ela escreve a primeira mensagem na sua frente.", fala: `"Você chama 5 clientes da sua carteira por dia e aborda toda cliente que entra em até 1 minuto."` },
    ok: { titulo: "3. O próximo desafio", dica: "Peça para ela contar o que está fazendo de diferente: é isso que vai para o time.", fala: `"O que você está fazendo de diferente? Quero que você ensine isso para o time."` },
  };
  const exemplo: Record<string, string> = {
    pm: "Ex.: começar por 3 peças de valor em todo atendimento até sexta.",
    pa: `Ex.: PA ${fmtPa(PA_ALERTA)} até sexta, conferido no fechamento do caixa.`,
    volume: "Ex.: 5 contatos da carteira por dia até sexta, registrados no Hub.",
    ok: "Ex.: superar o próprio PA e ensinar uma pessoa do time nesta semana.",
  };
  const passos: PassoFeedback[] = [
    { titulo: "1. O problema, com número", fala: problema },
    { titulo: "2. O que você já faz bem", fala: fazBem, dica: vantagemPerfil || undefined },
    solucao[p],
    { titulo: "4. A dificuldade", fala: p === "ok" ? `"O que você precisa para ir além?"` : `"O que pode te atrapalhar de fazer isso no atendimento? Do que você precisa?"` },
    { titulo: "5. O combinado (sai dela)", fala: `"Então me diz: o que você vai fazer, quanto e até quando?"`, dica: `${exemplo[p]}${j ? ` Para fechar: "${j.fecha}"` : ""}` },
  ];
  return { comoAbrir: j?.abre ?? null, passos, texto: passos.map((x) => `${x.titulo}\n${x.fala ?? ""}${x.dica ? `\n(${x.dica})` : ""}`).join("\n\n") };
}

export function carteira(d: DadosMeuDia) {
  const mmdd = (iso: string) => iso.slice(5, 10);
  const prox = Array.from({ length: 8 }, (_, i) => mmdd(somarDias(d.agora, i)));
  const aniversarioHoje = d.clientes.filter((c) => c.aniversario && mmdd(c.aniversario) === prox[0]).length;
  const aniversarioSemana = d.clientes.filter((c) => c.aniversario && prox.includes(mmdd(c.aniversario))).length;
  const de = somarDias(d.agora, -90), ate = somarDias(d.agora, -30);
  const sumidas = d.clientes.filter((c) => c.ultima_compra && c.ultima_compra >= de && c.ultima_compra <= ate).length;
  return { total: d.clientes.length, aniversarioHoje, aniversarioSemana, sumidas };
}

/** As 3 atitudes de atração do dia: uma de CRM, uma de conteúdo e uma de ação. */
export function atitudes(d: DadosMeuDia, problemaDaLoja: Problema, nVendedoras = 0): Atitude[] {
  const c = carteira(d);
  const solo = !!d.modo.solo;
  const out: Atitude[] = [];
  const pl = placar(d);
  const produtosPlano = (d.plano?.dados.produtos ?? []).filter(Boolean);
  const peca = produtosPlano.length ? produtosPlano[semanaDoDia(Number(d.agora.slice(8))) % produtosPlano.length] : "as peças novas";
  // Loja abaixo do ritmo da meta: a atitude de CRM vira a chamada das melhores clientes, com número por vendedora.
  const atras = pl.meta && pl.abaixo != null && pl.abaixo > 0.1;
  const tot = somar(d.caixa.filter((x) => x.dia < d.agora));
  const ticket = tot.vendas ? tot.faturamento / tot.vendas : 0;
  const vendasDia = atras && ticket ? Math.ceil(Math.max(0, pl.meta! - pl.vendido) / pl.restantes / ticket) : 0;
  // Uma venda a cada 3 contatos, dividido entre quem vende: de 5 a 20 contatos por pessoa (mais que isso perde qualidade).
  const precisa = Math.ceil((vendasDia * 3) / Math.max(1, nVendedoras));
  const contatos = Math.min(20, Math.max(5, precisa));
  out.push(atras && solo
    ? {
        tipo: "CRM", titulo: `Abaixo do ritmo: chame ${contatos} clientes hoje`,
        texto: `A loja está ${Math.round(pl.abaixo! * 100)}% abaixo do ritmo e precisa de ${vendasDia} ${vendasDia === 1 ? "venda" : "vendas"} por dia para bater a meta. Hoje você chama ${contatos} das clientes que mais compram, com ${peca}.${c.sumidas ? ` Tem também ${c.sumidas} ${c.sumidas === 1 ? "cliente sumida" : "clientes sumidas"} para resgatar.` : ""}`,
        href: "/clientes", botao: "Abrir minhas clientes",
      }
    : solo && c.total === 0
    ? { tipo: "CRM", titulo: "Comece a sua base de clientes", texto: "Toda cliente que comprar entra no cadastro, com nome e WhatsApp. É dessa lista que saem o pós-venda, as aniversariantes e as mensagens de novidade.", href: d.modo.vendaDiaria ? "/gestao/vendas" : "/clientes", botao: d.modo.vendaDiaria ? "Registrar venda com a cliente" : "Cadastrar clientes" }
    : atras
    ? {
        tipo: "CRM", titulo: `Abaixo do ritmo: ${contatos} clientes por vendedora hoje`,
        texto: `A loja está ${Math.round(pl.abaixo! * 100)}% abaixo do ritmo e precisa de ${vendasDia} ${vendasDia === 1 ? "venda" : "vendas"} por dia para bater a meta. Dê a missão para o time: cada vendedora chama hoje ${contatos} clientes da carteira (as que mais compram, puxadas no sistema), com ${peca}.${precisa > 20 ? " Só a carteira não fecha a conta: combine também uma ação para trazer gente para a loja nesta semana." : ""}${c.sumidas ? ` Tem também ${c.sumidas} ${c.sumidas === 1 ? "cliente sumida" : "clientes sumidas"} para resgatar.` : ""}`,
        href: "/clientes/missoes", botao: "Dar a missão para o time",
      }
    : c.total === 0
    ? (() => { const f = focoSugerido(pl.abaixo, d.agora); const nome = FOCOS.find((x) => x.id === f.foco)?.nome ?? f.foco; return { tipo: "CRM" as const, titulo: `Missão do time: ${nome.toLowerCase()}`, texto: `${f.porque} Missão igual para o time todo: cada pessoa chama as clientes da carteira dela, com o mesmo modelo de mensagem.`, href: "/clientes/missoes", botao: "Lançar a missão da semana" }; })()
    : c.sumidas || c.aniversarioSemana
      ? {
          tipo: "CRM", titulo: c.sumidas ? `${c.sumidas} ${c.sumidas === 1 ? "cliente sumida" : "clientes sumidas"}` : `${c.aniversarioSemana} aniversariantes na semana`,
          texto: [c.sumidas ? "Compraram há 30 a 90 dias e não voltaram." : "", c.aniversarioSemana ? `${c.aniversarioSemana} fazem aniversário nos próximos 7 dias.` : ""].filter(Boolean).join(" ") + " As mensagens estão prontas.",
          href: "/clientes/tipos", botao: "Ver e mandar no WhatsApp",
        }
      : { tipo: "CRM", titulo: "Carteira em dia", texto: "Ninguém sumido nem aniversariante esta semana. Mande uma novidade para as suas 10 melhores clientes.", href: "/clientes", botao: "Abrir clientes" });

  const produtos = (d.plano?.dados.produtos ?? []).filter(Boolean);
  const produto = produtos.length ? produtos[semanaDoDia(Number(d.agora.slice(8))) % produtos.length] : null;
  const alvo = produto ?? "as peças campeãs";
  const conteudo = problemaDaLoja === "pa"
    ? { titulo: `Reels: 3 combinações com ${alvo}`, texto: "Mostra a peça e o que combina: ensina a cliente a levar a combinação, não só uma peça." }
    : problemaDaLoja === "pm"
      ? { titulo: `Reels: por que ${alvo} vale cada centavo`, texto: "Caimento, tecido e ocasião antes do preço. Valoriza as peças de maior valor." }
      : { titulo: `Stories de novidade com ${alvo}`, texto: "Caixinha \"quero ver\" no último story: quem responder vira atendimento no WhatsApp." };
  const apoio = d.modo.apoio?.trim();
  out.push({ tipo: "Conteúdo", ...conteudo, texto: `${conteudo.texto}${produto ? " Produto em destaque do seu plano do mês." : ""}${apoio ? ` Passe para ${apoio} produzir e postar: você só separa as peças.` : ""}`, href: "/conteudo/semana", botao: apoio ? "Ver a programação" : "Abrir a programação" });

  // Ação: lançamento do plano chegando, data comercial chegando ou o foco da semana.
  const lanc = (d.plano?.dados.acoes ?? []).filter((a) => a.titulo && a.inicio >= d.agora && a.inicio <= somarDias(d.agora, 10)).sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
  const ano = Number(d.agora.slice(0, 4));
  const data = d.datas.filter((x) => x.dia != null).map((x) => ({ ...x, iso: `${ano + (x.mes < Number(d.agora.slice(5, 7)) - 1 ? 1 : 0)}-${String(x.mes + 1).padStart(2, "0")}-${String(x.dia).padStart(2, "0")}` }))
    .filter((x) => x.iso >= d.agora && x.iso <= somarDias(d.agora, 15)).sort((a, b) => a.iso.localeCompare(b.iso))[0];
  const dias = (iso: string) => Math.round((Date.parse(iso) - Date.parse(d.agora)) / 86_400_000);
  const foco = d.plano?.dados.semanas?.[semanaDoDia(Number(d.agora.slice(8)))]?.foco?.trim();
  out.push(lanc
    ? { tipo: "Ação", titulo: dias(lanc.inicio) ? `${lanc.titulo} em ${dias(lanc.inicio)} ${dias(lanc.inicio) === 1 ? "dia" : "dias"}` : `${lanc.titulo} começa hoje`, texto: dias(lanc.inicio) <= 3 ? "Hoje é dia de stories de espera: mostre um pedaço e diga quando abre." : "Avise a carteira e comece o desejo nos stories, sem preço ainda.", href: "/planeje", botao: "Ver o plano do mês" }
    : data
      ? { tipo: "Ação", titulo: `${data.titulo} em ${dias(data.iso)} dias`, texto: "A campanha começa antes da data: peças para a ocasião nos stories e na vitrine a partir de hoje.", href: "/acoes", botao: "Ver as Ações do Mês" }
      : foco
        ? { tipo: "Ação", titulo: "Foco da semana", texto: foco, href: "/planeje", botao: "Ver o plano do mês" }
        : { tipo: "Ação", titulo: "Monte a ação do mês", texto: "Sem ação planejada para os próximos dias. Escolha uma no Calendário anual de Ações estratégicas e monte no Plano do mês.", href: "/planeje", botao: "Abrir o Plano do mês" });
  return out;
}

/** O checklist do dia: a rotina que ela escolheu e o que os números pedem. */
export function tarefas(d: DadosMeuDia, p: ReturnType<typeof placar>, vs: Vendedora[]): Tarefa[] {
  const t: Tarefa[] = [];
  const solo = !!d.modo.solo;
  const apoio = d.modo.apoio?.trim();
  const cfg = d.rotina.config;
  const hojeDow = dow(d.agora);
  const diaDoMes = Number(d.agora.slice(8));
  // O caixa/vendas de ontem fica sempre na lista: quando já foi lançado, o check fica verde sozinho.
  const lancado = d.caixaOntem.length > 0;
  t.push(d.modo.vendaDiaria
    ? { chave: "caixa_ontem", texto: lancado ? "Vendas de ontem registradas" : "Registrar as vendas de ontem em Vendas do dia (se faltou alguma)", href: "/gestao/vendas", auto: lancado }
    : { chave: "caixa_ontem", texto: lancado ? "Caixa de ontem lançado" : "Lançar o caixa de ontem", href: "/gestao/caixa", auto: lancado });
  if (d.modo.vendaDiaria) {
    const atr = d.parcelas.filter((x) => x.vence < d.agora);
    const deHoje = d.parcelas.filter((x) => x.vence === d.agora);
    if (atr.length) t.push({ chave: "cred_atraso", texto: `Cobrar ${atr.length} ${atr.length === 1 ? "parcela atrasada" : "parcelas atrasadas"} do crediário (${moeda(atr.reduce((s, x) => s + Number(x.valor), 0))}): a mensagem está pronta`, href: "/gestao/crediario" });
    if (deHoje.length) t.push({ chave: "cred_hoje", texto: `${deHoje.length} ${deHoje.length === 1 ? "parcela vence" : "parcelas vencem"} hoje: lembrar a cliente`, href: "/gestao/crediario" });
    // Lembrete 2 dias antes do vencimento (combinado com a loja): a mensagem está pronta no Crediário.
    const daqui2 = somarDias(d.agora, 2);
    const em2 = d.parcelas.filter((x) => x.vence === daqui2);
    if (em2.length) t.push({ chave: "cred_2dias", texto: `${em2.length} ${em2.length === 1 ? "parcela vence" : "parcelas vencem"} em 2 dias: mandar o lembrete (${moeda(em2.reduce((s, x) => s + Number(x.valor), 0))})`, href: "/gestao/crediario" });
  }
  // Pós-venda: o carimbo de conexão, em até 24 horas e sem oferecer nada.
  if (solo) t.push({ chave: "pos_venda", texto: "Pós-venda das clientes de ontem: uma mensagem de carinho, sem oferecer nada, pedindo para salvar o seu número", href: "/clientes" });
  // A reunião de abertura todo dia não se sustenta: no lugar, a mensagem de direção do dia no grupo (pronta abaixo).
  if (hojeDow !== 0 && !solo) t.push({ chave: "direcao", texto: "Mandar a mensagem de direção do dia no grupo da loja (está pronta logo abaixo)" });
  if (solo && p.abaixo != null && p.restantes <= DIAS_RETA_FINAL && p.abaixo > 0.1) {
    t.push({ chave: "reta_final", texto: `Reta final: faltam ${p.restantes} dias e a loja está ${Math.round(p.abaixo * 100)}% abaixo do ritmo. Chame hoje as clientes que mais compram`, href: "/clientes" });
  } else if (p.abaixo != null && p.restantes <= DIAS_RETA_FINAL && p.abaixo > 0.1) {
    t.push({ chave: "reta_final", texto: `Reunião de reta final (15 min): faltam ${p.restantes} dias e a loja está ${Math.round(p.abaixo * 100)}% abaixo do ritmo`, href: "/pessoas/reunioes?m=reta_final" });
  }
  // Com o Planner de gestão liberado, os dias fixos vêm dele (o componente mostra as demandas de hoje).
  const comPlanner = !!d.planner;
  if (!comPlanner && cfg.reuniao === hojeDow && !solo) t.push({ chave: "reuniao", texto: "Reunião semanal individual com cada vendedora (15 min cada)", href: "/pessoas/reunioes?m=individual" });
  if (!comPlanner && cfg.conteudo === hojeDow) t.push({ chave: "conteudo", texto: apoio ? `Combinar com ${apoio} o conteúdo da semana e separar as peças` : "Montar o calendário de conteúdo da semana", href: "/conteudo/semana" });
  const planoEnviado = d.planoProx && d.planoProx.status !== "rascunho";
  const proximo = MESES[Number(somarMes(d.agora.slice(0, 7), 1).slice(5, 7)) - 1].toLowerCase();
  if (!comPlanner && cfg.planejamento && diaDoMes >= cfg.planejamento && diaDoMes <= 20 && !planoEnviado) {
    t.push({ chave: "planejamento", texto: `Montar o plano de ${proximo} no Plano do mês (até dia 20)`, href: `/planeje/mes?m=${somarMes(d.agora.slice(0, 7), 1)}` });
  }
  for (const v of vs.filter((x) => !x.dono && (x.problema === "pa" || x.problema === "pm" || x.problema === "volume"))) {
    t.push({ chave: `feedback_${v.id}`, texto: `Chamar a ${v.nome}: ${SITUACOES[v.problema].titulo.replace(/^[A-Z][a-zá-ú]/, (x) => x.toLowerCase())}. O feedback está pronto abaixo.` });
  }
  const c = carteira(d);
  // Aniversariantes do mês: convite no dia 1 e lembrete 5 dias antes do fim (a lista sai do sistema da loja).
  // Convite na primeira semana: aparece do dia 1 ao 7 até ser marcado em algum dia do mês.
  const mesAtual = d.agora.slice(0, 7);
  const conviteFeito = Object.entries(d.rotina.feitos).some(([dia, l]) => dia.startsWith(mesAtual) && dia !== d.agora && temFeito(l, "aniv_convite"));
  if (diaDoMes <= 7 && !conviteFeito) t.push({ chave: "aniv_convite", texto: solo ? "Primeira semana: mandar o convite para todas as aniversariantes do mês (o presente vale o mês inteiro)" : "Primeira semana: o time manda o convite para todas as aniversariantes do mês (o presente vale o mês inteiro)", href: solo ? "/clientes" : "/clientes/missoes" });
  const fimMes = Number(fimDoMes(d.agora.slice(0, 7)).slice(8));
  if (diaDoMes === fimMes - 5) t.push({ chave: "aniv_lembrete", texto: "Lembrete para as aniversariantes do mês que ainda não usaram o presente (faltam 5 dias para expirar)", href: solo ? "/clientes" : "/clientes/missoes" });
  if (diaDoMes === 25) t.push({ chave: "aniv_lista", texto: solo ? "Separar as aniversariantes do mês seguinte em Minhas clientes" : "Puxar no sistema os aniversariantes do mês seguinte e dividir pela carteira de cada vendedora", href: solo ? "/clientes" : undefined });
  if (c.aniversarioHoje) t.push({ chave: "aniversario", texto: `Mandar só o parabéns (sem falar do presente) para ${c.aniversarioHoje} ${c.aniversarioHoje === 1 ? "aniversariante" : "aniversariantes"} de hoje`, href: "/clientes" });
  return t;
}

/** Acompanhamento da rotina no mês: quantas vezes fez a reunião e o calendário nos dias escolhidos. */
export function acompanhamento(d: DadosMeuDia) {
  const mes = d.agora.slice(0, 7);
  const cfg = d.rotina.config;
  const conta = (chave: string, diaSemana?: number) => {
    if (diaSemana == null) return null;
    let previstos = 0;
    for (let i = 1; i <= Number(d.agora.slice(8)); i++) if (dow(`${mes}-${String(i).padStart(2, "0")}`) === diaSemana) previstos++;
    const feitos = Object.entries(d.rotina.feitos).filter(([dia, l]) => dia.startsWith(mes) && temFeito(l, chave)).length;
    return { feitos, previstos };
  };
  return { reuniao: conta("reuniao", cfg.reuniao), conteudo: conta("conteudo", cfg.conteudo) };
}

/** O problema que mais aparece no time (para escolher o conteúdo do dia). */
export function problemaDaLoja(vs: Vendedora[], caixa: Caixa[]): Problema {
  const contagem = (["pa", "pm", "volume"] as Problema[]).map((p) => ({ p, n: vs.filter((v) => !v.dono && v.problema === p).length })).sort((a, b) => b.n - a.n);
  if (contagem[0].n) return contagem[0].p;
  const i = indicadores(somar(caixa));
  return i.pa != null && i.pa < PA_ALERTA ? "pa" : "volume";
}

export type { LinhaPlano };
