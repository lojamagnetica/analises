"use client";

// As 4 frentes de uma loja (vendas, estoque, crediário, conteúdo) com número, frase e estado da fonte.
// Mesma gramática para a equipe (visão por loja) e para o Mural. Contas em lib/numeros-calculo.ts (fonte única).
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje, moeda } from "@/lib/formato";
import { buscarPlano, metaDoPlano, vendaDoMes } from "@/lib/plano-mes";
import { buscarEstoqueVigente } from "@/lib/caixa";
import { buscarEstoqueUnico } from "@/lib/estoque-unico";
import { fotoUnica, notaDosPrecos, paradosUnicos, motivoSemParado, resumoUnico } from "@/lib/estoque-unico-calculo";
import { buscarFontes, buscarManual, type EstadoFonte, type Fonte, type Frente } from "@/lib/fontes";
import { MESES_MINIMO_CONFIAVEL, comTotalDoRelatorio, diasDeVendas, doisPrecos, estoqueVigente, fraseEmLeitura, type FotoComPartes, mediaMensal, parados, recebidoDoVendido, resumoCrediario, resumoEstoque, vendaMeta, comVendaDaFonte, type FotoCrediario, type MedidaCrediario, type FotoEstoque, type ItemVendido, type Posicao } from "@/lib/numeros-calculo";

const sb = () => supabaseBrowser();
const dias = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const pct = (x: number) => `${Math.round(x * 100)}%`;
const meses = (m: number) => m.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export type Card = { frente: Frente | "conteudo"; titulo: string; numero: string | null; frase: string; detalhe?: string; estado: EstadoFonte; fonte?: Fonte; link: string; manual?: boolean };

/** A medida do crediário do Contrato de Foco da loja (hub_config 'crediario_medida_foco' = { portal_id: medida }).
 *  Sem registro, vale o padrão (regra de 5% do Fechamento). Onde o Foco mede diferente, vale o Foco. */
export async function medidaCrediarioDoFoco(portalId: string): Promise<MedidaCrediario> {
  const { data } = await sb().from("hub_config").select("valor").eq("chave", "crediario_medida_foco").maybeSingle();
  const m = (data?.valor as Record<string, MedidaCrediario> | null)?.[portalId];
  return m === "recebido_do_vendido" ? m : "regra_5";
}

/** A frase da medida do Foco ("% do vendido a prazo recebido no mês"), ou null quando a loja usa o padrão. */
function fraseFoco(medida: MedidaCrediario, fotos: FotoCrediario[], vendidoPrazoMes: number | null) {
  if (medida !== "recebido_do_vendido") return null;
  const r = recebidoDoVendido(fotos, vendidoPrazoMes, hoje().slice(0, 7));
  return {
    ...r,
    frase: r.pct != null
      ? `Medida do Foco: ${pct(r.pct)} do vendido a prazo recebido no mês (${moeda(r.recebido ?? 0)} de ${moeda(r.vendido ?? 0)}).`
      : `Medida do Foco (% do vendido a prazo recebido no mês): falta ${r.falta}.`,
  };
}

/** Venda × meta do mês (fonte única para Início, Resultado, Mural e equipe). */
export async function numerosDeVenda(portalId: string, loja?: string) {
  const hj = hoje();
  const desde = `${dias(`${hj.slice(0, 7)}-01`, -100).slice(0, 7)}-01`;
  let q = sb().from("loja_caixa").select("dia, faturamento, pagamentos, loja").eq("portal_id", portalId).gte("dia", desde);
  if (loja) q = q.eq("loja", loja);
  const [{ data }, plano, fonte] = await Promise.all([q, buscarPlano(portalId, hj.slice(0, 7)).catch(() => null), vendaDoMes(portalId, hj.slice(0, 7), loja ?? "").catch(() => null)]);
  const caixa = ((data ?? []) as { dia: string; faturamento: number; pagamentos: Record<string, number> | null }[]).map((c) => ({ ...c, faturamento: Number(c.faturamento) || 0 }));
  const meta = plano?.dados ? metaDoPlano(plano.dados, loja) : null;
  // A venda do mês é a da fonte única (venda_do_mes): com caixa, a soma do caixa; sem caixa, o relatório ou o declarado.
  const vm = comVendaDaFonte(vendaMeta(caixa, meta, hj), fonte && fonte.origem !== "caixa" ? fonte.valor : 0);
  const doMes = caixa.filter((c) => c.dia.startsWith(hj.slice(0, 7)) && c.dia <= hj);
  const crediarioMes = doMes.some((c) => c.pagamentos) ? doMes.reduce((t, c) => t + Number(c.pagamentos?.crediario ?? 0), 0) : null;
  const caixaNoMes = doMes.length > 0;
  return { vm, media: mediaMensal(caixa, hj), crediarioMes, temCaixa: caixa.length > 0, plano,
    origem: caixaNoMes ? "Fechamento de caixa" : fonte && fonte.origem !== "caixa" ? fonte.fonte : null,
    temVenda: caixaNoMes || (!!fonte && fonte.valor > 0) };
}

/** Filtro da loja marcada (linhas sem loja valem para as duas: são da empresa). */
// deno-lint-ignore no-explicit-any
function porLoja<Q extends { or: (f: string) => Q }>(q: Q, loja: string): Q {
  return loja ? q.or(`loja.eq."${loja}",loja.is.null,loja.eq.""`) : q;
}

/** loja: a loja marcada no seletor (vazio = a empresa inteira). Todos os números da frente seguem a mesma loja. */
export async function buscarFrentes(portalId: string, loja = ""): Promise<Card[]> {
  const hj = hoje();
  const [fontes, venda, fotosE, fotosC, itens, posts, manualE, manualC, medida] = await Promise.all([
    buscarFontes(portalId), numerosDeVenda(portalId, loja || undefined),
    buscarEstoqueVigente(portalId, loja),
    porLoja(sb().from("loja_crediario_foto").select("data, a_receber, vencido_1_30, vencido_31_60, vencido_60, recebido_semana, atrasados").eq("portal_id", portalId), loja).order("data", { ascending: false }).limit(8),
    porLoja(sb().from("loja_itens_vendidos").select("produto, codigo, quantidade, valor, dia").eq("portal_id", portalId), loja).gte("dia", dias(hj, -90)).limit(5000),
    porLoja(sb().from("loja_posts").select("data, status").eq("portal_id", portalId), loja).gte("data", dias(hj, -6)).lte("data", hj),
    buscarManual(portalId, "estoque"), buscarManual(portalId, "crediario"), medidaCrediarioDoFoco(portalId).catch(() => "regra_5" as const),
  ]);
  const cards: Card[] = [];
  const nao = (f: Frente) => fontes[f].estado === "nao_se_aplica";

  // Vendas × meta
  const vm = venda.vm;
  cards.push({
    frente: "vendas", titulo: "Vendas do mês", link: "/gestao/resultado", fonte: fontes.vendas,
    estado: venda.temCaixa || venda.temVenda ? (fontes.vendas.estado === "sem_fonte" ? "automatico" : fontes.vendas.estado) : "sem_fonte",
    numero: venda.temCaixa || venda.temVenda ? moeda(vm.vendido) : null,
    frase: !venda.temCaixa && !venda.temVenda ? "Ainda sem caixa lançado. Para esta frente funcionar, falta lançar o caixa do dia no Fechamento."
      : !vm.meta ? `Sem meta no plano do mês. Ontem: ${vm.ontem != null ? moeda(vm.ontem) : "sem caixa"}.`
      : `${pct(vm.pct ?? 0)} da meta de ${moeda(vm.meta)}. ${vm.noRitmo ? "No ritmo." : `Abaixo do ritmo: faltam ${moeda(vm.falta ?? 0)}, ${moeda(vm.porDia ?? 0)} por dia.`}`,
    detalhe: [vm.ontem != null ? `Ontem: ${moeda(vm.ontem)}` : "", venda.origem ? `Fonte: ${venda.origem}` : ""].filter(Boolean).join(" · ") || undefined,
  });

  // Estoque (valor, meses, parados)
  if (!nao("estoque")) {
    const unico = "unico" in fotosE ? fotosE.unico : null;
    const est = unico ? resumoUnico(unico) : resumoEstoque(fotosE.fotos, venda.media);
    const ult = manualE[0];
    // Relatório mais novo ainda em leitura (partes): aviso ao lado do número vigente, nunca o número pela metade.
    const lendo = fotosE.emLeitura.length ? ` ${fraseEmLeitura(fotosE.emLeitura)}.` : "";
    const fotoIds = fotosE.fotos[0]?.ids ?? [];
    let parTxt = "";
    // Parado se mede na janela de vendas por produto que o Hub tem (até 60 dias); abaixo disso, análise parcial.
    const comParados = (p: ReturnType<typeof parados>) => {
      // Sem a lista inteira lida, a frase diz que é análise parcial e quanto das peças foi lido.
      if (p.produtosLidos > 0 && p.n) parTxt = ` ${p.n} ${p.n === 1 ? "produto parado soma" : "produtos parados somam"} ${moeda(p.soma)}${p.parcial || p.parcialDias ? ` (análise parcial: ${[p.parcial ? `${Math.round(p.cobertura * 100)}% das peças lidas` : "", p.parcialDias ? `${p.diasVendas} de 60 dias de vendas por produto` : ""].filter(Boolean).join(", ")})` : ""}.`;
    };
    if (unico) { const p = paradosUnicos(unico); if (p?.n) parTxt = ` ${p.n} ${p.n === 1 ? "produto parado soma" : "produtos parados somam"} ${moeda(p.soma)} (${p.periodo}${p.parcialDias ? ": indício, não certeza" : ""}).`; else if (!p && unico.vigentes.length) parTxt = ` ${motivoSemParado(unico)}`; parTxt += ` ${notaDosPrecos(unico.vigentes) ?? ""}`.trimEnd(); }
    else if (fotoIds.length && itens.data?.length) {
      const { data: pos } = await sb().from("loja_estoque_posicao").select("produto, codigo, quantidade, custo, venda, ultima_entrada, categoria").in("foto_id", fotoIds);
      comParados(parados((pos ?? []) as Posicao[], itens.data as ItemVendido[], hj, diasDeVendas(itens.data as ItemVendido[], hj), fotosE.fotos[0]?.pecas ?? null));
    }
    // Proteção (23/12/2026): leitura suspeita de parcial nunca vira selo "em dia", meses de venda nem orientação.
    const suspeitaE = fotosE.fotos[0]?.suspeita ?? (!unico && est.meses != null && est.meses < MESES_MINIMO_CONFIAVEL ? `dá ${meses(est.meses)} mês de venda, pouco demais para o total inteiro` : null);
    cards.push(est.valor != null && suspeitaE ? {
      frente: "estoque", titulo: "Estoque", link: "/estoque-compras/relatorios#relatorios", fonte: fontes.estoque, estado: "parcial",
      numero: null, frase: `Análise parcial: o Hub leu ${doisPrecos(est.custo, est.venda, moeda)}${fotosE.fotos[0]?.pecas != null ? ` e ${Math.round(Number(fotosE.fotos[0].pecas))} peças` : ""} do relatório de ${est.data?.split("-").reverse().join("/")}, mas ${suspeitaE}. Este número não é o total do estoque: sem orientação de compra até a leitura completa.${lendo}`,
    } : est.valor != null ? {
      frente: "estoque", titulo: "Estoque", link: "/estoque", fonte: fontes.estoque, estado: fontes.estoque.estado === "sem_fonte" ? "automatico" : fontes.estoque.estado,
      numero: `${est.custo != null ? moeda(est.custo) : "—"} · ${est.venda != null ? moeda(est.venda) : "—"}`,
      frase: `${doisPrecos(est.custo, est.venda, moeda)}${est.meses != null ? `. Dá ${meses(est.meses)} ${est.meses >= 1.5 ? "meses" : "mês"} de venda` : ""}.${est.varCusto != null && est.varCusto !== 0 ? ` O preço de custo ${est.varCusto < 0 ? "caiu" : "subiu"} ${moeda(Math.abs(est.varCusto))} desde a foto anterior.` : est.varVenda != null && est.varVenda !== 0 ? ` O preço de venda ${est.varVenda < 0 ? "caiu" : "subiu"} ${moeda(Math.abs(est.varVenda))} desde a foto anterior.` : ""}${parTxt}${lendo}`,
      detalhe: [`Foto de ${est.data?.split("-").reverse().join("/")}${(fotosE.fotos[0]?.lojas.length ?? 0) > 1 ? ` (${fotosE.fotos[0].lojas.map((x) => `${x.loja} ${x.data.split("-").reverse().slice(0, 2).join("/")}`).join(", ")})` : ""}`].filter(Boolean).join(" · "),
    } : ult ? {
      frente: "estoque", titulo: "Estoque", link: "/estoque", fonte: fontes.estoque, estado: "manual", manual: true,
      numero: moeda(Number(ult.valor)), frase: `Número dado à mão na semana de ${ult.semana.split("-").reverse().join("/")}${venda.media ? ` = ${meses(Number(ult.valor) / venda.media)} meses de venda` : ""}.${lendo}`,
    } : fotosE.emLeitura.length ? {
      frente: "estoque", titulo: "Estoque", link: "/estoque", fonte: fontes.estoque, estado: "parcial",
      numero: null, frase: `O relatório de estoque chegou e está sendo lido: ${fraseEmLeitura(fotosE.emLeitura)}. O número aparece quando a última parte for lida.`,
    } : {
      frente: "estoque", titulo: "Estoque", link: "/estoque-compras/relatorios#relatorios", fonte: fontes.estoque, estado: fontes.estoque.estado === "automatico" ? "sem_fonte" : fontes.estoque.estado,
      numero: null, frase: "Para esta frente funcionar, falta o relatório de estoque da semana (ou o valor total do estoque, à mão).",
    });
  }

  // Crediário
  if (!nao("crediario")) {
    const cr = resumoCrediario((fotosC.data ?? []) as FotoCrediario[], venda.crediarioMes, venda.vm.vendido);
    const ult = manualC[0];
    const foco = fraseFoco(medida, (fotosC.data ?? []) as FotoCrediario[], venda.crediarioMes);
    const regra = `${foco ? ` ${foco.frase}` : ""}${cr.pctRegra != null ? ` ${foco ? "Regra de 5% do Fechamento" : "Crediário do mês"}: ${pct(cr.pctRegra)} do que entrou (${cr.dentroDaRegra ? "dentro" : "fora"} da regra de 5%).` : ""}`;
    cards.push(cr.aReceber != null ? {
      frente: "crediario", titulo: "Crediário", link: "/clientes", fonte: fontes.crediario, estado: fontes.crediario.estado === "sem_fonte" ? "automatico" : fontes.crediario.estado,
      numero: moeda(cr.aReceber),
      frase: `A receber.${cr.vencido != null ? ` Vencido: ${moeda(cr.vencido)}${cr.emAtraso ? `, ${cr.emAtraso} ${cr.emAtraso === 1 ? "cliente" : "clientes"} em atraso` : ""}.` : ""}${cr.recebidoSemana != null ? ` Recebido na semana: ${moeda(cr.recebidoSemana)}.` : ""}${regra}`,
      detalhe: `Foto de ${cr.data?.split("-").reverse().join("/")}${cr.recebidoSemana == null ? " · o relatório não traz o recebido da semana" : ""}`,
    } : ult ? {
      frente: "crediario", titulo: "Crediário", link: "/clientes", fonte: fontes.crediario, estado: "manual", manual: true,
      numero: moeda(Number(ult.valor)), frase: `A receber, dado à mão na semana de ${ult.semana.split("-").reverse().join("/")}.${regra}`,
    } : {
      frente: "crediario", titulo: "Crediário", link: "/clientes/crediario#relatorios", fonte: fontes.crediario, estado: fontes.crediario.estado === "automatico" ? "sem_fonte" : fontes.crediario.estado,
      numero: null, frase: `Para esta frente funcionar, falta o relatório de contas a receber da semana (ou o total a receber, à mão).${regra}`,
    });
  }

  // Conteúdo da semana: publicado × planejado (últimos 7 dias)
  const ps = (posts.data ?? []) as { status: string | null }[];
  const publicados = ps.filter((p) => (p.status ?? "").toLowerCase() === "publicado").length;
  cards.push({
    frente: "conteudo", titulo: "Conteúdo da semana", link: "/conteudo/semana", estado: ps.length ? "automatico" : "sem_fonte",
    numero: ps.length ? `${publicados} de ${ps.length}` : null,
    frase: ps.length ? `${publicados === ps.length ? "Tudo o que estava planejado nos últimos 7 dias foi publicado." : `${ps.length - publicados} ${ps.length - publicados === 1 ? "post planejado ainda não foi marcado" : "posts planejados ainda não foram marcados"} como publicado.`}` : "Nenhum post planejado nos últimos 7 dias. Para esta frente funcionar, falta o Conteúdo da semana.",
  });
  return cards;
}

/** Frente Estoque: a foto mais recente, os parados e os campeões (para a página Estoque). */
/** Os envios de estoque da loja e o que o Hub fez com cada um (recebido → em leitura → foto gerada, ou o motivo). */
export type EnvioEstoque = { nome: string; em: string; estado: "recebido" | "lendo" | "gerada" | "falhou"; texto: string };
async function enviosDeEstoque(portalId: string, loja: string, lojas: string[]): Promise<EnvioEstoque[]> {
  const slug = (l: string) => (l.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "geral");
  const pastas = loja ? [slug(loja)] : lojas.length ? lojas.map(slug) : ["geral"];
  const { data } = await sb().rpc("envios_quem", { p_portal: portalId, p_prefixos: pastas.map((p) => `${portalId}/gestao/${p}/`) });
  const arqs = ((data ?? []) as { caminho: string; em: string }[])
    .filter((q) => /\/estoque_(linha|marca)__/.test(q.caminho) && !q.caminho.endsWith(".txt") && !/_parte\d{2}\.[a-z]+$/i.test(q.caminho))
    .sort((x, y) => y.em.localeCompare(x.em)).slice(0, 4);
  if (!arqs.length) return [];
  const [{ data: lidos }, { data: fotos }, { data: partes }] = await Promise.all([
    sb().from("loja_relatorios_lidos").select("arquivo, legivel, motivo").in("arquivo", arqs.map((a) => a.caminho)),
    sb().from("loja_estoque_foto").select("arquivo, data, valor_custo, valor_venda, pecas, completa, partes_lidas, partes_total, partes_falhas").in("arquivo", arqs.map((a) => a.caminho)),
    sb().from("loja_estoque_foto").select("arquivo, data, valor_custo, valor_venda, pecas, completa, partes_lidas, partes_total, partes_falhas").in("arquivo", arqs.map((a) => a.caminho.replace(/\.[a-z0-9]+$/i, ""))),
  ]);
  const lido = new Map(((lidos ?? []) as { arquivo: string; legivel: boolean; motivo: string | null }[]).map((x) => [x.arquivo, x]));
  type F = { arquivo: string; data: string; valor_custo: number | null; valor_venda: number | null; pecas: number | null; completa: boolean; partes_lidas: number; partes_total: number; partes_falhas: number };
  const foto = new Map([...((fotos ?? []) as F[]), ...((partes ?? []) as F[])].map((f) => [f.arquivo, f]));
  const dm = (d: string) => d.split("-").reverse().slice(0, 2).join("/");
  return arqs.map((a) => {
    const nome = (a.caminho.split("/").pop() ?? "").split("__").slice(1).join("__").replace(/^\d{13}-/, "");
    const f = foto.get(a.caminho) ?? foto.get(a.caminho.replace(/\.[a-z0-9]+$/i, ""));
    const x = lido.get(a.caminho);
    if (f && f.completa) return { nome, em: a.em, estado: "gerada" as const, texto: `Foto gerada: estoque de ${dm(f.data)}${f.valor_custo != null || f.valor_venda != null ? `, ${doisPrecos(f.valor_custo != null ? Number(f.valor_custo) : null, f.valor_venda != null ? Number(f.valor_venda) : null, moeda).replace("Preço de custo", "preço de custo")}` : ""}${f.pecas != null ? `, ${Number(f.pecas).toLocaleString("pt-BR")} peças` : ""}.` };
    if (f && !f.completa) return { nome, em: a.em, estado: f.partes_falhas ? "falhou" as const : "lendo" as const, texto: f.partes_falhas ? `${f.partes_falhas} parte(s) não abriram: a equipe vai pedir o arquivo de novo.` : `Em leitura: ${f.partes_lidas} de ${f.partes_total} partes.` };
    if (!x || /^(fila|corte):/.test(x.motivo ?? "")) return { nome, em: a.em, estado: x ? "lendo" as const : "recebido" as const, texto: x ? "Em leitura: o Hub está lendo os números." : "Recebido: a leitura começa em instantes." };
    if (!x.legivel) return { nome, em: a.em, estado: "falhou" as const, texto: `Não deu para ler: ${x.motivo ?? "mande de novo na área dele"}` };
    return { nome, em: a.em, estado: "gerada" as const, texto: x.motivo ?? "Lido." };
  });
}

/** Frente Estoque: a foto vigente (ou uma anterior, pelo histórico), os parados, os campeões, o histórico de fotos
 *  por data e o estado dos envios (para a página Estoque). escolhida: id de uma foto anterior para rever. */
export async function buscarEstoqueDetalhe(portalId: string, loja = "", escolhida = "", lojas: string[] = []) {
  const hj = hoje();
  // Fonte única (regra de 26/12/2026): quando vale, nada é recalculado do arquivo aqui.
  const unico = await buscarEstoqueUnico(portalId, loja);
  if (unico) {
    const [fontes, venda, manual] = await Promise.all([buscarFontes(portalId), numerosDeVenda(portalId, loja || undefined), buscarManual(portalId, "estoque")]);
    return { fonte: fontes.estoque, fonteProdutos: fontes.produtos, resumo: resumoUnico(unico), foto: fotoUnica(unico), emLeitura: [], manual: manual[0] ?? null, media: venda.media, parados: paradosUnicos(unico), motivoParado: motivoSemParado(unico),
      temDetalhe: unico.vigentes.length > 0 && unico.vigentes.every((x) => x.resumo.vendas.tem), historico: [], vendoAnterior: false, envios: [] as EnvioEstoque[], porLojaPede: false, unico };
  }
  const [fontes, venda, { data: brutas }, itens, manual, envios] = await Promise.all([
    buscarFontes(portalId), numerosDeVenda(portalId, loja || undefined),
    sb().from("loja_estoque_foto").select("id, loja, data, criado_em, arquivo, valor_custo, valor_venda, total_relatorio_custo, total_relatorio_venda, pecas, completa, partes_total, partes_lidas, partes_falhas")
      .eq("portal_id", portalId).order("data", { ascending: false }).limit(200),
    porLoja(sb().from("loja_itens_vendidos").select("produto, codigo, quantidade, valor, dia").eq("portal_id", portalId), loja).gte("dia", dias(hj, -90)).limit(5000),
    buscarManual(portalId, "estoque"),
    enviosDeEstoque(portalId, loja, lojas).catch(() => [] as EnvioEstoque[]),
  ]);
  const todas = ((brutas ?? []) as FotoComPartes[]).map(comTotalDoRelatorio);
  // Histórico por data: as fotos completas da loja marcada (ou da única loja); a vigente primeiro.
  const chaves = [...new Set(todas.map((f) => (f.loja ?? "").trim()))];
  const daLoja = loja ? (chaves.includes(loja) ? loja : "") : (chaves.filter((c) => c).length === 1 ? chaves.find((c) => c)! : chaves.length === 1 ? "" : null);
  const historico = daLoja == null ? [] : todas.filter((f) => f.completa !== false && (f.loja ?? "").trim() === daLoja)
    .sort((a, b) => b.data.localeCompare(a.data) || (b.criado_em ?? "").localeCompare(a.criado_em ?? ""))
    .map((f) => ({ id: f.id, data: f.data, valor_custo: f.valor_custo, valor_venda: f.valor_venda, pecas: f.pecas }));
  // Rever uma foto anterior: o resumo vale como se ela fosse a vigente (a anterior dela vira a base da variação).
  const corte = escolhida ? historico.findIndex((h) => h.id === escolhida) : -1;
  const usar = corte > 0 ? todas.filter((f) => (f.loja ?? "").trim() !== daLoja || historico.slice(corte).some((h) => h.id === f.id)) : todas;
  const fotos = estoqueVigente(usar, loja);
  const lista = fotos.fotos;
  const resumo = resumoEstoque(lista, venda.media);
  const vendidos = (itens.data ?? []) as ItemVendido[];
  let par: ReturnType<typeof parados> | null = null;
  if (lista[0] && vendidos.length) {
    const { data: pos } = await sb().from("loja_estoque_posicao").select("produto, codigo, quantidade, custo, venda, ultima_entrada, categoria").in("foto_id", lista[0].ids);
    par = parados((pos ?? []) as Posicao[], vendidos, hj, diasDeVendas(vendidos, hj), lista[0].pecas ?? null);
  }
  return { fonte: fontes.estoque, fonteProdutos: fontes.produtos, resumo, foto: lista[0] ?? null, emLeitura: corte > 0 ? [] : fotos.emLeitura, manual: manual[0] ?? null, media: venda.media, parados: par, temDetalhe: vendidos.length > 0,
    historico, vendoAnterior: corte > 0, envios, porLojaPede: daLoja == null, unico: null };
}

/** Frente Crediário: a foto mais recente e quem está em atraso (para a página Clientes). */
export async function buscarCrediario(portalId: string, loja = "") {
  const [fontes, venda, fotos, manual, medida] = await Promise.all([
    buscarFontes(portalId), numerosDeVenda(portalId, loja || undefined),
    porLoja(sb().from("loja_crediario_foto").select("data, a_receber, vencido_1_30, vencido_31_60, vencido_60, recebido_semana, atrasados").eq("portal_id", portalId), loja).order("data", { ascending: false }).limit(8),
    buscarManual(portalId, "crediario"), medidaCrediarioDoFoco(portalId).catch(() => "regra_5" as const),
  ]);
  const lista = (fotos.data ?? []) as FotoCrediario[];
  return { fonte: fontes.crediario, resumo: resumoCrediario(lista, venda.crediarioMes, venda.vm.vendido), manual: manual[0] ?? null, foco: fraseFoco(medida, lista, venda.crediarioMes) };
}
