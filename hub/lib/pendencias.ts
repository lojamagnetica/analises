"use client";

// Pendências por cliente: o que falta para o portal ficar completo. As automáticas saem dos dados do Hub e somem
// sozinhas quando o dado entra; a equipe marca o andamento (pedido à loja, recebido, dispensado) e escreve as que faltarem.
import { RELATORIOS } from "@/lib/relatorios";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ETAPAS, chaveSituacao } from "@/lib/conteudo";
import { portaDoRelatorio, portaPeloTexto } from "@/lib/mapa-final";

export type Quem = "Loja" | "Equipe";
export type StatusPend = "pendente" | "solicitado" | "recebido" | "dispensado";
export const STATUS_PEND: { v: StatusPend; rotulo: string }[] = [
  { v: "pendente", rotulo: "Falta pedir" }, { v: "solicitado", rotulo: "Pedido à loja" },
  { v: "recebido", rotulo: "Recebido" }, { v: "dispensado", rotulo: "Não se aplica" },
];
export const classePend = (s: StatusPend) => (s === "recebido" ? "feito" : s === "solicitado" ? "andamento" : s === "dispensado" ? "espera" : "alerta");

export type Pendencia = {
  chave: string; texto: string; detalhe?: string; quem: Quem; manual: boolean;
  /** Onde a loja resolve isso no Hub (caminho da página). */
  onde?: string;
  status: StatusPend; obs: string; por_nome: string | null; updated_at: string | null; id?: string;
};
export type PortalPend = { id: string; loja: string; responsavel: string | null; tipo: string; pendencias: Pendencia[] };

type Linha = { id: string; portal_id: string; chave: string; texto: string | null; quem: Quem; manual: boolean; status: StatusPend; obs: string | null; por_nome: string | null; updated_at: string };

const sb = () => supabaseBrowser();
const conta = (lista: { portal_id: string | null }[] | null) => {
  const m = new Map<string, number>();
  (lista ?? []).forEach((x) => { if (x.portal_id) m.set(x.portal_id, (m.get(x.portal_id) ?? 0) + 1); });
  return m;
};
const vazio = (v: unknown) => v == null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

/** As pendências de todos os portais ativos (ou de um só). */
export async function buscarPendencias(portalId?: string): Promise<PortalPend[]> {
  type Reg = { portal_id: string | null; [k: string]: unknown };
  const de = async (tabela: string, colunas: string, limite = 1000, papel?: string) => {
    let q = sb().from(tabela).select(colunas).limit(limite);
    if (portalId) q = q.eq("portal_id", portalId);
    if (papel) q = q.eq("papel", papel);
    const { data } = await q;
    return { data: (data ?? []) as unknown as Reg[] };
  };
  // Só importa se a loja tem alguma linha: uma por loja, junto do portal. Ler a tabela inteira parava em 1.000 linhas
  // (o limite do banco por consulta) e lojas com clientes apareciam devendo a lista.
  const quemTem = async (tabela: "loja_clientes" | "loja_caixa") => {
    let q = sb().from("portais").select(`id, ${tabela}(portal_id)`).eq("ativo", true).limit(1, { referencedTable: tabela });
    if (portalId) q = q.eq("id", portalId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return new Set(((data ?? []) as unknown as ({ id: string } & Record<string, unknown[] | undefined>)[]).filter((p) => p[tabela]?.length).map((p) => p.id));
  };
  let qp = sb().from("portais").select("id, loja, responsavel, tipo").eq("ativo", true).order("loja");
  // A lista geral só tem as lojas que já estão no acompanhamento da CS; a ficha de uma loja específica abre sempre.
  if (!portalId) qp = qp.eq("cs_acompanha", true);
  if (portalId) qp = qp.eq("id", portalId);
  const [{ data: portais }, { data: pers }, { data: equipe }, comCaixa, comClientes, { data: reunioes }, { data: insta }, { data: diag }, { data: acessos }, { data: salvas }] = await Promise.all([
    qp,
    de("personalizacao", "portal_id, etapa, respostas, concluida", 5000),
    de("loja_equipe", "portal_id, perfil, ativo", 5000),
    quemTem("loja_caixa"),
    quemTem("loja_clientes"),
    de("reunioes", "portal_id"),
    de("loja_analise_perfil", "portal_id"),
    de("loja_diagnostico", "portal_id"),
    de("perfis", "portal_id", 1000, "mentorado"),
    de("portal_pendencias", "*", 5000),
  ]);
  const lista = (portais ?? []) as { id: string; loja: string; responsavel: string | null; tipo: string }[];
  // Os relatórios de todas as lojas numa consulta só (listar o Storage loja por loja deixava a tela minutos em "Carregando…").
  const ids = lista.map((p) => p.id);
  const [{ data: arqs }, { data: drive }, { data: fotosE }, { data: fotosC }] = ids.length ? await Promise.all([
    sb().rpc("relatorios_por_loja", { ids }),
    sb().from("loja_relatorios_drive").select("portal_id").in("portal_id", ids),
    // Porta única: estoque e crediário sobem nos Envios (relatório da semana) e viram foto; a foto conta como recebido.
    sb().from("loja_estoque_foto").select("portal_id").in("portal_id", ids),
    sb().from("loja_crediario_foto").select("portal_id").in("portal_id", ids),
  ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const comFotoE = new Set(((fotosE ?? []) as { portal_id: string }[]).map((x) => x.portal_id));
  const comFotoC = new Set(((fotosC ?? []) as { portal_id: string }[]).map((x) => x.portal_id));
  const relatorios = new Map(lista.map((p) => {
    const data = ((arqs ?? []) as { portal_id: string; nome: string }[]).filter((a) => a.portal_id === p.id).map((a) => ({ id: a.nome, name: a.nome }));
    const count = ((drive ?? []) as { portal_id: string }[]).filter((d) => d.portal_id === p.id).length;
    // Arquivos novos têm o tipo no nome (<data>-<tipo>__arquivo); antigos e os do Drive contam como "já mandou".
    const nomes = data.filter((f) => f.id).map((f) => f.name.replace(/^\d{13}-/, ""));
    const tipos = new Set(nomes.map((n) => n.split("__")[0]));
    const antigos = nomes.some((n) => !RELATORIOS.some((r) => n.startsWith(r.chave + "__")) && !n.startsWith("outros__")) || count > 0;
    return [p.id, { tipos, antigos }] as const;
  }));
  const nReun = conta(reunioes), nInsta = conta(insta), nDiag = conta(diag), nAcesso = conta(acessos);

  return lista.map((p) => {
    const auto: Omit<Pendencia, "status" | "obs" | "por_nome" | "updated_at">[] = [];
    const add = (chave: string, texto: string, quem: Quem, detalhe?: string, onde?: string) => auto.push({ chave, texto, quem, detalhe, onde, manual: false });

    // Dados da loja: cada etapa com campos em branco (quem marcou "ainda não tenho" já respondeu).
    for (const e of ETAPAS) {
      const linha = (pers ?? []).find((x) => x.portal_id === p.id && x.etapa === e.numero);
      const r = (linha?.respostas ?? {}) as Record<string, unknown>;
      // As perguntas novas não cobram de quem já tinha concluído a etapa antes delas existirem.
      const faltam = e.campos.filter((c) => !(c.novo && linha?.concluida) && vazio(r[c.id]) && r[chaveSituacao(c.id)] !== "nao_tenho");
      if (faltam.length) add(`dados_${e.numero}`, `Dados da loja · ${e.titulo}`, "Loja", faltam.map((c) => c.rotulo).join(" · "), `/personalizacao/etapa/?n=${e.numero}`);
    }
    const time = (equipe ?? []).filter((x) => x.portal_id === p.id && x.ativo !== false); // quem saiu da loja não conta
    if (!time.length) add("equipe", "Nomes e funções de quem trabalha na loja", "Loja", undefined, "/personalizacao/etapa/?n=5");
    else if (time.some((x) => !x.perfil)) add("perfis", `Teste de perfil da equipe (${time.filter((x) => !x.perfil).length} de ${time.length} sem responder)`, "Loja", "Mandar o link do teste em Dados da loja · Time de vendas", "/personalizacao/etapa/?n=5");
    const rel = relatorios.get(p.id);
    if (rel && !rel.antigos) {
      // Todo relatório sobe nos Envios da loja (porta única).
      for (const r of RELATORIOS) {
        if (rel.tipos.has(r.chave) || (r.chave === "estoque" && comFotoE.has(p.id)) || (r.chave === "receber" && comFotoC.has(p.id))) continue;
        add(`rel_${r.chave}`, `Relatório do sistema: ${r.titulo}`, "Loja", r.oque, portaDoRelatorio(r.chave));
      }
    }
    if (!comClientes.has(p.id)) add("clientes", "Lista de clientes (nome, WhatsApp e data da última compra)", "Loja", undefined, "/clientes/");
    if (!comCaixa.has(p.id)) add("caixa", "Começar o fechamento de caixa diário no Hub", "Loja", undefined, "/gestao/caixa/");
    if (!nAcesso.get(p.id)) add("acesso", "Criar o acesso da loja e mandar o link de entrada", "Equipe");
    if (!nReun.get(p.id)) add("reunioes", "Registrar as reuniões e gravações no portal", "Equipe");
    if (!nInsta.get(p.id)) add("instagram", "Análise do perfil do Instagram", "Equipe");
    if (!nDiag.get(p.id)) add("diagnostico", "Diagnóstico da loja", "Equipe");

    const minhas = ((salvas ?? []) as unknown as Linha[]).filter((x) => x.portal_id === p.id);
    const comStatus = (a: (typeof auto)[number]): Pendencia => {
      const s = minhas.find((x) => x.chave === a.chave);
      return { ...a, status: s?.status ?? "pendente", obs: s?.obs ?? "", por_nome: s?.por_nome ?? null, updated_at: s?.updated_at ?? null, id: s?.id };
    };
    const manuais: Pendencia[] = minhas.filter((x) => x.manual).map((x) => ({
      chave: x.chave, texto: x.texto ?? "", quem: x.quem, manual: true, onde: ondeResolver(x.texto ?? ""), status: x.status, obs: x.obs ?? "", por_nome: x.por_nome, updated_at: x.updated_at, id: x.id,
    }));
    return { ...p, pendencias: [...auto.map(comStatus), ...manuais] };
  });
}

export async function marcarPendencia(portalId: string, p: Pick<Pendencia, "chave" | "texto" | "quem" | "manual">, mudanca: { status?: StatusPend; obs?: string }, porNome: string) {
  const { error } = await sb().from("portal_pendencias").upsert({
    portal_id: portalId, chave: p.chave, texto: p.texto, quem: p.quem, manual: p.manual, ...mudanca, por_nome: porNome, updated_at: new Date().toISOString(),
  }, { onConflict: "portal_id,chave" });
  if (error) throw new Error(error.message);
}

export async function novaPendencia(portalId: string, texto: string, quem: Quem, porNome: string) {
  const t = texto.trim();
  if (!t) throw new Error("Escreva a pendência.");
  await marcarPendencia(portalId, { chave: `manual_${Date.now()}`, texto: t, quem, manual: true }, { status: "pendente" }, porNome);
}

export const aberta = (p: Pendencia) => p.status === "pendente" || p.status === "solicitado";

/** Para pendência escrita à mão: relatório, estoque e vendas sobem nos Envios da loja (porta única); o resto a loja manda pelo Fale com a Camilla. */
function ondeResolver(texto: string) {
  const t = texto.toLowerCase();
  if (/relat[óo]rio|estoque|vendas|planilha|faturamento|custo|compras/.test(t)) return portaPeloTexto(t);
  if (/equipe|vendedor|time\b|funcion/.test(t)) return "/personalizacao/etapa/?n=5";
  if (/cliente/.test(t)) return "/clientes/";
  return "/assistente/";
}

/** Nome da página do Hub onde a loja resolve a pendência. */
export function nomeDoLugar(onde: string) {
  if (onde.startsWith("/personalizacao/etapa/?n=8")) return "Estoque e relatórios";
  if (onde.startsWith("/envios") || onde.startsWith("/gestao/semana")) return "Caixa › Semana e mês";
  if (onde.startsWith("/estoque-compras")) return "Estoque e Compras";
  if (onde.startsWith("/clientes/crediario")) return "Clientes › Crediário e relatórios";
  if (onde.startsWith("/personalizacao")) return "Dados da loja";
  if (onde.startsWith("/pessoas")) return "Minha equipe e perfis";
  if (onde.startsWith("/clientes")) return "Minhas clientes";
  if (onde.startsWith("/gestao/caixa")) return "Fechamento de caixa";
  return "Fale com a Camilla";
}

/** Mensagem pronta para a loja: o que falta, agrupado pela página do Hub onde ela resolve, com o link de cada página. */
export function mensagemParaLoja(p: PortalPend, site: string) {
  const itens = p.pendencias.filter((x) => x.quem === "Loja" && aberta(x));
  const nome = (p.responsavel ?? "").trim().split(/\s+/)[0];
  const semAcesso = p.pendencias.some((x) => x.chave === "acesso" && aberta(x));
  const grupos = new Map<string, { link: string; linhas: string[] }>();
  for (const x of itens) {
    const onde = x.onde ?? "/assistente/";
    const lugar = nomeDoLugar(onde);
    const link = lugar === "Dados da loja" ? "/personalizacao/" : onde;
    const g = grupos.get(lugar) ?? { link, linhas: [] };
    const texto = x.chave.startsWith("dados_") ? `${x.texto.replace("Dados da loja · ", "")}: ${x.detalhe ?? ""}` : x.texto;
    g.linhas.push(`• ${texto}`);
    grupos.set(lugar, g);
  }
  return [
    `Oi${nome ? `, ${nome}` : ""}! Tudo bem?`,
    "",
    `Estamos finalizando o Hub da ${p.loja}. Para deixar tudo pronto, falta só isto:`,
    ...[...grupos.entries()].flatMap(([lugar, g]) => ["", `*${lugar}*`, ...(semAcesso ? [] : [`${site}${g.link}`]), ...g.linhas]),
    "",
    semAcesso
      ? "Seu acesso ao Hub chega em seguida, num link só seu. Até lá, pode mandar tudo por aqui."
      : "É só abrir o link de cada parte já com o seu acesso ao Hub. Os relatórios do sistema podem subir do jeito que vierem. Qualquer dúvida, é só chamar.",
  ].join("\n");
}
