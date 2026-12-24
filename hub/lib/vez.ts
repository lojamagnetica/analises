"use client";

// Lista da vez: o que a equipe faz pelo link pessoal (sem entrar no Hub) e o que a gestora vê e ajusta.
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { BASE } from "@/lib/config";
import { contarPorPessoa, type Atend } from "@/lib/vez-calculo";
import { quemVende } from "@/lib/pessoas";

export type FilaItem = { pessoa_id: string; nome: string; status: "fila" | "atendendo"; chegou_em: string; ordem_em: string };
export type MissaoDia = { id: string; texto: string; feito: boolean };
export type Painel = {
  pessoa: { id: string; nome: string; loja: string };
  hoje: string;
  /** A loja não usa a fila (Lista da vez escondida no menu): o link mostra só meta, missão, desafio e pontos. */
  sem_fila?: boolean;
  fila: FilaItem[];
  atend: Atend[];
  missoes: MissaoDia[];
  mes: { faturamento: number; vendas: number; pecas: number; ate: string | null } | null;
  /** Tudo o que a loja vendeu no mês (caixa), para a meta da loja. */
  loja_mes?: { faturamento: number; ate: string | null } | null;
  plano: { meta_loja: number | null; ajustes: Record<string, number>; vendedoras: string[] };
  /** O necessário do Plano do mês e o time ativo: a meta da vendedora sai de metasDasVendedoras (a conta das telas). */
  meta_plano?: { canais: { canal: string; base?: number | null; faixas: { valor: number; comissao?: number; gerente?: number }[] }[]; metas: Record<string, number>; base: number | null; crescimento: number | null } | null;
  time?: { id: string; loja: string | null; funcao: string | null }[];
  mural: { pa: number; tkm: number | null };
};

const sb = () => supabaseBrowser();

// Senha do link: o link (vez_token) só abre a tela da senha; depois o aparelho guarda a chave (não expira).
export type AcessoVez = { nome: string; loja: string; tem_senha: boolean; tem_palavra?: boolean; sem_senha?: boolean };
export const vezAcesso = async (link: string) => ((await sb().rpc("vez_acesso", { p_link: link })).data as AcessoVez | null) ?? null;
const chaveOuErro = async (r: PromiseLike<{ data: unknown; error: { message: string } | null }>) => { const { data, error } = await r; if (error) throw new Error(error.message); return data as string; };
export const vezCriarSenha = (link: string, senha: string, palavra?: string) => chaveOuErro(sb().rpc("vez_criar_senha", { p_link: link, p_senha: senha, p_palavra: palavra ?? null }));
/** Esqueceu a senha: com a palavra de recuperação, a própria vendedora cria outra (os outros celulares saem). */
export const vezRecuperarSenha = (link: string, palavra: string, nova: string) => chaveOuErro(sb().rpc("vez_recuperar_senha", { p_link: link, p_palavra: palavra, p_nova: nova }));
/** Sem palavra: true = quem já tinha senha e ainda não criou a palavra de recuperação. */
export const vezPrecisaPalavra = async (token: string) => ((await sb().rpc("vez_palavra", { p_token: token })).data as boolean | null) === true;
export const vezCriarPalavra = async (token: string, palavra: string) => { const { error } = await sb().rpc("vez_palavra", { p_token: token, p_palavra: palavra }); if (error) throw new Error(error.message); };
export const vezEntrarSenha = (link: string, senha: string) => chaveOuErro(sb().rpc("vez_entrar_senha", { p_link: link, p_senha: senha }));
export const vezZerarSenha = (pessoaId: string) => sb().rpc("vez_zerar_senha", { p_pessoa: pessoaId });
export const vezSenhas = async (portalId: string) => (((await sb().rpc("vez_senhas", { p_portal: portalId })).data ?? []) as { pessoa_id: string; desde: string }[]);

export const vezAbrir = async (token: string) => ((await sb().rpc("vez_painel", { p_token: token })).data as Painel | null) ?? null;
export const vezEntrar = (token: string) => sb().rpc("vez_entrar", { p_token: token });
export const vezSair = (token: string) => sb().rpc("vez_sair", { p_token: token });
export const vezPassar = (token: string) => sb().rpc("vez_passar", { p_token: token });
export const vezAtender = (token: string) => sb().rpc("vez_atender", { p_token: token });
export const vezEncerrar = (token: string, resultado: "vendeu" | "nao_vendeu", motivo: string, cliente: string, obs: string, indicou: string | null = null) =>
  sb().rpc("vez_encerrar", { p_token: token, p_resultado: resultado, p_motivo: motivo, p_cliente: cliente, p_obs: obs, p_indicou: indicou });

// ───── Pontos (gamificação) e clientes para chamar ─────
export type PontosDaPessoa = {
  saldo: number; acumulado: number; vouchers: number; estrelas: number; estrela_hoje: boolean;
  semana: { atend: number; feitos: number; bonus: boolean };
  destaque: { mes: string; estrelas: number; posicao: number; lider: string; lider_estrelas: number };
  hist: { dia: string; tipo: string; pontos: number; estrelas: number; texto: string }[];
};
/** tipo: pos_venda = comprou (carimbo de conexão, sem oferecer, desde o dia da compra); resgate = cliente inativa da estratégia da semana; aniversario = faz aniversário. */
export type ClienteChamar = { id: string; nome: string; whatsapp: string; resumo: string; comprou: string; mensagem: string; feito: boolean; tipo?: "pos_venda" | "resgate" | "aniversario"; dia?: string | null };
/** Clientes para chamar com prazo: o que falta e quantas chamar hoje para chegar lá. */
export type CotaChamar = { ate: string; faltam: number; feitas_hoje: number; hoje: number };
/** Mensagem da lista de transmissão do post de hoje, já com o nome dela. */
export type MensagemDoDia = { tema: string | null; hora: string | null; mensagem: string };
export type Extras = { pontos: PontosDaPessoa; chamar: ClienteChamar[]; colegas: { id: string; nome: string }[]; cota?: CotaChamar | null; transmissao?: MensagemDoDia[] };
/** A foto da loja para o cabeçalho do link (ou null: a seda bordô). */
export const vezCapa = async (token: string) => ((await sb().rpc("vez_capa", { p_token: token })).data as string | null) ?? null;
export const vezExtras = async (token: string) => ((await sb().rpc("vez_extras", { p_token: token })).data as Extras | null) ?? null;
/** Os outros links da vendedora (missão da semana e Vendas por canal), para o /vez ser o início dela. */
export type Atalhos = { missao: string | null; canais: string | null;
  /** A missão DELA na semana (individual ou a do time): o foco, a meta, o motivo e quanto já mandou. */
  missao_info?: { foco: string; meta: number; motivo: string; indicador: string; individual: boolean; enviadas: number } | null };
export const vezAtalhos = async (token: string) => ((await sb().rpc("vez_atalhos", { p_token: token })).data as Atalhos | null) ?? null;
export const vezChamarMarcar = (token: string, id: string, feito: boolean) => sb().rpc("vez_chamar_marcar", { p_token: token, p_id: id, p_feito: feito });
export const vezCorrigir = (token: string, id: string, resultado: "vendeu" | "nao_vendeu", motivo: string) =>
  sb().rpc("vez_corrigir", { p_token: token, p_id: id, p_resultado: resultado, p_motivo: motivo });
export const vezMissaoMarcar = (token: string, id: string, feito: boolean) => sb().rpc("vez_missao_marcar", { p_token: token, p_id: id, p_feito: feito });

/** O link pessoal da equipe (abre no celular, sem login). */
export const linkDaVez = (origem: string, token: string) => `${origem}${BASE}/vez?t=${token}`;

// ───── Gestão (logada) ─────

export type PessoaVez = { id: string; nome: string; funcao: string | null; loja: string | null; vez_token: string };
export type MissaoGestao = { id: string; dia: string; pessoa_id: string; texto: string; feito: boolean; feito_em: string | null };
export type AtendGestao = Atend & { dia: string; loja: string };

/** loja = null: todas as lojas do portal (portal de uma loja só); com mais de uma loja, a loja em foco. */
export async function buscarVezDoDia(portalId: string, loja: string | null, dia: string) {
  let qf = sb().from("loja_vez_fila").select("pessoa_id, loja, status, chegou_em, ordem_em").eq("portal_id", portalId).eq("dia", dia);
  let qa = sb().from("loja_vez_atend").select("id, pessoa_id, nome, inicio_em, fim_em, resultado, motivo, cliente, obs, fora_da_vez, dia, loja").eq("portal_id", portalId).eq("dia", dia);
  if (loja !== null) { qf = qf.eq("loja", loja); qa = qa.eq("loja", loja); }
  const [f, a, m, e] = await Promise.all([
    qf,
    qa.order("inicio_em"),
    sb().from("loja_missao_dia").select("id, dia, pessoa_id, texto, feito, feito_em").eq("portal_id", portalId).eq("dia", dia).order("created_at"),
    sb().from("loja_equipe").select("id, nome, funcao, loja, vez_token").eq("portal_id", portalId).eq("ativo", true).order("nome"),
  ]);
  return {
    fila: (f.data ?? []) as { pessoa_id: string; loja: string; status: "fila" | "atendendo"; chegou_em: string; ordem_em: string }[],
    atend: (a.data ?? []) as AtendGestao[], missoes: (m.data ?? []) as MissaoGestao[], equipe: (e.data ?? []) as PessoaVez[],
  };
}

export const tirarDaFila = (portalId: string, loja: string, dia: string, pessoaId: string) =>
  sb().from("loja_vez_fila").delete().eq("portal_id", portalId).eq("loja", loja).eq("dia", dia).eq("pessoa_id", pessoaId);
export const atendEditar = (id: string, campos: { resultado: "vendeu" | "nao_vendeu" | null; motivo: string; obs: string }) => sb().from("loja_vez_atend").update(campos).eq("id", id);
export const atendExcluir = (id: string) => sb().from("loja_vez_atend").delete().eq("id", id);
export const missaoAdicionar = (portalId: string, dia: string, pessoas: string[], texto: string) =>
  sb().from("loja_missao_dia").insert(pessoas.map((pessoa_id) => ({ portal_id: portalId, dia, pessoa_id, texto })));
export const missaoExcluir = (id: string) => sb().from("loja_missao_dia").delete().eq("id", id);
// Link novo: o antigo para de funcionar e os celulares conectados saem (ela cria a senha de novo).
export const novoLinkDaPessoa = async (id: string) => {
  const r = await sb().from("loja_equipe").update({ vez_token: crypto.randomUUID() }).eq("id", id);
  if (!r.error) await sb().rpc("vez_zerar_senha", { p_pessoa: id });
  return r;
};

/** Atendimentos de cada vendedora no dia e no mês, só de loja_vez_atend. loja = null: todas as lojas do portal. */
export async function buscarContagemVez(portalId: string, loja: string | null) {
  const dia = hoje();
  let qa = sb().from("loja_vez_atend").select("pessoa_id, dia, resultado, loja").eq("portal_id", portalId).gte("dia", `${dia.slice(0, 7)}-01`).lte("dia", dia);
  if (loja !== null) qa = qa.eq("loja", loja);
  const [a, e] = await Promise.all([qa, sb().from("loja_equipe").select("id, nome, funcao, loja").eq("portal_id", portalId).eq("ativo", true).order("nome")]);
  const pessoas = quemVende(((e.data ?? []) as { id: string; nome: string; funcao: string | null; loja: string | null }[]).filter((p) => loja === null || !p.loja || p.loja === loja));
  return {
    dia, loja: new Map(pessoas.map((p) => [p.id, p.loja ?? ""])),
    linhas: contarPorPessoa((a.data ?? []) as { pessoa_id: string | null; dia: string; resultado: "vendeu" | "nao_vendeu" | null }[], pessoas.map((p) => ({ id: p.id, nome: p.nome.split(" ")[0] })), dia),
  };
}

/** Os atendimentos dos últimos 30 dias (só dia e hora de início), para o fluxo por dia da semana e horário. */
export async function buscarFluxo(portalId: string, loja: string | null, ate: string) {
  const de = new Date(`${ate}T12:00:00Z`); de.setUTCDate(de.getUTCDate() - 29);
  let q = sb().from("loja_vez_atend").select("dia, inicio_em").eq("portal_id", portalId).gte("dia", de.toISOString().slice(0, 10)).lte("dia", ate);
  if (loja !== null) q = q.eq("loja", loja);
  return ((await q).data ?? []) as { dia: string; inicio_em: string }[];
}

export const hojeVez = hoje;

/** Pontos de todas as pessoas do portal (gestora): saldo, estrelas e vouchers a entregar. */
export type ResumoPontos = { pessoa_id: string; saldo: number; acumulado: number; estrelas: number; estrelasMes: number; vouchers: number };
export async function buscarPontos(portalId: string): Promise<ResumoPontos[]> {
  const { data } = await sb().from("loja_pontos").select("pessoa_id, tipo, pontos, estrelas, dia").eq("portal_id", portalId);
  const mesIni = `${hoje().slice(0, 7)}-01`;
  const m = new Map<string, ResumoPontos>();
  for (const l of (data ?? []) as { pessoa_id: string; tipo: string; pontos: number; estrelas: number; dia: string }[]) {
    const r = m.get(l.pessoa_id) ?? { pessoa_id: l.pessoa_id, saldo: 0, acumulado: 0, estrelas: 0, estrelasMes: 0, vouchers: 0 };
    r.saldo += l.pontos; if (l.pontos > 0) r.acumulado += l.pontos; r.estrelas += l.estrelas; if (l.dia >= mesIni) r.estrelasMes += l.estrelas;
    m.set(l.pessoa_id, r);
  }
  return [...m.values()].map((r) => ({ ...r, vouchers: Math.floor(r.saldo / 500) }));
}
/** Entrega um voucher de R$ 500: tira 500 pontos do saldo. */
export const voucherEntregar = (portalId: string, pessoaId: string) =>
  sb().from("loja_pontos").insert({ portal_id: portalId, pessoa_id: pessoaId, dia: hoje(), tipo: "resgate", pontos: -500, ref: crypto.randomUUID(), texto: "Voucher de R$ 500 em compras entregue" });

/** Marca ou desmarca quem cuida do caixa da loja (ganha os pontos de caixa e relatórios da semana). */
export const responsavelCaixa = (pessoaId: string, sim: boolean) => sb().from("loja_equipe").update({ responsavel_caixa: sim }).eq("id", pessoaId);

// ───── Custo da gamificação (gestão) ─────
export type ConfigCusto = { orcamento: number; custo_ponto: number };
export type CustoDoMes = {
  config: ConfigCusto; mes: string; dia: number; diasNoMes: number; emitidos: number; resgatados: number; emAberto: number;
  porTipo: Record<string, number>; pessoas: number; faturamento: number;
};
export async function buscarCustoDoMes(portalId: string): Promise<CustoDoMes> {
  const d = hoje(); const mi = `${d.slice(0, 7)}-01`;
  const [c, p, tudo, cx, e] = await Promise.all([
    sb().from("loja_gamificacao_config").select("orcamento, custo_ponto").eq("portal_id", portalId).maybeSingle(),
    sb().from("loja_pontos").select("tipo, pontos").eq("portal_id", portalId).gte("dia", mi),
    sb().from("loja_pontos").select("pontos").eq("portal_id", portalId),
    sb().from("loja_caixa").select("faturamento").eq("portal_id", portalId).gte("dia", mi),
    sb().from("loja_equipe").select("id").eq("portal_id", portalId).eq("ativo", true).neq("loja", ""),
  ]);
  const config = { orcamento: Number(c.data?.orcamento ?? 1500), custo_ponto: Number(c.data?.custo_ponto ?? 0.3) };
  const linhas = (p.data ?? []) as { tipo: string; pontos: number }[];
  const porTipo: Record<string, number> = {};
  let emitidos = 0, resgatados = 0;
  for (const l of linhas) { if (l.pontos > 0) { emitidos += l.pontos; porTipo[l.tipo] = (porTipo[l.tipo] ?? 0) + l.pontos; } else if (l.tipo === "resgate") resgatados += -l.pontos; }
  const [a, m] = d.split("-").map(Number);
  return {
    config, mes: `${String(m).padStart(2, "0")}/${a}`, dia: Number(d.slice(8)), diasNoMes: new Date(a, m, 0).getDate(), emitidos, resgatados,
    emAberto: ((tudo.data ?? []) as { pontos: number }[]).reduce((s, x) => s + x.pontos, 0), porTipo, pessoas: (e.data ?? []).length,
    faturamento: ((cx.data ?? []) as { faturamento: number }[]).reduce((s, x) => s + Number(x.faturamento), 0),
  };
}
export const salvarConfigCusto = (portalId: string, c: ConfigCusto) =>
  sb().from("loja_gamificacao_config").upsert({ portal_id: portalId, orcamento: c.orcamento, custo_ponto: c.custo_ponto, updated_at: new Date().toISOString() });

// ───── Ranking das lojas da mentoria ─────
export type RankingDaLoja = { posicao: number; pontos: number; lojas: number; elegivel: boolean; meta_pct: number | null; minimo_pct: number; lider: number };
export const vezRankingLojas = async (token: string) => ((await sb().rpc("vez_ranking_lojas", { p_token: token })).data as RankingDaLoja | null) ?? null;

export type LinhaRanking = { portal_id: string; loja: string; pontos: number; meta: number | null; realizado: number; elegivel: boolean };
export async function buscarRankingMentoria(mesISO: string) {
  const [r, p, c] = await Promise.all([
    sb().rpc("ranking_lojas_equipe", { p_mes: mesISO }),
    sb().from("loja_premio_mentora").select("mes, portal_id, pontos, valor, pago, portais(loja)").order("mes", { ascending: false }).limit(12),
    sb().from("gamificacao_mentoria").select("meta_minima_pct, premio").maybeSingle(),
  ]);
  return {
    ranking: ((r.data ?? []) as LinhaRanking[]),
    premios: ((p.data ?? []) as unknown as { mes: string; portal_id: string; pontos: number; valor: number; pago: boolean; portais: { loja: string } | null }[]),
    config: { meta_minima_pct: Number(c.data?.meta_minima_pct ?? 100), premio: Number(c.data?.premio ?? 200) },
  };
}
export const premioMentoraPago = (mes: string, portalId: string, pago: boolean) => sb().from("loja_premio_mentora").update({ pago }).eq("mes", mes).eq("portal_id", portalId);
export const salvarMetaMinimaMentoria = (pct: number) => sb().from("gamificacao_mentoria").update({ meta_minima_pct: pct }).eq("id", true);

// ───── Destaque Absoluto Brasil (estrelas entre todas as lojas do programa) ─────
export type LinhaEstrelas = { pessoa_id: string; portal_id: string; nome: string; loja: string | null; estrelas: number };
export async function buscarDestaqueBrasil(mesISO: string) {
  const [r, p] = await Promise.all([
    sb().rpc("ranking_estrelas_equipe", { p_mes: mesISO }),
    sb().from("destaque_brasil").select("mes, pessoa_id, portal_id, estrelas, valor, pago, loja_equipe(nome, loja)").order("mes", { ascending: false }).limit(12),
  ]);
  return {
    ranking: (r.data ?? []) as LinhaEstrelas[],
    premios: (p.data ?? []) as unknown as { mes: string; pessoa_id: string; portal_id: string; estrelas: number; valor: number; pago: boolean; loja_equipe: { nome: string; loja: string | null } | null }[],
  };
}
export const destaqueBrasilPago = (mes: string, pessoaId: string, pago: boolean) => sb().from("destaque_brasil").update({ pago }).eq("mes", mes).eq("pessoa_id", pessoaId);

/** Gamificação (pontos, estrelas, ranking das lojas, lojinha, desafio do dia): fica oculta no link da vendedora
 *  e no Início até esta data. Para religar antes, é só mudar a data. Pedido da Camilla: não entra em dezembro/2026. */
export const GAMIFICACAO_DESDE = "2027-01-01";
export const gamificacaoLigada = (dia: string) => dia >= GAMIFICACAO_DESDE;
