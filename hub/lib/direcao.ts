"use client";

// Direção do dia no Início da loja: busca o estado da loja e monta os 4 blocos (Hoje, Sua semana, Suas 4 frentes, Seu mês).
// As contas ficam em direcao-calculo.ts. Os números de venda são os do Meu dia (placar) e do Resultado: fonte única.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";
import { buscarFotoEstoque, pmDoEstoque, somarMes } from "@/lib/caixa";
import type { Respostas } from "@/lib/conteudo";
import { numeroBR } from "@/lib/numero-br";
import { buscarMeuDia, meuDiaDaLoja, placar, fraseDoRitmo, vendedoras, type Modo } from "@/lib/meu-dia";
import { buscarContratoFoco } from "@/lib/foco";
import { buscarFontes, FRENTES } from "@/lib/fontes";
import { buscarLeituraTime, buscarSemVendedora, frasePessoas, textoSemVendedora } from "@/lib/area-equipe";
import { buscarCrediario, buscarEstoqueDetalhe } from "@/lib/frentes";
import { buscarLeitura, buscarNumerosSemana, caixaDaSemana, semanaDe } from "@/lib/leitura";
import { buscarObrigacoes } from "@/lib/obrigacoes";
import type { Obrigacao } from "@/lib/obrigacoes-calculo";
import { semanaAtual } from "@/lib/rotina";
import { buscarCombinados } from "@/lib/combinados";
import { buscarVencidos } from "@/lib/vencidos";
import { buscarPendencias, aberta } from "@/lib/pendencias";
import { buscarAtalhosVistos } from "@/lib/atalho-visto";
import { chaveDoAtalho, maisRecente, lerVisto, temNovidade } from "@/lib/atalho-novo";
import { ativoPara, buscarAbertosDoMes, buscarConfig, execucaoDasAcoes, itensDaSemana, planoMontado, type Execucao } from "@/lib/plano-mensal";
import { curvaDoMes, filaDoDia, fraseDoMes, frentesDoDia, ordenarSemana, projecaoDoMes, type Pend } from "@/lib/direcao-calculo";
import { ondeFicou, portaPeloTexto } from "@/lib/mapa-final";

const sb = () => supabaseBrowser();
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export type OpcoesDirecao = {
  portalId: string; loja: string; lojas: string[]; modo: Modo; estoque: Respostas | undefined;
  /** Áreas que a equipe tirou do menu desta loja (portais.menu_oculto). */
  ocultos: string[];
  mentoria: boolean; campanha: string | null; equipe: boolean;
};

export async function buscarDirecao(o: OpcoesDirecao) {
  const hj = hoje();
  const semGestao = o.ocultos.includes("gestao");
  const lojasEnvio = o.loja ? [o.loja] : o.lojas.length ? o.lojas : [""];
  const lojaPlanner = o.lojas.length > 1 ? (o.loja || null) : "";
  // Venda sem vendedora identificada (caixa sem a venda por vendedora, "Outras vendas", nome fora do time): pendência no mesmo dia.
  const semVendP = semGestao || o.modo.solo ? Promise.resolve([]) : buscarSemVendedora(o.portalId, semanaAtual(), hj).catch(() => []);
  // Lista da vez e carteira do time nos últimos 7 dias: entram na frase de Pessoas.
  // Plano Mensal (só nas lojas em que está ligado): as tarefas do mês entram na lista da semana e na ação nº 1.
  // Só depois que o plano foi montado e liberado pela equipe (antes disso a loja vê "em montagem").
  const planoMesP = buscarConfig()
    .then(async (c) => (ativoPara(c, o.portalId) && (await planoMontado(o.portalId)) ? buscarAbertosDoMes(o.portalId, hj.slice(0, 7)) : null))
    .catch(() => null);
  const timeP = o.modo.solo ? Promise.resolve([]) : buscarLeituraTime(o.portalId, somarDias(hj, -6), hj, o.loja || undefined).catch(() => []);
  const [md, semana, numeros, foco, fontes, envios, combinados, vencidos, pendencias, chamar, posts, leitura, vistos, reuniao, est, cred] = await Promise.all([
    buscarMeuDia(o.portalId, o.modo, lojaPlanner, o.loja),
    semGestao ? Promise.resolve([]) : caixaDaSemana(o.portalId, undefined, o.loja).catch(() => []),
    semGestao ? buscarNumerosSemana(o.portalId).catch(() => null) : Promise.resolve(null),
    buscarContratoFoco(o.portalId, o.loja).catch(() => null),
    buscarFontes(o.portalId).catch(() => null),
    // Fonte única dos relatórios: a lista de obrigações (a mesma do checklist, da Rotina e da visão da equipe).
    semGestao ? Promise.resolve([]) : Promise.all(lojasEnvio.map(async (l) => (await buscarObrigacoes(o.portalId, l, false).catch(() => null))?.lista ?? [])),
    buscarCombinados(o.portalId).catch(() => []),
    buscarVencidos(o.portalId).catch(() => []),
    buscarPendencias(o.portalId).catch(() => []),
    sb().from("loja_chamar").select("tipo, dia, ate").eq("portal_id", o.portalId).is("chamado_em", null).then((r) => (r.data ?? []) as { tipo: string | null; dia: string | null; ate: string | null }[]),
    sb().from("loja_posts").select("data, status").eq("portal_id", o.portalId).gte("data", somarDias(hj, -6)).lte("data", hj).then((r) => (r.data ?? []) as { data: string; status: string | null }[]),
    buscarLeitura(o.portalId, false).catch(() => null),
    buscarAtalhosVistos(o.portalId).catch(() => ({} as Record<string, string>)),
    sb().from("reunioes").select("titulo, data, meet_url, selecionar").eq("portal_id", o.portalId).gte("data", new Date().toISOString()).neq("selecionar", "Adiado").order("data").limit(1).maybeSingle()
      .then((r) => (r.data ?? null) as { titulo: string; data: string; meet_url: string | null } | null),
    buscarEstoqueDetalhe(o.portalId, o.loja).catch(() => null),
    buscarCrediario(o.portalId, o.loja).catch(() => null),
  ]);
  // Preço médio do estoque: o relatório mais recente manda; o digitado nos Dados da loja só vale sem relatório.
  const fotoE = await buscarFotoEstoque(o.portalId, o.loja).catch(() => null);

  // ── Hoje: o placar do Meu dia (os mesmos números do Resultado) ──
  const d = meuDiaDaLoja(md, o.loja);
  const p = placar(d);
  const vs = o.modo.solo ? [] : vendedoras(d, pmDoEstoque(o.estoque, fotoE)?.valor ?? null);

  // ── Pendências da semana (o espelho do que a equipe cobra da loja) ──
  const lista: Pend[] = [];
  const faltamCaixa = (semana as { dia: string; passou: boolean; lancado: boolean; feriado?: string | null }[]).filter((x) => x.passou && !x.lancado && !x.feriado).map((x) => x.dia);
  if (faltamCaixa.length) lista.push({
    chave: "caixa", tipo: "caixa", prazo: faltamCaixa[0],
    texto: o.modo.vendaDiaria ? "Registrar as vendas dos dias que faltam" : faltamCaixa.length === 1 ? `Lançar o caixa de ${ddmm(faltamCaixa[0])}` : `Lançar o caixa de ${faltamCaixa.length} dias da semana`,
    detalhe: faltamCaixa.length > 1 ? faltamCaixa.map(ddmm).join(", ") : undefined,
    href: o.modo.vendaDiaria ? "/gestao/vendas" : "/gestao/caixa", botao: o.modo.vendaDiaria ? "Registrar" : "Lançar",
  });
  for (const x of (await semVendP).filter((y) => !o.loja || !y.loja || y.loja === o.loja))
    lista.push({ chave: `semvend_${x.caixa_id}`, tipo: "caixa", prazo: x.dia, texto: `Caixa de ${ddmm(x.dia)}: ${textoSemVendedora(x)}`, href: `/gestao/caixa?dia=${x.dia}`, botao: "Corrigir" });
  const numerosFaltam = semGestao && !numeros;
  if (numerosFaltam) lista.push({ chave: "numeros", tipo: "numeros", prazo: semanaDe(), texto: "Mandar os números da semana passada", href: "/inicio#caixa-semana", botao: "Mandar" });
  const focoSemAcordo = !!foco?.resultado && !foco.de_acordo_em;
  if (focoSemAcordo) lista.push({ chave: "foco", tipo: "foco", prazo: hj, texto: "Dar o de acordo no Contrato de Foco", href: "/painel", botao: "Ver o contrato" });
  // Relatórios: o que a lista de obrigações ainda tem aberto (o mapa de fontes, o caixa e a leitura do arquivo já decidiram).
  const relatorios: { titulo: string; prazo: string; detalhe?: string | null }[] = [];
  if (!semGestao) {
    for (const [i, l] of lojasEnvio.entries()) {
      const sufixo = lojasEnvio.length > 1 && l ? ` · ${l}` : "";
      for (const ob of ((envios as Obrigacao[][])[i] ?? []).filter((x) => x.frequencia !== "diario" && x.estado !== "feito"))
        relatorios.push({ titulo: ob.titulo + sufixo, prazo: ob.prazo, detalhe: ob.detalhe });
    }
  }
  for (const r of relatorios) lista.push({ chave: `rel_${r.titulo}_${r.prazo}`, tipo: "relatorio", prazo: r.prazo, texto: `Enviar: ${r.titulo}`, ...(r.detalhe ? { detalhe: r.detalhe } : {}), href: portaPeloTexto(r.titulo), botao: "Enviar" });
  // Combinados da loja (abertos), com o prazo combinado.
  for (const c of combinados.filter((x) => x.quem === "loja" && x.status === "aberto")) {
    const link = (c as { link?: string | null }).link;
    lista.push({ chave: `comb_${c.id}`, tipo: "combinado", prazo: c.prazo, texto: c.texto, detalhe: "Combinado com a Camilla", href: link || "", botao: link ? "Resolver" : "", combinadoId: c.id });
  }
  // Plano Mensal: marcos e tarefas abertos do mês com prazo até o fim da semana (ou vencidos). Com ele ligado,
  // o Plano de ação antigo é histórico e não cobra mais nada.
  const planoMes = await planoMesP;
  const fimSemana = somarDias(semanaAtual(), 6);
  const doPlano = planoMes ? itensDaSemana(planoMes, hj, fimSemana) : [];
  // Ação da semana com posts ligados: o feito × não feito da execução (o mesmo do Plano do mês).
  const exec = doPlano.length ? await execucaoDasAcoes(doPlano.filter((t) => t.origem === "semana").map((t) => t.id)).catch(() => ({} as Record<string, Execucao>)) : {};
  for (const t of doPlano) {
    const e = exec[t.id];
    const execTxt = e?.total ? ` · ${e.publicados} de ${e.total} ${e.total === 1 ? "post publicado" : "posts publicados"}` : "";
    lista.push({ chave: `pmes_${t.id}`, tipo: "plano_mes", prazo: t.prazo, texto: t.texto, detalhe: `${t.responsavel ? `Plano Mensal · ${t.responsavel}` : "Plano Mensal"}${execTxt}`, href: "/plano-mensal", botao: "Abrir o plano" });
  }
  // Tarefas do Plano de Ação que passaram do mês delas (as mesmas que a ficha da equipe mostra como vencidas).
  if (!planoMes && !o.ocultos.includes("/plano")) for (const v of vencidos.filter((x) => x.tipo === "plano")) lista.push({ chave: `plano_${v.id}`, tipo: "plano", prazo: v.desde, texto: v.texto, detalhe: v.detalhe, href: "/plano", botao: "Abrir o plano" });
  // Plano do próximo mês: a partir do dia 15, vence no dia 20 (mentoria).
  const prox = somarMes(hj.slice(0, 7), 1);
  if (o.mentoria && Number(hj.slice(8)) >= 15 && !o.ocultos.includes("/planeje") && !(md.planoProx && ["enviado", "ok"].includes(md.planoProx.status)))
    lista.push({ chave: "planeje", tipo: "planeje", prazo: `${hj.slice(0, 7)}-20`, texto: "Planejar o próximo mês e enviar para a Camilla", href: `/planeje/mes?m=${prox}`, botao: "Planejar" });
  // O que ainda falta para o portal ficar completo (pendências da loja que a equipe acompanha).
  // A equipe lê o andamento direto; a loja, pela função pendencias_da_loja (sem as observações internas).
  // Sem o andamento (função ainda não aplicada), nada entra: melhor não listar do que cobrar o que a equipe já dispensou.
  const andamento = o.equipe ? null : await sb().rpc("pendencias_da_loja", { p: o.portalId }).then((r) => (r.error ? undefined : (r.data ?? []) as { chave: string; texto: string; status: string; manual: boolean }[]));
  if (andamento !== undefined) {
    const doPortal = (pendencias[0]?.pendencias ?? []).map((x) => {
      const a = andamento?.find((y) => y.chave === x.chave);
      return a ? { ...x, status: a.status as typeof x.status } : x;
    });
    const manuais = (andamento ?? []).filter((y) => y.manual && !doPortal.some((x) => x.chave === y.chave))
      .map((y) => ({ chave: y.chave, texto: y.texto, quem: "Loja" as const, status: y.status as "pendente", detalhe: undefined, onde: undefined }));
    for (const x of [...doPortal, ...manuais].filter((y) => y.quem === "Loja" && aberta(y as Parameters<typeof aberta>[0]) && y.chave !== "caixa"))
      lista.push({ chave: `pend_${x.chave}`, tipo: "dados", prazo: null, texto: x.texto, detalhe: x.detalhe, href: (x.onde ?? "/assistente/").replace(/\/(\?|$)/, "$1"), botao: "Resolver" });
  }

  // Sua semana mostra só a semana: o plano e os combinados com prazo de hoje até o sábado (no domingo, a semana que começa).
  // O que tem prazo no passado sai daqui (continua nos Ajustes da equipe, na ficha e no termômetro) e o que não tem prazo
  // só entra quando vira ação da Leitura (o plano da semana), que já chega com a data. Caixa e relatórios não mudam.
  const dow = new Date(`${hj}T12:00:00Z`).getUTCDay();
  const fimDaSemana = somarDias(hj, dow === 0 ? 6 : 6 - dow);
  const SO_DA_SEMANA = new Set(["combinado", "plano", "plano_mes", "planeje", "dados"]);
  for (let i = lista.length - 1; i >= 0; i--) {
    const x = lista[i];
    if (SO_DA_SEMANA.has(x.tipo) && (!x.prazo || x.prazo < hj || x.prazo > fimDaSemana)) lista.splice(i, 1);
  }

  // ── Clientes para chamar (Carteira): as listas de resgate com prazo que a gestora distribuiu ao time.
  // O pós-venda do dia fica no link de cada vendedora (não é tarefa da gestora no Início).
  const pendChamar = chamar.filter((c) => c.tipo !== "pos_venda" && c.tipo !== "aniversario" && (!c.ate || c.ate >= hj));
  const vencendo = pendChamar.filter((c) => !!c.ate && c.ate <= somarDias(hj, 1));
  const prazoChamar = vencendo.map((c) => c.ate).filter(Boolean).sort()[0] ?? null;

  // ── Conteúdo da semana ──
  const publicado = (s: string | null) => (s ?? "").toLowerCase() === "publicado";
  const conteudo = { planejados: posts.length, publicados: posts.filter((x) => publicado(x.status)).length, atrasados: posts.filter((x) => x.data < hj && !publicado(x.status)).length };

  const fila = filaDoDia({
    hoje: hj, caixaFaltam: faltamCaixa, numerosFaltam, vendaDiaria: !!o.modo.vendaDiaria, focoSemAcordo,
    // Na fila do dia, só o relatório que vence até amanhã (ou já venceu); na lista da semana, todos.
    relatorios: relatorios.filter((r) => r.prazo <= somarDias(hj, 1)),
    meta: p.meta ? { metaHoje: p.metaHoje ?? 0, ontem: p.ontem, metaOntem: p.metaOntem, abaixo: p.abaixo, frase: fraseDoRitmo(p) } : null,
    chamar: { pendentes: pendChamar.length, vencendo: vencendo.length, prazo: prazoChamar },
    conteudoAtrasado: conteudo.atrasados,
    planoMes: doPlano.filter((t) => !!t.prazo && t.prazo <= hj).map((t) => ({ texto: t.texto, prazo: t.prazo!, responsavel: t.responsavel })),
  });

  // ── As 4 frentes ──
  const fonteE = fontes?.estoque, fonteC = fontes?.crediario;
  const valorE = est?.resumo.valor ?? (est?.manual ? Number(est.manual.valor) : null);
  const mesesE = est?.resumo.valor != null ? est.resumo.meses : valorE != null && est?.media ? valorE / est.media : null;
  const credR = cred?.resumo;
  const credManual = cred?.manual ? Number(cred.manual.valor) : null;
  const frentes = frentesDoDia({
    estoque: { semFonte: fonteE?.estado === "sem_fonte", naoSeAplica: fonteE?.estado === "nao_se_aplica", valor: valorE, meses: mesesE ?? null,
      suspeita: est?.foto?.suspeita ?? null, provada: !!est?.foto?.provada, daLoja: est?.resumo.valor == null && valorE != null,
      vendaRelatorio: est?.resumo.venda ?? null,
      declarado: (() => { const r = o.estoque; if (!r || r.valor_estoque__st === "nao_tenho") return null; const v = numeroBR(r.valor_estoque); return v && v > 0 ? v : null; })(),
      parados: est?.parados ? { n: est.parados.n, soma: est.parados.soma, parcial: est.parados.parcial || est.parados.parcialDias, periodo: (est.parados as { periodo?: string }).periodo,
        categorias: est.parados.porCategoria.map((c) => ({ categoria: c.categoria, valor: c.custo ?? c.venda ?? 0, dias: c.diasParado })) } : null, ativar: FRENTES.find((f) => f.id === "estoque")!.ativar },
    pessoas: { solo: !!o.modo.solo, vendedoras: vs.filter((v) => !v.dono).map((v) => ({ nome: v.nome, problema: v.problema, faltaRitmo: v.faltaRitmo ?? null, vendas: v.vendas })), carteira: frasePessoas(await timeP) },
    clientes: {
      crediario: { semFonte: fonteC?.estado === "sem_fonte", naoSeAplica: fonteC?.estado === "nao_se_aplica", vencido: credR?.vencido ?? null, aReceber: credR?.aReceber ?? credManual, emAtraso: credR?.emAtraso ?? null },
      chamar: pendChamar.length, ativar: FRENTES.find((f) => f.id === "crediario")!.ativar,
    },
    conteudo: { planejados: conteudo.planejados, publicados: conteudo.publicados, campanha: o.campanha },
  });

  // ── Seu mês ──
  const projecao = projecaoDoMes({ ate: p.ate, ritmo: p.ritmo, restantes: p.restantes });
  const lida = leitura?.leitura ?? null;
  const visto = maisRecente(vistos[chaveDoAtalho("/leitura")], o.equipe ? null : lerVisto(o.portalId, "/leitura"));
  // Página escondida nesta loja (menu_oculto): o botão leva para onde ela resolve a mesma coisa.
  const escondida = (h: string) => o.ocultos.includes(h.split(/[?#]/)[0]);
  const destino = <T extends { href: string }>(x: T): T => (escondida(x.href) ? { ...x, href: x.href.startsWith("/gestao/vez") ? "/clientes/reconquista" : ondeFicou(x.href) ?? "/plano" } : x);
  const filaFinal = fila.map(destino);
  return {
    hoje: hj, placar: p, acao: filaFinal[0] ?? null, fila: filaFinal,
    semana: ordenarSemana(lista).map((x) => (x.href ? destino(x) : x)),
    frentes: frentes.map(destino),
    mes: {
      meta: p.meta, vendido: p.vendido, origem: p.origem, esperado: p.esperado, projecao, restantes: p.restantes,
      curva: curvaDoMes({ hoje: hj, caixa: d.caixa, meta: p.meta }),
      frase: fraseDoMes({ meta: p.meta, vendido: p.vendido, projecao, porDia: p.metaHoje }),
      leitura: lida ? { semana: lida.semana as string, aviso: lida.tipo === "aviso", nova: temNovidade((lida.publicada_em ?? lida.updated_at) as string | null, visto) } : null,
      reuniao,
    },
  };
}
export type Direcao = Awaited<ReturnType<typeof buscarDirecao>>;
