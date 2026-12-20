"use client";

// As 4 frentes de uma loja (vendas, estoque, crediário, conteúdo) com número, frase e estado da fonte.
// Mesma gramática para a equipe (visão por loja) e para o Mural. Contas em lib/numeros-calculo.ts (fonte única).
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje, moeda } from "@/lib/formato";
import { buscarPlano, metaDoPlano } from "@/lib/plano-mes";
import { buscarEstoqueVigente } from "@/lib/caixa";
import { buscarFontes, buscarManual, type EstadoFonte, type Fonte, type Frente } from "@/lib/fontes";
import { campeoes, detalheCobre, fraseEmLeitura, mediaMensal, parados, recebidoDoVendido, resumoCrediario, resumoEstoque, vendaMeta, type FotoCrediario, type MedidaCrediario, type FotoEstoque, type ItemVendido, type Posicao } from "@/lib/numeros-calculo";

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
  const [{ data }, plano] = await Promise.all([q, buscarPlano(portalId, hj.slice(0, 7)).catch(() => null)]);
  const caixa = ((data ?? []) as { dia: string; faturamento: number; pagamentos: Record<string, number> | null }[]).map((c) => ({ ...c, faturamento: Number(c.faturamento) || 0 }));
  const meta = plano?.dados ? metaDoPlano(plano.dados, loja) : null;
  const vm = vendaMeta(caixa, meta, hj);
  const doMes = caixa.filter((c) => c.dia.startsWith(hj.slice(0, 7)) && c.dia <= hj);
  const crediarioMes = doMes.some((c) => c.pagamentos) ? doMes.reduce((t, c) => t + Number(c.pagamentos?.crediario ?? 0), 0) : null;
  return { vm, media: mediaMensal(caixa, hj), crediarioMes, temCaixa: caixa.length > 0, plano };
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
    estado: venda.temCaixa ? (fontes.vendas.estado === "sem_fonte" ? "automatico" : fontes.vendas.estado) : "sem_fonte",
    numero: venda.temCaixa ? moeda(vm.vendido) : null,
    frase: !venda.temCaixa ? "Ainda sem caixa lançado. Para esta frente funcionar, falta lançar o caixa do dia no Fechamento."
      : !vm.meta ? `Sem meta no plano do mês. Ontem: ${vm.ontem != null ? moeda(vm.ontem) : "sem caixa"}.`
      : `${pct(vm.pct ?? 0)} da meta de ${moeda(vm.meta)}. ${vm.noRitmo ? "No ritmo." : `Abaixo do ritmo: faltam ${moeda(vm.falta ?? 0)}, ${moeda(vm.porDia ?? 0)} por dia.`}`,
    detalhe: vm.ontem != null ? `Ontem: ${moeda(vm.ontem)}` : undefined,
  });

  // Estoque (valor, meses, parados)
  if (!nao("estoque")) {
    const est = resumoEstoque(fotosE.fotos, venda.media);
    const ult = manualE[0];
    // Relatório mais novo ainda em leitura (partes): aviso ao lado do número vigente, nunca o número pela metade.
    const lendo = fotosE.emLeitura.length ? ` ${fraseEmLeitura(fotosE.emLeitura)}.` : "";
    const fotoIds = fotosE.fotos[0]?.ids ?? [];
    let parTxt = "";
    if (fotoIds.length && itens.data?.length && detalheCobre(itens.data as ItemVendido[], hj, 60)) {
      const { data: pos } = await sb().from("loja_estoque_posicao").select("produto, codigo, quantidade, custo, venda, ultima_entrada").in("foto_id", fotoIds);
      const p = parados((pos ?? []) as Posicao[], itens.data as ItemVendido[], hj, 60, fotosE.fotos[0]?.pecas ?? null);
      if (p.lista.length) parTxt = p.parcial
        ? ` Entre os ${p.produtosLidos} produtos de maior valor lidos do relatório (${Math.round(p.cobertura * 100)}% das peças), ${p.lista.length} ${p.lista.length === 1 ? "está parado e soma" : "estão parados e somam"} ${moeda(p.soma)}.`
        : ` ${p.lista.length} ${p.lista.length === 1 ? "produto parado soma" : "produtos parados somam"} ${moeda(p.soma)}.`;
    }
    const camp = itens.data?.length ? campeoes(itens.data as ItemVendido[], hj, 30, 1)[0] : null;
    cards.push(est.valor != null ? {
      frente: "estoque", titulo: "Estoque", link: "/estoque", fonte: fontes.estoque, estado: fontes.estoque.estado === "sem_fonte" ? "automatico" : fontes.estoque.estado,
      numero: moeda(est.valor),
      frase: `${est.base === "custo" ? "A custo" : "A preço de venda"}${est.meses != null ? ` = ${meses(est.meses)} ${est.meses >= 1.5 ? "meses" : "mês"} de venda` : ""}.${est.variacao != null ? ` ${est.variacao < 0 ? "Caiu" : "Subiu"} ${moeda(Math.abs(est.variacao))} desde a foto anterior.` : ""}${parTxt}${lendo}`,
      detalhe: [`Foto de ${est.data?.split("-").reverse().join("/")}${(fotosE.fotos[0]?.lojas.length ?? 0) > 1 ? ` (${fotosE.fotos[0].lojas.map((x) => `${x.loja} ${x.data.split("-").reverse().slice(0, 2).join("/")}`).join(", ")})` : ""}`, camp ? `Campeão do mês: ${camp.produto}` : ""].filter(Boolean).join(" · "),
    } : ult ? {
      frente: "estoque", titulo: "Estoque", link: "/estoque", fonte: fontes.estoque, estado: "manual", manual: true,
      numero: moeda(Number(ult.valor)), frase: `Número dado à mão na semana de ${ult.semana.split("-").reverse().join("/")}${venda.media ? ` = ${meses(Number(ult.valor) / venda.media)} meses de venda` : ""}.${lendo}`,
    } : fotosE.emLeitura.length ? {
      frente: "estoque", titulo: "Estoque", link: "/estoque", fonte: fontes.estoque, estado: "parcial",
      numero: null, frase: `O relatório de estoque chegou e está sendo lido: ${fraseEmLeitura(fotosE.emLeitura)}. O número aparece quando a última parte for lida.`,
    } : {
      frente: "estoque", titulo: "Estoque", link: "/envios", fonte: fontes.estoque, estado: fontes.estoque.estado === "automatico" ? "sem_fonte" : fontes.estoque.estado,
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
      frente: "crediario", titulo: "Crediário", link: "/envios", fonte: fontes.crediario, estado: fontes.crediario.estado === "automatico" ? "sem_fonte" : fontes.crediario.estado,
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
export async function buscarEstoqueDetalhe(portalId: string, loja = "") {
  const hj = hoje();
  const [fontes, venda, fotos, itens, manual] = await Promise.all([
    buscarFontes(portalId), numerosDeVenda(portalId, loja || undefined),
    buscarEstoqueVigente(portalId, loja),
    porLoja(sb().from("loja_itens_vendidos").select("produto, codigo, quantidade, valor, dia").eq("portal_id", portalId), loja).gte("dia", dias(hj, -90)).limit(5000),
    buscarManual(portalId, "estoque"),
  ]);
  const lista = fotos.fotos;
  const resumo = resumoEstoque(lista, venda.media);
  const vendidos = (itens.data ?? []) as ItemVendido[];
  let par: ReturnType<typeof parados> | null = null;
  if (lista[0] && vendidos.length && detalheCobre(vendidos, hj, 60)) {
    const { data: pos } = await sb().from("loja_estoque_posicao").select("produto, codigo, quantidade, custo, venda, ultima_entrada").in("foto_id", lista[0].ids);
    par = parados((pos ?? []) as Posicao[], vendidos, hj, 60, lista[0].pecas ?? null);
  }
  return { fonte: fontes.estoque, fonteProdutos: fontes.produtos, resumo, foto: lista[0] ?? null, emLeitura: fotos.emLeitura, manual: manual[0] ?? null, media: venda.media, parados: par, campeoes: vendidos.length ? campeoes(vendidos, hj, 30, 10) : [], temDetalhe: vendidos.length > 0 };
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
