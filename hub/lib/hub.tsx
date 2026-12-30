"use client";

import { ondeFicou } from "@/lib/mapa-final";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ETAPAS, type Respostas } from "@/lib/conteudo";
import { buscarEntrada, dadosCompletos, marcarDadosEnviados, type Entrada } from "@/lib/entrada";

export const CHAVE_PORTAL = "lm_portal";
export const CHAVE_RESULTADO = "lm_resultado_portal";
export const CHAVE_COMO_LOJA = "lm_como_loja";
export const CHAVE_APRESENTACAO = "lm_apresentacao";

export type Portal = {
  id: string;
  loja: string;
  responsavel: string | null;
  email: string | null;
  whatsapp: string | null;
  aniversario?: string | null;
  tipo: string;
  inicio: string | null;
  /** Quando começa o plano de ação de 90 dias (vazio = o início da loja). */
  plano_inicio?: string | null;
  passo_atual: number;
  /** Grupos do menu que esta loja não vê (consultorias personalizadas). */
  menu_oculto?: string[] | null;
  menu_trancado?: string[] | null;
  /** Páginas que só aparecem quando a equipe ativa nesta loja (ex.: "vip", "live"). */
  menu_extra?: string[] | null;
  /** Área Campanhas (piloto): atalho "Campanhas" no Início e, em cada campanha, os materiais dela. */
  area_campanhas?: boolean | null;
  /** Foto da loja (pasta da loja no bucket "marcas"); sem ela, a seda bordô. */
  foto_capa?: string | null;
  segmento_capa?: string | null; // segmento principal: o da foto oficial do topo (feminino, moda_intima, masculino, infantil, calcados, acessorios)
  segmentos?: string[] | null; // todos os segmentos da loja (multimarca), o principal primeiro (segmentosDaLoja em lib/capa.ts)
  /** Ajustes de ordem por loja. "inicio-atalhos-topo": no Início, os atalhos vêm logo depois do "Hoje na campanha". */
  menu_ordem?: string[] | null;
  /** Atalhos do Início que a equipe marcou como novidade (endereço → desde quando). Ficam laranja até a loja abrir. */
  atalhos_novos?: Record<string, string> | null;
  /** A loja só vê o conteúdo até esta data (campanha aberta semana a semana). */
  conteudo_ate?: string | null;
  /** Código do link do formulário da rotina de gestão (sem login). */
  rotina_token?: string | null;
  plano_titulos?: Record<string, string> | null;
  /** Meses do Plano de Ação quando foge do padrão (ex.: Start estendido para 5). */
  plano_meses?: number | null;
  /** A dona vende sozinha: sem as áreas de time. */
  sem_equipe?: boolean;
  /** Loja sem relatórios do sistema: o caixa basta para a análise da semana (estoque e crediário não são cobrados). */
  sem_relatorios?: boolean;
  /** Formas de pagamento com particularidades: mostra as Regras do caixa no Fechamento de caixa. */
  regras_caixa?: boolean;
  segmento?: string | null; // "tecidos" adapta os textos da rotina; vazio = loja de roupa
  /** Loja na mão: Vendas do dia, Crediário e Compras no menu. */
  venda_diaria?: boolean;
  /** Listas do registro de venda desta loja (tipos de peça e linhas/marcas). */
  venda_listas?: { tipos?: string[]; linhas?: string[]; rotulo_linha?: string } | null;
  /** Quem ajuda no conteúdo (nomes, mostrados no menu Conteúdo). */
  apoio_conteudo?: string | null;
  /** Conta de teste do perfil "Compradora do Calendário": em "ver como a loja", só o Club com o 04.2 aberto. */
  so_calendario?: boolean;
  /** Tem uma medição de Vendas por canal em andamento (só então a página aparece no menu). */
  medicao_canais?: boolean;
  canais?: string[] | null;
  meet_url: string | null;
  apelidos: string[];
  ativo: boolean;
  /** Lojas dentro do mesmo portal (ex.: feminino e masculino). Vazio = uma loja só. */
  lojas: string[];
};

export type Hub = {
  userId: string;
  nome: string;
  email: string;
  foto: string | null;
  /** Tem o "Meu estúdio" (espaço particular de criação de produtos e roteiros). */
  estudio: boolean;
  /** Perfil próprio no Conteúdo da casa (ex.: "claudia"): o calendário de conteúdos só dela. */
  perfilConteudo: string | null;
  /** Acesso só do caixa: vê só o Fechamento de caixa da loja. */
  soCaixa: boolean;
  /** Acesso de envios travado em uma loja do portal ("" = todas). */
  lojaTravada: string;
  /** Login de vendedora (acesso de envios de uma pessoa do time): só a loja dela, sem boletos, sem corrigir/excluir e sem editar o Mural. */
  vendedora: boolean;
  /** Link gerencial (quem gerencia a loja): Resultado e meta, Fechamento de caixa, Planejamento do mês, Conteúdo, Montador e Fale com a Camilla. */
  gerente: boolean;
  /** Quem tem o acesso só do caixa também abre o Conteúdo (o ADM que faz o conteúdo da loja). */
  veConteudo: boolean;
  /** A equipe vendo como o acesso de envios: "1" só os envios, "c" com o Conteúdo, "v:<loja>" como vendedora da loja, "g" como o link gerencial, "" desligado. */
  comoEnvios: string;
  verComoEnvios: (modo: string) => void;
  /** Pode aprovar e liberar o que vai para a loja (a Camilla). */
  aprova: boolean;
  /** A Camilla vendo o Hub como a CS (Claudia): sem aprovar, só o que foi aprovado. */
  comoCs: boolean;
  /** De quem são os lembretes na tela: a própria pessoa, ou a CS no "Ver como a Claudia". */
  idDaVisao: string;
  /** Quem aprova pode ver como a CS. */
  podeVerComoCs: boolean;
  verComoCs: (sim: boolean) => void;
  /** Monta diagnósticos, gestão, ações e gincanas das lojas (a Camilla e a CS). Liberar continua com quem aprova. */
  monta: boolean;
  /** Entra nas Conversas da equipe: só a Camilla e a CS. */
  conversas: boolean;
  equipe: boolean;
  /** Perfil "Compradora do Calendário" (papel "comprador", sem portal): vê o mapa do Club, abre só o 04.2, os próprios dados e Sair. */
  comprador: boolean;
  portal: Portal | null;
  pers: Map<number, { respostas: Respostas; concluida: boolean }>;
  persFaltam: number;
  /** Onde a loja está na entrada (vídeo, dados da loja, equipe). null sem portal aberto. */
  entrada: Entrada | null;
  recarregar: () => Promise<void>;
  abrirPortal: (id: string | null, destino?: string, comoLoja?: boolean) => void;
  /** Equipe vendo o portal exatamente como a loja vê: sem menus nem botões da equipe. */
  comoLoja: boolean;
  verComoLoja: (sim: boolean) => void;
  /** Vendo como a loja e compartilhando a tela: some o nome da equipe e a faixa escura. */
  apresentacao: boolean;
  modoApresentacao: (sim: boolean) => void;
  /** Sai do "como a loja" e da apresentação sem trocar de página (ex.: abriu um link da empresa). */
  sairComoLoja: () => void;
  /** Portal com mais de uma loja: a loja em foco no portal inteiro ("" = as lojas juntas). */
  lojaFoco: string;
  escolherLoja: (loja: string) => void;
};

const Contexto = createContext<Hub | null>(null);

/** Janela só da loja (o celular dentro da apresentação do onboarding ou uma aba aberta de lá): vê o portal como a loja
 *  sem mexer na escolha das outras abas. Fica no nome da janela, que é só dela e sobrevive à navegação. */
function janelaDaLoja() {
  try {
    const q = new URLSearchParams(window.location.search);
    const pedido = q.get("verComoLoja");
    if (pedido && /^[\w-]{3,64}$/.test(pedido)) window.name = `lm-loja${q.get("demo") === "1" ? "-demo" : ""}:${pedido}`;
    const m = window.name.match(/^lm-loja(?:-demo)?:(.+)$/);
    return m ? m[1] : null;
  } catch { return null; }
}
/** Demonstração da apresentação do onboarding: o portal da loja de verdade, com as etapas abertas e sem salvar nada. */
export function emDemonstracao() {
  try { return janelaDaLoja() !== null && window.name.startsWith("lm-loja-demo:"); } catch { return false; }
}
const CHAVE_COMO_CS = "lm-como-cs";
function lerComoCs() { try { return localStorage.getItem(CHAVE_COMO_CS) === "1"; } catch { return false; } }
export function lerComoLoja() {
  if (janelaDaLoja()) return true;
  try { return localStorage.getItem(CHAVE_COMO_LOJA) === "1"; } catch { return false; }
}
const CHAVE_COMO_ENVIOS = "lm-como-envios";
function lerComoEnvios() {
  try { const v = localStorage.getItem(CHAVE_COMO_ENVIOS); return v === "1" || v === "c" || v === "g" || (v ?? "").startsWith("v:") ? v ?? "" : ""; } catch { return ""; }
}
function gravarComoEnvios(modo: string) {
  try { if (modo) localStorage.setItem(CHAVE_COMO_ENVIOS, modo); else localStorage.removeItem(CHAVE_COMO_ENVIOS); } catch { /* sem armazenamento */ }
}
function gravarComoLoja(sim: boolean) {
  if (!sim) gravarComoEnvios("");
  if (janelaDaLoja()) return;
  try { if (sim) localStorage.setItem(CHAVE_COMO_LOJA, "1"); else localStorage.removeItem(CHAVE_COMO_LOJA); } catch { /* sem armazenamento */ }
}

// Modo apresentação vale só enquanto a janela está aberta: ao reabrir o Hub, a faixa da equipe volta a aparecer.
function lerApresentacao() {
  if (janelaDaLoja()) return true;
  try { return sessionStorage.getItem(CHAVE_APRESENTACAO) === "1"; } catch { return false; }
}
function gravarApresentacao(sim: boolean) {
  try { localStorage.removeItem(CHAVE_APRESENTACAO); if (sim) sessionStorage.setItem(CHAVE_APRESENTACAO, "1"); else sessionStorage.removeItem(CHAVE_APRESENTACAO); } catch { /* sem armazenamento */ }
}

function lerPortalEscolhido() {
  const daJanela = janelaDaLoja();
  if (daJanela) return daJanela;
  try {
    // Link direto da equipe para um portal: ?portal=<id> abre aquele portal e fica escolhido.
    const daUrl = new URLSearchParams(window.location.search).get("portal");
    if (daUrl && /^[0-9a-f-]{36}$/.test(daUrl)) localStorage.setItem(CHAVE_PORTAL, daUrl);
    return localStorage.getItem(CHAVE_PORTAL);
  } catch { return null; }
}

/** Carrega quem está logado e o portal aberto. Sem sessão, manda para o login. */
export function HubProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [hub, setHub] = useState<Hub | null>(null);
  // Falha ao carregar quem está logado ou o portal: aviso claro com "Tentar de novo", nunca um desvio silencioso
  // para outra página (portal que não carregou não é "sem portal").
  const [falhaCarga, setFalhaCarga] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setFalhaCarga(null);
    try { await comPrazo((async () => {
    const sb = supabaseBrowser();
    const { data: sessao } = await sb.auth.getSession();
    const user = sessao.session?.user;
    if (!user) {
      // O link da aprovação vai pelo WhatsApp: quem estava sem entrar volta para ele depois da senha.
      try { const i = window.location.pathname.indexOf("/campanha/aprovar"); if (i >= 0) localStorage.setItem("lm_depois_login", window.location.pathname.slice(i) + window.location.search); } catch { /* sem armazenamento */ }
      router.replace("/login");
      return;
    }
    const { data: perfil, error: ePerfil } = await sb.from("perfis").select("nome, email, papel, portal_id, foto, estudio, so_caixa, ve_conteudo, aprova, monta, conversas_equipe, loja_padrao, loja_acesso, vendedora, gerente, perfil_conteudo").eq("id", user.id).maybeSingle();
    if (ePerfil) throw new Error(ePerfil.message);
    const equipe = perfil?.papel === "equipe";
    let portalId = equipe ? lerPortalEscolhido() : perfil?.portal_id;
    // Link da aprovação sem ?portal=: a equipe cai na loja daquela campanha, com qualquer portal aberto antes.
    if (equipe && /\/campanha\/aprovar\/?$/.test(window.location.pathname) && !new URLSearchParams(window.location.search).get("portal")) {
      const { data: ap } = await sb.from("campanha_aprovacao").select("campanha_id, portal_id").order("created_at", { ascending: false });
      const id = new URLSearchParams(window.location.search).get("id");
      const certa = id ? ap?.find((x) => x.campanha_id === id) : ap?.find((x) => x.portal_id === portalId) ?? ap?.[0];
      if (certa) { portalId = certa.portal_id as string; try { localStorage.setItem(CHAVE_PORTAL, certa.portal_id as string); } catch { /* sem armazenamento */ } }
    }

    let portal: Portal | null = null;
    const pers = new Map<number, { respostas: Respostas; concluida: boolean }>();
    if (portalId) {
      const [{ data: p, error: ePortal }, { data: linhas }, { count: medicoes }] = await Promise.all([
        sb.from("portais").select("*").eq("id", portalId).maybeSingle(),
        sb.from("personalizacao").select("etapa, respostas, concluida").eq("portal_id", portalId),
        sb.from("loja_canais_medicao").select("id", { count: "exact", head: true }).eq("portal_id", portalId).eq("ativa", true).gte("fim", new Date().toLocaleDateString("sv-SE", { timeZone: "America/Recife" })),
      ]);
      if (ePortal) throw new Error(ePortal.message);
      portal = p ? { ...(p as Portal), medicao_canais: (medicoes ?? 0) > 0 } : null;
      (linhas ?? []).forEach((l) => pers.set(l.etapa, { respostas: l.respostas as Respostas, concluida: l.concluida }));
    }
    if (!equipe) sb.rpc("registrar_acesso").then(() => undefined);
    const persFaltam = portal ? ETAPAS.filter((e) => !pers.get(e.numero)?.concluida).length : 0;
    const comoLojaAgora = equipe && !!portal && lerComoLoja();
    // "Ver como a Claudia": só para quem aprova; vale até sair.
    const comoCsAgora = equipe && !!perfil?.aprova && lerComoCs();
    // Calendário de conteúdos próprio (vem junto com o perfil).
    // "Ver como a Claudia" usa os perfis de conteúdo dela de verdade (ex.: 'claudia,claudiamergulhao').
    const cs = comoCsAgora ? ((await sb.from("perfis").select("id, perfil_conteudo").is("portal_id", null).eq("monta", true).eq("aprova", false).limit(1).maybeSingle()).data as { id?: string; perfil_conteudo?: string | null } | null) : null;
    const perfilConteudo = !equipe ? null : comoCsAgora ? (cs?.perfil_conteudo || "claudia")
      : (perfil as { perfil_conteudo?: string | null } | null)?.perfil_conteudo ?? null;
    const csId = cs?.id;
    const comoEnviosAgora = comoLojaAgora ? lerComoEnvios() : "";
    // Quem comprou só o curso não passa pela entrada da mentoria.
    const entrada = portal && portal.tipo !== "Curso" && !portal.so_calendario ? await buscarEntrada(portal.id, persFaltam === 0, comoLojaAgora, !!portal.sem_equipe) : null;
    // A loja terminou de mandar tudo: começa o prazo do Diagnóstico.
    if (entrada && !equipe && !entrada.dadosEm && dadosCompletos(entrada)) {
      await marcarDadosEnviados();
      entrada.dadosEm = new Date().toISOString();
    }

    // Loja em foco: a escolhida neste aparelho; senão, a loja padrão da pessoa; senão, as lojas juntas.
    const lojasDoPortal = portal?.lojas ?? [];
    let lojaFoco = "";
    // "Ver como vendedora": a equipe vê o acesso travado na loja escolhida.
    const comoVendedora = comoEnviosAgora.startsWith("v:") ? comoEnviosAgora.slice(2) : "";
    const lojaTravada = comoVendedora && lojasDoPortal.includes(comoVendedora) ? comoVendedora
      : !equipe && perfil?.loja_acesso && lojasDoPortal.includes(perfil.loja_acesso) ? perfil.loja_acesso : "";
    if (lojaTravada) lojaFoco = lojaTravada;
    else if (portal && lojasDoPortal.length > 1) {
      let guardada: string | null = null;
      try { guardada = localStorage.getItem(`loja-foco:${portal.id}`); } catch { /* sem armazenamento */ }
      lojaFoco = guardada !== null && (guardada === "" || lojasDoPortal.includes(guardada)) ? guardada
        : !equipe && perfil?.loja_padrao && lojasDoPortal.includes(perfil.loja_padrao) ? perfil.loja_padrao : "";
    }

    setHub({
      userId: user.id,
      lojaFoco,
      lojaTravada,
      escolherLoja: (l) => {
        if (lojaTravada) return;
        try { if (portal) localStorage.setItem(`loja-foco:${portal.id}`, l); } catch { /* sem armazenamento */ }
        setHub((h) => (h ? { ...h, lojaFoco: l } : h));
      },
      nome: perfil?.nome ?? user.email ?? "",
      email: perfil?.email ?? user.email ?? "",
      foto: perfil?.foto ?? null,
      estudio: !!perfil?.estudio,
      perfilConteudo,
      soCaixa: (!equipe && !!perfil?.so_caixa) || !!comoEnviosAgora,
      vendedora: (!equipe && !!perfil?.so_caixa && !!(perfil as { vendedora?: boolean } | null)?.vendedora) || !!comoVendedora,
      gerente: (!equipe && !!perfil?.so_caixa && !!(perfil as { gerente?: boolean } | null)?.gerente) || comoEnviosAgora === "g",
      veConteudo: equipe ? comoEnviosAgora === "c" : !!perfil?.ve_conteudo,
      comoEnvios: comoEnviosAgora,
      verComoEnvios: (modo) => {
        gravarComoEnvios(modo);
        carregar().then(() => router.push(modo === "g" ? "/inicio" : modo ? "/envios" : "/inicio"));
      },
      aprova: equipe && !!perfil?.aprova && !comoCsAgora,
      monta: equipe && (!!perfil?.aprova || !!perfil?.monta),
      conversas: equipe && !!perfil?.conversas_equipe,
      comoCs: comoCsAgora,
      idDaVisao: csId ?? user.id,
      podeVerComoCs: equipe && !!perfil?.aprova,
      verComoCs: (sim) => {
        try { if (sim) localStorage.setItem(CHAVE_COMO_CS, "1"); else localStorage.removeItem(CHAVE_COMO_CS); } catch { /* sem armazenamento */ }
        carregar().then(() => router.push("/empresa/cs"));
      },
      equipe,
      comprador: perfil?.papel === "comprador" && !portalId,
      portal,
      pers,
      persFaltam,
      entrada,
      recarregar: carregar,
      abrirPortal: (id, destino, comoLoja = false) => {
        try { if (id) localStorage.setItem(CHAVE_PORTAL, id); else localStorage.removeItem(CHAVE_PORTAL); } catch { /* sem armazenamento */ }
        gravarComoLoja(!!id && comoLoja);
        carregar().then(() => router.push(destino ?? (id ? "/inicio" : "/empresa")));
      },
      comoLoja: comoLojaAgora,
      apresentacao: comoLojaAgora && lerApresentacao(),
      sairComoLoja: () => {
        gravarComoLoja(false);
        gravarApresentacao(false);
        setHub((h) => (h ? { ...h, comoLoja: false, apresentacao: false } : h));
      },
      modoApresentacao: (sim) => {
        gravarApresentacao(sim);
        setHub((h) => (h ? { ...h, apresentacao: sim } : h));
      },
      verComoLoja: (sim) => {
        gravarComoLoja(sim);
        if (!sim) gravarApresentacao(false);
        // Recarrega para a entrada (vídeo, cadeados) refletir exatamente o que a loja vê.
        carregar().then(() => router.push(sim ? "/inicio" : `/equipe/portal?id=${portal?.id ?? ""}`));
      },
    });
    })(), 30000); } catch (e) { setFalhaCarga((e as Error).message || "falha ao carregar"); }
  }, [router]);

  useEffect(() => {
    carregar();
    const { data } = supabaseBrowser().auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_OUT") router.replace("/login");
    });
    return () => data.subscription.unsubscribe();
  }, [carregar, router]);

  const avisoFalha = falhaCarga && (
    <div className="card card-borda" role="alert" style={{ ["--c" as string]: "var(--red)", margin: 16 }}>
      <h3 style={{ marginTop: 0 }}>Não deu para abrir o Hub agora</h3>
      <p style={{ margin: "0 0 10px" }}>A conexão demorou ou falhou ao buscar os seus dados. Nada foi perdido.</p>
      <div className="linha" style={{ gap: 8 }}>
        <button type="button" className="btn p" onClick={() => carregar()}>Tentar de novo</button>
        <button type="button" className="btn s" onClick={() => location.reload()}>Recarregar a página</button>
      </div>
      <small className="mudo" style={{ display: "block", marginTop: 8 }}>{falhaCarga}</small>
    </div>
  );
  if (!hub) return avisoFalha || <div className="carregando">Carregando…</div>;
  return <Contexto.Provider value={hub}>{avisoFalha}{children}</Contexto.Provider>;
}

export function useHub() {
  const hub = useContext(Contexto);
  // A equipe em "ver como a loja" na conta de teste do Calendário vê exatamente a visão de quem comprou.
  const visao = useMemo(() => (hub?.equipe && hub.comoLoja && hub.portal?.so_calendario ? { ...hub, comprador: true } : hub), [hub]);
  if (!visao) throw new Error("useHub fora do HubProvider");
  return visao;
}

/** Para páginas do portal. A casca do Hub (layout) só mostra essas páginas quando há portal aberto. */
/** Páginas do portal que só quem monta (Camilla e CS) edita: o resto da equipe vê como a loja vê. Liberar é só da Camilla. */
const SO_MENTORA_NO_PORTAL = ["/painel", "/estoque", "/consultoria/planner", "/consultoria/materiais", "/pessoas/organograma", "/planeje/mes",
  "/clientes/campanhas", "/clientes/experiencia", "/clientes/tipos", "/acoes"];
/** Conteúdo (Análise do Instagram e pautas): só a Camilla edita. */
const SO_CAMILLA_NO_PORTAL = ["/conteudo"];

export function usePortal() {
  const hub = useHub() as Hub & { portal: Portal };
  const caminho = (usePathname() ?? "").replace(/\/$/, "");
  const em = (lista: string[]) => lista.some((p) => caminho === p || caminho.startsWith(p + "/"));
  const soMentora = hub.equipe && ((!hub.monta && em(SO_MENTORA_NO_PORTAL)) || (!hub.aprova && em(SO_CAMILLA_NO_PORTAL)));
  return hub.comoLoja || soMentora ? { ...hub, equipe: false } : hub;
}

/**
 * A loja em foco (portais com mais de uma loja), para as páginas que separam por loja.
 * obrigatoria: a página só funciona com uma loja (ex.: mural); com "as lojas juntas", mostra a primeira.
 * Mudar aqui muda o portal inteiro.
 */
export function useLojaFoco(obrigatoria = false): [string, (l: string) => void] {
  const { portal, lojaFoco, escolherLoja } = useHub();
  const lojas = portal?.lojas ?? [];
  if (lojas.length < 2) return [obrigatoria ? (lojas[0] ?? "") : "", () => undefined];
  return [lojaFoco || (obrigatoria ? lojas[0] : ""), escolherLoja];
}

/** A loja marcada no seletor, só quando o bloco é do portal aberto (na visão da equipe, o mesmo bloco mostra outra
 *  loja: lá vale a empresa inteira, nunca a loja marcada de outro portal). */
export function useLojaFocoDe(portalId: string): string {
  const { portal } = useHub();
  const [loja] = useLojaFoco();
  return portal?.id === portalId ? loja : "";
}

/** Para páginas da equipe. A casca do Hub só mostra essas páginas para a equipe. */
export function useEquipe() {
  return useHub();
}

/** Páginas que só fazem sentido com equipe (somem na loja sem equipe). */
/** As páginas que quem tem o acesso só do caixa (o ADM dos envios) pode abrir. */
export const ACESSO_VENDEDORA = ["/meu-dia", "/assistente", "/conta"];
/** O link gerencial: acompanhar resultado e meta, lançar o caixa, planejar o mês, conteúdo e montador, falar com a Camilla. */
// O gerente começa pelo Início da loja (meta, placar, campanha e atalhos), igual ao da loja (MILA, 16/12/2026).
// Gestora (Gerente): controla o fluxo do time na Lista da vez (janeiro/2027, todas as lojas).
export const ACESSO_GERENTE = ["/inicio", "/calendario-2027", "/cursos/calendario", "/gestao/vez", "/ciclo", "/leitura", "/mural", "/campanhas", "/gestao/resultado", "/gestao/caixa", "/planeje", "/campanha", "/conteudo", "/assistente", "/conta"];
export const ACESSO_ENVIOS = ["/envios", "/gestao/caixa", "/mural", "/assistente", "/conta"];

export const DE_TIME = /^\/(pessoas|mural|time|clientes\/missoes)(\/|$)/;

export { JEITO_ANTIGO, ondeFicou } from "@/lib/mapa-final";
/** A página (ou o botão) está escondida para quem está vendo? A equipe continua vendo tudo, menos em "ver como a loja". */
export function useEscondida() {
  const hub = useHub();
  return (href: string) => (!hub.equipe || !!hub.comoLoja) && (hub.portal?.menu_oculto ?? []).includes(href.split(/[?#]/)[0]);
}

/** Para onde mandar quem abriu uma página que não pode ver (null = pode ver). */
export function desvio(caminho: string, hub: Pick<Hub, "equipe" | "portal"> & { soCaixa?: boolean; vendedora?: boolean; gerente?: boolean; veConteudo?: boolean; aprova?: boolean; monta?: boolean; conversas?: boolean; perfilConteudo?: string | null; comprador?: boolean }) {
  // Quem só comprou o programa: qualquer outro endereço volta para o programa.
  if (hub.comprador) return /^\/(cursos\/?$|cursos\/calendario(\/|$)|calendario-2027(\/|$)|conta(\/|$))/.test(caminho) ? null : "/cursos";
  const livre = caminho === "/" || caminho.startsWith("/conta") || caminho.startsWith("/sem-portal");
  // Página escondida da loja (guardada pelo endereço em menu_oculto): a loja não abre nem pelo link.
  if (!hub.equipe && hub.portal && (hub.portal.menu_oculto ?? []).includes(caminho.replace(/(.)\/$/, "$1"))) return ondeFicou(caminho.replace(/(.)\/$/, "$1")) ?? "/inicio";
  // Páginas que só existem na loja em que a equipe ativou (Grupo VIP, Live Shop): nas outras, nem pelo link.
  if (!hub.equipe && hub.portal) {
    const extras = hub.portal.menu_extra ?? [];
    if ((caminho.startsWith("/clientes/grupo-vip") && !extras.includes("vip")) || (caminho.startsWith("/live-shop") && !extras.includes("live"))) return "/inicio";
  }
  // Scripts de venda prontos saíram de todos os portais (não se encaixavam no tom e nos produtos de cada loja).
  if (!hub.equipe && caminho.startsWith("/scripts")) return "/inicio";
  // A Bússola do gestor saiu: quem tiver o link cai no Planner de gestão.
  if (!hub.equipe && caminho.startsWith("/bussola")) return "/consultoria/planner";
  // Loja sem equipe: as páginas de time não abrem nem pelo link.
  if (!hub.equipe && hub.portal?.sem_equipe && DE_TIME.test(caminho)) return "/inicio";
  // Link gerencial: Resultado e meta, Fechamento de caixa, Planejamento do mês, Conteúdo e Montador, Fale com a Camilla.
  if (hub.gerente && !hub.equipe) return ACESSO_GERENTE.some((p) => caminho === p || caminho.startsWith(p + "/")) ? null : "/inicio";
  // Login pessoal de vendedora: só o Meu dia (meta, lista da vez, clientes para chamar) e o Fale com a Camilla.
  if (hub.vendedora && !hub.equipe) return ACESSO_VENDEDORA.some((p) => caminho === p || caminho.startsWith(p + "/")) ? null : "/meu-dia";
  // Acesso só do caixa (o ADM que cuida dos envios): Envios, Fechamento de caixa, mural e Fale com a Camilla. O resto leva aos Envios.
  if (hub.soCaixa && !hub.equipe) return [...ACESSO_ENVIOS, ...(hub.veConteudo ? ["/conteudo"] : [])].some((p) => caminho === p || caminho.startsWith(p + "/")) ? null : "/envios";
  // Quem monta (Camilla e CS): preparar diagnóstico, planos, ações, gincanas e agentes. Liberar fica com a Camilla.
  if (hub.equipe && !hub.monta && ["/equipe/aprovar", "/equipe/liberar", "/equipe/liberado", "/equipe/planos", "/equipe/acoes", "/equipe/acao", "/equipe/gincanas", "/empresa/minha-central/diagnostico", "/empresa/agentes", "/empresa/caixa-do-dia"].some((p) => caminho.startsWith(p))) return "/equipe/central";
  // Conversas da equipe: só a Camilla e a CS.
  if (caminho.startsWith("/equipe/conversas") && !hub.conversas) return hub.equipe ? "/equipe/central" : "/inicio";
  // Só da Camilla: conteúdo (estúdio, conteúdo da casa, análises do Instagram) e a central dela.
  if (hub.equipe && !hub.aprova && caminho.startsWith("/equipe/analise")) return "/equipe/central";
  if (caminho.startsWith("/empresa/minha-central/diagnostico") || caminho.startsWith("/empresa/agentes")) return hub.equipe ? null : "/inicio";
  // Calendário de conteúdos próprio (a Claudia): abre o Conteúdo da casa e os posts, só no perfil dela.
  if (hub.equipe && !hub.aprova && hub.perfilConteudo && /^\/empresa\/conteudo(\/post)?\/?$/.test(caminho)) return null;
  if (caminho.startsWith("/empresa/estudio") || caminho.startsWith("/empresa/conteudo") || caminho.startsWith("/empresa/minha-central")) return hub.equipe && hub.aprova ? null : hub.equipe ? "/equipe/central" : "/inicio";
  if (caminho.startsWith("/equipe") || caminho.startsWith("/empresa")) return hub.equipe ? null : "/inicio";
  // Portal só do curso: tudo que não é o curso leva para a área de membros.
  if (hub.portal?.tipo === "Curso" && !hub.equipe && !livre && !caminho.startsWith("/cursos")) return "/cursos";
  if (livre || hub.portal) return null;
  // Sem portal aberto, a equipe vê o curso como prévia (sem progresso).
  // O programa abre sem portal: a equipe confere e quem não tem acesso vê a página dele (o banco decide o conteúdo).
  if (/^\/(calendario-2027|cursos\/calendario)(\/|$)/.test(caminho)) return null;
  if (hub.equipe && (caminho === "/cursos" || caminho.startsWith("/cursos/fundamento"))) return null;
  return hub.equipe ? "/empresa" : "/sem-portal";
}

/** Carrega dados do Supabase e permite recarregar depois de uma alteração. */
export function useDados<T>(buscar: () => Promise<T>, deps: unknown[]) {
  const [dados, setDados] = useState<T | null>(null);
  const [versao, setVersao] = useState(0);
  // Mudou o filtro (loja, mês, pessoa): os dados antigos saem da tela NA HORA, para a visão anterior (ex.: as duas lojas)
  // nunca aparecer no meio da troca. Recarregar (versao) mantém o que está na tela até chegar o novo.
  const chave = deps.map((d) => { if (d == null) return ""; if (typeof d !== "object") return String(d); try { return JSON.stringify(d); } catch { return "obj"; } }).join("\u0001");
  const [chaveDos, setChaveDos] = useState(chave);
  // Falhou ou demorou demais: vai para a tela de erro da página ("Tentar de novo"), nunca um "Carregando…" sem fim.
  const [falha, setFalha] = useState<Error | null>(null);
  if (chave !== chaveDos) { setChaveDos(chave); setDados(null); setFalha(null); }
  if (falha) throw falha;
  useEffect(() => {
    let vivo = true;
    comPrazo(buscar(), 45000).then((d) => { if (vivo) setDados(d); }, (e) => { if (vivo) setFalha(e instanceof Error ? e : new Error(String(e))); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, versao]);
  return { dados, recarregar: () => setVersao((v) => v + 1) };
}

/** Espera a promessa até o prazo; passou, vira erro (a tela mostra "Tentar de novo"). */
export function comPrazo<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((ok, falhou) => {
    const t = setTimeout(() => falhou(new Error("A página demorou demais para carregar.")), ms);
    p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); falhou(e); });
  });
}

export function Carregando() {
  return <div className="carregando">Carregando…</div>;
}

export function primeiroNome(nome: string) {
  return (nome || "").trim().split(/\s+/)[0] || "";
}
