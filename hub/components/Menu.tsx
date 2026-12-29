"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { Simbolo } from "@/components/Simbolo";
import { NomeHub } from "@/components/NomeHub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { DE_TIME } from "@/lib/hub";
import { LOJA_NA_MAO } from "@/lib/entrada";
import { contarMeusLeadsNovos } from "@/lib/leads-novos";
import { NOME_DO_GRUPO, ORDEM_DO_MENU } from "@/lib/mapa-final";
import { hoje } from "@/lib/formato";
import { useCaminhoDoMenu } from "@/lib/minha-area";

/** O mês que vem (AAAA-MM), no fuso de Recife: o "Planejar o próximo mês" abre nele. */
const mesSeguinte = () => { const [a, m] = hoje().slice(0, 7).split("-").map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`; };

const NA_MAO: Item[] = [
  { href: "/gestao/vendas", rotulo: "Vendas do dia", icone: "bag" },
  { href: "/gestao/crediario", rotulo: "Crediário", icone: "calc" },
  { href: "/gestao/minhas-compras", rotulo: "Compras", icone: "box" },
  { href: "/gestao/estoque-loja", rotulo: "Estoque", icone: "tag" },
];

type Item = { href: string; rotulo: string; icone: string; emBreve?: boolean; ponto?: boolean; contador?: number; soMentora?: boolean;
  /** Área de onde o item vem (cadeado e esconder por loja). */ area?: string;
  /** Linha de título antes do item (ex.: "Aprofundamento"). */ separador?: string;
  /** Só aparece na loja em que a equipe ativou (portais.menu_extra). */ soAtivada?: string };
export type Grupo = { id: string; rotulo: string; icone: string; itens: Item[];
  /** Área do mapa final da loja: o título leva à página da área e os itens são as abas dela. */ area?: boolean };

// Estacionados (17/12/2026): somem do menu e do "Como usar o Hub", mas as páginas e os dados continuam guardados
// (e o cadeado de quem abrir pelo link segue valendo). Para reativar, é só tirar daqui: área, grupo ou endereço.
export const ESTACIONADOS = ["marca", "/notas", "/empresa/historias", "/empresa/webinar"];
export const estacionado = (i: Item, g: Grupo) => ESTACIONADOS.some((o) => o === g.id || o === i.area || o === i.href.split(/[?#]/)[0]);

/** O grupo do menu a que a página pertence: o item de endereço mais longo que contém a página. */
export function grupoDaPagina(lista: Grupo[], caminho: string) {
  let melhor: { g: Grupo; n: number } | null = null;
  for (const g of lista) for (const i of g.itens) {
    const h = i.href.split(/[?#]/)[0];
    if ((caminho === h || caminho.startsWith(h + "/")) && (!melhor || h.length > melhor.n)) melhor = { g, n: h.length };
  }
  return melhor?.g;
}

export function grupos(equipe: boolean, temPortal: boolean, persFaltam: number, consultoria: boolean, estudio = false, soCurso = false, canais: string[] = [], aprova = false, monta = aprova, conversas = false, calendario = false,
  opcoes: { extras?: string[]; areaCampanhas?: boolean; vendaDiaria?: boolean; desafio?: boolean; onboarding?: boolean; planoMensal?: boolean; programa?: boolean } = {}): Grupo[] {
  const g: Grupo[] = [];
  const cs = equipe && monta && !aprova;
  // Equipe de duas (Camilla e Claudia, dez/2026): um menu só, na mesma ordem para as duas, sem itens repetidos.
  // O que é só da Camilla (quem aprova) vem marcado; telas parecidas abrem uma pela outra (atalho no topo).
  if (equipe) {
    // Fusões de 23/12/2026 (Envio 4): cada grupo é uma área com as suas abas no topo das telas (as mesmas do menu).
    g.push({
      id: "dia", rotulo: "Meu dia", icone: "target",
      itens: [
        // Meu dia: lembretes (agrupados), aniversários das clientes, "Ver como a Claudia" e o atalho para a Minha central.
        { href: "/empresa/cs", rotulo: "Meu dia", icone: "target" },
        // Solicitações: todo pedido com tipo, loja, dono e prazo (só decisão é da Camilla).
        { href: "/empresa/solicitacoes", rotulo: "Solicitações", icone: "inbox" },
        { href: "/equipe/agenda", rotulo: "Agenda", icone: "cal" },
        ...(cs ? [{ href: "/empresa/minha-central/diagnostico", rotulo: "Preparar diagnóstico", icone: "spark" }] : []),
        // Combinados: abertos de todas as lojas e os rascunhos para revisar (com o Liberar).
        { href: "/empresa/combinados", rotulo: "Combinados", icone: "note" },
      ],
    });
    g.push({
      id: "liberacoes", rotulo: "Liberações", icone: "check",
      itens: [
        // Uma porta para liberar: o que espera a assinatura da Camilla, a montagem da Claudia (checklist), as Leituras
        // da semana e o histórico (quem liberou e quando, com o Recolher).
        // Revisar e liberar junta tudo por loja (assinatura e montagem). A Claudia vê a mesma lista e segue liberando a montagem na dela.
        ...(aprova || monta ? [{ href: "/equipe/aprovar", rotulo: "Revisar e liberar", icone: "check" }] : []),
        ...(cs ? [{ href: "/equipe/liberar", rotulo: "Montagem da Claudia", icone: "check" }] : []),
        { href: "/equipe/leituras", rotulo: "Leituras da semana", icone: "chart" },
        ...(aprova ? [{ href: "/equipe/liberado", rotulo: "Histórico", icone: "refresh", soMentora: true }] : []),
      ],
    });
    g.push({
      id: "lojas", rotulo: "Lojas", icone: "relacionamento",
      itens: [
        // Lojas: a lista única (com Gestão de Clientes dentro), Registrar contato, Histórias e "+ Nova cliente".
        { href: "/equipe/lojas", rotulo: "Lojas", icone: "users" },
        { href: "/empresa/historias", rotulo: "Histórias das lojas", icone: "book" },
      ],
    });
    g.push({
      id: "montador-gestao", rotulo: "Montador de conteúdo", icone: "pencil",
      itens: [
        // Fila: subir (print ou link do Canva), revisar, não reproduzíveis, devolvidos e carrosséis.
        // Coleções e categorias: nicho, categoria e liberação por coleção.
        // Montador: a mesma tela das lojas, com a barra de ajustar, aprovar e excluir.
        { href: "/equipe/montador", rotulo: "Montador", icone: "pencil" },
        { href: "/equipe/modelos", rotulo: "Fila (subir e revisar)", icone: "check" },
        { href: "/equipe/designs", rotulo: "Coleções e categorias", icone: "folder" },
      ],
    });
    g.push({
      id: "ferramentas", rotulo: "Programas e ferramentas", icone: "gift",
      itens: [
        // A gaveta: nada some do sistema, só sai do caminho do dia a dia.
        { href: "/equipe/em-atualizacao", rotulo: "Selos de atualização", icone: "check" },
        { href: "/equipe/programa", rotulo: "Programa Brasil", icone: "gift" },
        { href: "/equipe/gincanas", rotulo: "Gincanas", icone: "gift", soMentora: true },
        { href: "/equipe/acoes", rotulo: "Ações do Mês", icone: "bolt", soMentora: true },
        { href: "/equipe/biblioteca", rotulo: "Biblioteca", icone: "book" },
        { href: "/equipe/guias", rotulo: "Guias em vídeo", icone: "play" },
      ],
    });
    // Área particular da Camilla: o conteúdo do perfil dela, a marca pessoal e o estúdio (só ela vê).
    if (estudio && aprova) g.push({ id: "minha-area", rotulo: "Minha área", icone: "lock", itens: [{ href: "/empresa/estudio", rotulo: "Meu conteúdo e marca", icone: "spark" }] });
    g.push({
      id: "comercial", rotulo: "Comercial", icone: "funnel",
      itens: [
        // Leads e funil: o comercial do mês no topo e o atalho para o Painel comercial (renovação e upgrade).
        { href: "/equipe/comercial/leads", rotulo: "Leads e funil", icone: "funnel" },
        { href: "/equipe/comercial/venda", rotulo: "Nova venda", icone: "plus" },
        { href: "/empresa/iscas", rotulo: "Radar das iscas", icone: "search" },
      ],
    });
    g.push({
      id: "empresa", rotulo: "Empresa", icone: "home",
      itens: [
        // Entregas = Plano de acompanhamento 2026 (a tela inicial da equipe, no lugar do Painel da empresa).
        { href: "/empresa/plano-2026", rotulo: "Entregas", icone: "target" },
        { href: "/empresa/financeiro", rotulo: "Financeiro", icone: "calc" },
        // Nosso conteúdo veio para a Empresa: Conteúdo da casa (ou o calendário da Claudia) e a Marca.
        ...(aprova ? [{ href: "/empresa/conteudo", rotulo: "Conteúdo da casa", icone: "insta" }]
          : calendario ? [{ href: "/empresa/conteudo", rotulo: "Meu calendário de conteúdos", icone: "cal" }] : []),
        { href: "/empresa/marca", rotulo: "Marca", icone: "tag" },
        { href: "/empresa/formacao", rotulo: "Formação 2027.1", icone: "cal" },
        // Produtos tem o atalho para os Planos (o que cada plano inclui).
        { href: "/empresa/produtos", rotulo: "Produtos e planos", icone: "box" },
        { href: "/empresa/contratos", rotulo: "Modelos de contrato", icone: "note" },
        { href: "/empresa/acessos", rotulo: "Acessos", icone: "gear" },
        ...(monta ? [{ href: "/empresa/agentes", rotulo: "Agentes", icone: "robot" }] : []),
        ...(aprova ? [{ href: "/empresa/custos", rotulo: "Custo das análises", icone: "calc" }] : []),
      ],
    });
  }
  // O que é de montar e liberar para as lojas some do menu de quem não monta.
  if (equipe && !monta) g.forEach((x) => { x.itens = x.itens.filter((i) => !i.soMentora); });
  if (!temPortal || soCurso) return g;
  // Portal da loja pelas 4 frentes do método (estoque, pessoas, clientes, conteúdo), com o rumo por cima (dez/2026).
  // Cada item guarda a "área" de onde veio (loja, marca, gestao, estoque, pessoas, vendas, clientes, conteudo):
  // o cadeado (menu_trancado) e o esconder (menu_oculto) de cada loja continuam valendo por área, mesmo com o item em outro grupo.
  const { extras = [], areaCampanhas = false, vendaDiaria = false } = opcoes;
  const it = (href: string, rotulo: string, icone: string, area: string, mais: Partial<Item> = {}): Item => ({ href, rotulo, icone, area, ...mais });
  const lojaNaMao = (href: string) => NA_MAO.filter((i) => i.href === href).map((i) => ({ ...i, area: "gestao" }));
  // Mapa final das áreas (G1, 22/12/2026): cada grupo é uma área do menu, na ordem do mapa; o 1º item é a página da área
  // e os outros são as abas dela. Área de um item só vira link direto. A "área" do item (cadeado e esconder) não muda.
  const { desafio = false, onboarding = false, planoMensal = true, programa = false } = opcoes;
  const A = (id: (typeof ORDEM_DO_MENU)[number], icone: string, itens: Item[]): Grupo => ({ id, rotulo: NOME_DO_GRUPO[id], icone, itens, area: true });
  const portal: Grupo[] = [
    A("caixa", "calc", [
      // Loja na mão: as Vendas do dia no lugar do Fechamento de caixa (o caixa se soma sozinho).
      ...(vendaDiaria ? lojaNaMao("/gestao/vendas") : [it("/gestao/caixa", "Fechamento de caixa", "calc", "gestao")]),
      it("/gestao/resultado", "Resultado do mês", "target", "gestao"),
      it("/gestao/semana", "Semana e mês", "chart", "gestao"),
      // Só aparece para a loja com uma medição de Vendas por canal em andamento (o layout esconde nas outras).
      it("/gestao/canais", "Vendas por canal", "chart", "gestao"),
    ]),
    A("conteudo-semana", "cal", [
      it("/conteudo/semana", "Conteúdo da semana", "cal", "conteudo"),
      it("/conteudo", "Análise do Instagram", "insta", "conteudo"),
      // Pautas quentes saiu do menu das lojas (pedido da Camilla, 28/12/2026): nunca teve pauta liberada. A equipe continua vendo.
      ...(equipe ? [it("/conteudo/pautas", "Pautas quentes", "spark", "conteudo")] : []),
      it("/conteudo/bio", "Link da Bio", "link", "conteudo"),
    ]),
    A("montador", "pencil", [it("/conteudo/montador", "Montador de conteúdo", "pencil", "conteudo")]),
    A("campanha", "gift", [
      it("/campanhas", "Campanha do mês", "gift", "vendas"),
      it("/clientes/acoes-link", "Ações com link", "bolt", "clientes"),
      it("/live-shop", "Live Shop", "video", "vendas", { soAtivada: "live" }),
    ]),
    A("plano", "kanban", planoMensal ? [
      it("/plano-mensal", "Este mês", "kanban", "jornada"),
      it(`/planeje/mes?m=${mesSeguinte()}`, "Planejar o próximo mês", "cal", "jornada"),
      ...(consultoria ? [] : [it("/plano-mensal/historico", "Plano de ação (histórico)", "target", "jornada")]),
    ] : [it("/planeje", "Plano do mês", "kanban", "jornada")]),
    A("calendario", "cal", [it("/campanha/calendario", "Calendário anual de Ações estratégicas", "cal", "vendas")]),
    A("placar", "target", [
      it("/ciclo", "Placar dos 90 dias", "target", "jornada"),
      it("/painel", "Diagnóstico da loja", "chart", "loja"),
      it("/foco", "Contrato de Foco", "target", "loja"),
    ]),
    A("leitura", "chart", [it("/leitura", "Leitura da semana", "chart", consultoria ? "consultoria" : "jornada")]),
    A("estoque", "box", [
      it("/estoque-compras", "Estoque e Compras", "box", "estoque"),
      it("/estoque", "Diagnóstico do estoque", "chart", "loja"),
      it("/estoque#otb", "Guia de compras (OTB)", "calc", "loja"),
      // A subida do estoque fica aberta mesmo com a área de Estoque com cadeado (área "gestao").
      it("/estoque-compras/relatorios", "Relatórios de estoque", "folder", "gestao"),
      ...(vendaDiaria ? [...lojaNaMao("/gestao/minhas-compras"), ...lojaNaMao("/gestao/estoque-loja")] : []),
    ]),
    A("clientes", "heart", [
      it("/clientes", "Carteira de clientes", "users", "clientes"),
      // A subida do crediário e dos clientes fica aberta mesmo com Clientes com cadeado (área "gestao").
      it("/clientes/crediario", "Crediário e relatórios", "calc", "gestao"),
      ...(vendaDiaria ? lojaNaMao("/gestao/crediario") : []),
      it("/clientes/tipos", "Ações por tipo de cliente", "target", "clientes"),
      it("/clientes/campanhas", "Campanhas de clientes", "bolt", "clientes"),
      it("/clientes/experiencia", "Experiência do cliente", "spark", "clientes"),
      it("/clientes/grupo-vip", "Grupo VIP", "star", "clientes", { soAtivada: "vip" }),
    ]),
    A("pessoas", "team", [
      it("/time", "Área da equipe", "team", "pessoas"),
      it("/pessoas", "Equipe e vendedoras", "users", "pessoas"),
      it("/gestao/vez", "Lista da vez", "users", "gestao"),
      it("/clientes/missoes", "Missão da semana", "target", "pessoas"),
      it("/gestao/pontos", "Gamificação do time", "target", "gestao"),
      it("/mural#escala", "Escala e folgas", "cal", "loja"),
      it("/nossa-historia", "Nossa história", "book", "marca"),
      it("/pessoas/contratacao", "Contratação", "plus", "pessoas", { separador: "Aprofundamento" }),
      it("/pessoas/organograma", "Organograma", "team", "pessoas"),
      it("/pessoas/retorno", "Dar retorno", "chat", "pessoas"),
      it("/pessoas/desenvolvimento", "Desenvolvimento", "target", "pessoas"),
      it("/pessoas/reunioes", "Reuniões prontas", "cal", "pessoas"),
      it("/pessoas/gincanas", "Gincanas", "gift", "pessoas"),
    ]),
    A("reunioes", "users", [
      it("/reunioes", "Reuniões e combinados", "video", consultoria ? "consultoria" : "jornada"),
      ...(consultoria ? [it("/consultoria/reunioes", "Reuniões de gestão", "users", "consultoria")] : []),
      it("/recebidos", "O que você recebeu", "folder", consultoria ? "consultoria" : "jornada"),
      it("/consultoria/planner", "Rotina e cronograma da gestão", "cal", consultoria ? "consultoria" : "jornada"),
      it("/notas", "Notas", "note", consultoria ? "consultoria" : "jornada"),
    ]),
    A("mural", "target", [it("/mural", "Mural da loja", "target", "loja")]),
    A("fale", "chat", [it("/assistente", "Fale com a Camilla", "chat", "fale")]),
    ...(desafio ? [A("desafio", "spark", [it("/conteudo/desafio", "Desafio Loja Viral", "spark", "conteudo")])] : []),
    // O Calendário Estratégico 2027 é o fundamento 04.2, dentro do Club. No onboarding, só ele abre.
    // Com o programa liberado, o Club tem área própria: o estado da Jornada não esconde nem tranca o 04.2.
    ...(onboarding && programa ? [A("curso", "play", [it("/cursos/calendario", "Calendário estratégico", "cal", "curso")])]
      : [A("curso", "play", [it("/cursos", "Club Lojas Magnéticas", "play", programa ? "curso" : consultoria ? "consultoria" : "jornada")])]),
    ...(consultoria ? [A("consultoria", "target", [
      it("/consultoria", "Painel da consultoria", "chart", "consultoria"),
      it("/consultoria/materiais", "Materiais", "folder", "consultoria"),
    ])] : []),
    A("config", "gear", [
      it("/personalizacao", "Dados da loja", "sliders", "loja", { ponto: persFaltam > 0 }),
      it("/conteudo/avisos", "Dados e avisos da loja", "note", "conteudo"),
      // Onboarding: os relatórios do Diagnóstico sobem aqui (depois, cada um mora na área dona do dado).
      ...(onboarding ? [it("/envios", "Relatórios do Diagnóstico", "folder", "gestao")] : []),
      it("/guia", "Como usar o Hub", "help", consultoria ? "consultoria" : "jornada"),
      it("/contrato", "Contrato e renovação", "note", consultoria ? "consultoria" : "jornada"),
    ]),
  ];
  // Configurações do portal fica sempre por último, depois dos canais extras (Varejo, Atacado, Site).
  const config = portal.pop()!;
  g.push(...portal);
  // Canais extras só nas lojas que têm (Equipe › portal): varejo, atacado e site.
  if (canais.includes("varejo")) g.push({
    id: "varejo", rotulo: "Varejo", icone: "bag",
    itens: [
      { href: "/varejo/rotina", rotulo: "Rotina da loja", icone: "check" },
      { href: "/consultoria/planner", rotulo: "Rotina e cronograma da gestão", icone: "cal" },
      { href: "/varejo/treinamentos", rotulo: "Treinamentos de produto e vendas", icone: "play" },
      { href: "/acoes", rotulo: "Ações comerciais", icone: "bolt" },
      { href: "/varejo/fidelizacao", rotulo: "Programa de fidelização", icone: "heart" },
      { href: "/varejo/contatos", rotulo: "Contatos padronizados", icone: "chat" },
    ],
  });
  if (canais.includes("atacado")) g.push({
    id: "atacado", rotulo: "Atacado", icone: "box",
    itens: [
      { href: "/atacado", rotulo: "Painel do atacado", icone: "chart" },
      { href: "/atacado/acoes", rotulo: "Ações sugeridas", icone: "spark" },
      { href: "/atacado/reativacao", rotulo: "Reativação dos parados", icone: "bolt" },
      { href: "/atacado/prospeccao", rotulo: "Prospecção", icone: "funnel" },
      { href: "/atacado/politica", rotulo: "Apresentação e política", icone: "book" },
      { href: "/atacado/vendedoras", rotulo: "Carteira por vendedor", icone: "team" },
      { href: "/atacado/projecao", rotulo: "Projeção por cliente", icone: "target" },
      { href: "/atacado/colecoes", rotulo: "Meta de abertura por coleção", icone: "tag" },
      { href: "/atacado/areas", rotulo: "Áreas para prospecção", icone: "map" },
      { href: "/atacado/carteira", rotulo: "Carteira de lojistas", icone: "users" },
      { href: "/atacado/pracas", rotulo: "Praças", icone: "folder" },
    ],
  });
  if (canais.includes("site")) g.push({
    id: "site", rotulo: "Site", icone: "link",
    itens: [
      { href: "/site", rotulo: "Acompanhamento do resultado", icone: "chart" },
      { href: "/site/prospeccao", rotulo: "Prospecção de clientes", icone: "funnel" },
      { href: "/site/pop", rotulo: "POP de atendimento", icone: "book" },
      { href: "/site/atendimento", rotulo: "Atendimento (casos)", icone: "inbox" },
      { href: "/site/separacao", rotulo: "Separação de pedidos", icone: "box" },
      { href: "/site/pedidos", rotulo: "Status dos pedidos", icone: "send" },
      { href: "/site/carrinhos", rotulo: "Carrinhos abandonados", icone: "bag" },
      { href: "/site/trocas", rotulo: "Trocas e devoluções", icone: "refresh" },
      { href: "/site/recompra", rotulo: "Recompra da base", icone: "chat" },
      { href: "/site/operacao", rotulo: "Operação do site", icone: "check" },
    ],
  });
  g.push(config);
  // Páginas novas (Grupo VIP, Live Shop): só existem no menu da loja em que a equipe ativou (Equipe › portal).
  return g.map((x) => ({ ...x, itens: x.itens.filter((i) => !i.soAtivada || extras.includes(i.soAtivada)) }));
}

/** A área (de cadeado e de esconder) de uma página: a do item do menu, ou a do grupo. */
export function areaDaPagina(lista: Grupo[], caminho: string) {
  let melhor: { area: string; n: number } | null = null;
  for (const g of lista) for (const i of g.itens) {
    const h = i.href.split(/[?#]/)[0];
    if ((caminho === h || caminho.startsWith(h + "/")) && (!melhor || h.length > melhor.n)) melhor = { area: i.area ?? g.id, n: h.length };
  }
  return melhor ? { id: melhor.area, rotulo: NOME_AREA[melhor.area] ?? "Esta área" } : undefined;
}

/** O nome de cada área para o aviso de cadeado. */
export const NOME_AREA: Record<string, string> = {
  loja: "Minha loja", marca: "Nossa marca", gestao: "Esta parte", estoque: "Estoque e compras", pessoas: "Pessoas",
  vendas: "Esta parte", clientes: "Clientes", conteudo: "Conteúdo", fale: "Fale com a Camilla", jornada: "Minha mentoria", consultoria: "Minha consultoria",
};

export type PropsMenu = { trancados?: string[]; cursoFechado?: boolean; ocultos?: string[]; equipe: boolean; temPortal: boolean; consultoria: boolean; persFaltam: number; trava?: (href: string) => boolean; nome: string; email: string; foto: string | null; estudio?: boolean; soCurso?: boolean; canais?: string[]; aprova?: boolean; monta?: boolean; conversas?: boolean; calendario?: boolean; semComece?: boolean; soEnvio?: boolean; semEquipe?: boolean; apoioConteudo?: string | null; vendaDiaria?: boolean; extras?: string[]; areaCampanhas?: boolean; planoMensal?: boolean; desafio?: boolean; programa?: boolean };

/** A lista do menu da loja já filtrada (esconder, sem equipe, onboarding): o menu lateral e as abas das áreas leem daqui. */
export function listaDoMenu(props: PropsMenu, leadsNovos = 0) {
  const oculto = (i: Item, g: Grupo) => estacionado(i, g) || !!props.ocultos?.some((o) => o === g.id || o === i.area || o === i.href || o === i.href.split(/[?#]/)[0]);
  return grupos(props.equipe, props.temPortal, props.persFaltam, props.consultoria, props.estudio, props.soCurso, props.canais, props.aprova, props.monta, props.conversas, props.calendario,
    { extras: props.extras, areaCampanhas: props.areaCampanhas, vendaDiaria: props.vendaDiaria, desafio: props.desafio, onboarding: props.soEnvio, planoMensal: props.planoMensal ?? true, programa: props.programa })
    .map((g) => ({ ...g, itens: g.itens.map((i) => (i.href === "/empresa/cs" && leadsNovos ? { ...i, contador: leadsNovos } : i)) }))
    // A equipe esconde da loja uma área (o id da área) ou uma página só (o endereço dela, ex.: "/gestao/canais").
    .map((g) => ({ ...g, itens: g.itens.filter((i) => !oculto(i, g)) }))
    // Loja sem equipe: sai o que é de time; o Conteúdo mostra quem ajuda.
    .filter((g) => !props.semEquipe || g.id !== "pessoas")
    .map((g) => (props.semEquipe ? { ...g, itens: g.itens.filter((i) => !DE_TIME.test(i.href)) } : g))
    .map((g) => (g.id === "conteudo-frente" && props.apoioConteudo ? { ...g, rotulo: `Conteúdo · ${props.apoioConteudo}` } : g))
    // Onboarding: só onde a loja manda os arquivos e as informações.
    .map((g) => (props.soEnvio ? { ...g, itens: g.itens.filter((i) => i.href.startsWith("/personalizacao") || i.href === "/envios" || i.href === "/assistente" || i.href === "/cursos/calendario" || LOJA_NA_MAO.includes(i.href)) } : g))
    .filter((g) => g.itens.length > 0);
}

export function Menu(props: PropsMenu) {
  const caminho = useCaminhoDoMenu(usePathname().replace(/(.)\/$/, "$1"));
  const [aberta, setAberta] = useState(false);
  const [busca, setBusca] = useState<string | null>(null);
  const oculto = (i: Item, g: Grupo) => estacionado(i, g) || !!props.ocultos?.some((o) => o === g.id || o === i.area || o === i.href || o === i.href.split(/[?#]/)[0]);
  // Leads novos sem primeiro contato: contador no Meu dia (relê a cada minuto e quando um contato é marcado).
  const [leadsNovos, setLeadsNovos] = useState(0);
  useEffect(() => {
    if (!props.equipe) return;
    const ler = () => { contarMeusLeadsNovos().then(setLeadsNovos).catch(() => {}); };
    ler();
    const t = setInterval(ler, 60000);
    window.addEventListener("leads-novos", ler);
    return () => { clearInterval(t); window.removeEventListener("leads-novos", ler); };
  }, [props.equipe]);
  const lista = listaDoMenu(props, leadsNovos);
  // Cadeado: a área do item (ou do grupo) trancada nesta loja, a etapa da jornada ou o curso fechado.
  const itemTrancado = (i: Item, g: Grupo) => !!props.trancados?.includes(i.area ?? g.id) || !!props.trancados?.includes(i.href.split(/[?#]/)[0]) || !!props.trava?.(i.href.split(/[?#]/)[0]) || (i.href === "/cursos" && !!props.cursoFechado && !props.programa);
  // Dentro de cada parte do grupo (antes e depois de um separador), o que tem cadeado vai para o fim da parte.
  const emOrdem = (g: Grupo) => {
    const partes: Item[][] = [];
    g.itens.forEach((i) => { if (i.separador || !partes.length) partes.push([]); partes[partes.length - 1].push(i); });
    return partes.flatMap((pt) => {
      const sep = pt.find((i) => i.separador)?.separador;
      const lista = [...pt.filter((i) => !itemTrancado(i, g)), ...pt.filter((i) => itemTrancado(i, g))];
      return lista.map((i, k) => ({ ...i, separador: k === 0 ? sep : undefined }));
    });
  };
  const grupoTrancado = (g: Grupo) => !!props.trancados?.includes(g.id) || g.itens.every((i) => itemTrancado(i, g));
  const ativo = (href: string) => caminho === href || (!["/equipe", "/empresa", "/pessoas", "/conteudo", "/clientes", "/personalizacao", "/atacado", "/site", "/varejo"].includes(href) && caminho.startsWith(href + "/")) || (href === "/pessoas" && /^\/pessoas\/(pessoa|teste)$/.test(caminho));
  const [abertos, setAbertos] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(lista.map((g) => [g.id, !!props.soEnvio || g.itens.some((i) => ativo(i.href))])),
  );

  useEffect(() => {
    setAberta(false);
    const atual = lista.find((g) => g.itens.some((i) => ativo(i.href)));
    if (atual) setAbertos((a) => ({ ...a, [atual.id]: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caminho]);

  useEffect(() => {
    const abrir = () => setAberta(true);
    window.addEventListener("abrir-menu", abrir);
    return () => window.removeEventListener("abrir-menu", abrir);
  }, []);

  const termo = (busca ?? "").trim().toLowerCase();
  const achados = termo
    ? lista.flatMap((g) => g.itens).filter((i) => i.rotulo.toLowerCase().includes(termo))
    : [];

  return (
    <>
      <div className={`mobile-fundo ${aberta ? "aberto" : ""}`} onClick={() => setAberta(false)} />
      <aside className={`side ${aberta ? "aberta" : ""}`}>
        <div className="side-topo">
          <div className="logo"><Simbolo /></div>
          <div>
            <NomeHub />
          </div>
          <button className="icone-btn" aria-label="Fechar menu" onClick={() => setAberta(false)}>
            <Icone nome="menu" tamanho={18} />
          </button>
        </div>

        <nav className="nav">
          {props.temPortal && !props.soCurso && (
            <div className="nav-linha">
              <Link href="/inicio" className={`nav-item ${ativo("/inicio") ? "ativo" : ""}`}>
                <Icone nome="home" /> Início
              </Link>
              <button className="nav-busca" aria-label="Buscar" onClick={() => setBusca(busca === null ? "" : null)}>
                <Icone nome="search" tamanho={18} />
              </button>
            </div>
          )}


          {busca !== null && (
            <div style={{ margin: "4px 0 10px" }}>
              <input
                autoFocus
                type="text"
                placeholder="Buscar no menu…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                style={{ background: "var(--side-2)", borderColor: "var(--side-3)", color: "var(--side-text)" }}
              />
              {achados.map((i) => (
                <Link key={i.href} href={i.href} className="nav-item" onClick={() => setBusca(null)}>
                  <Icone nome={i.icone} /> {i.rotulo}
                </Link>
              ))}
            </div>
          )}


          {/* Depois que a loja termina a entrada (vídeo, dados da loja e da equipe), o Comece aqui sai da barra para ficar mais objetiva. */}
          {props.temPortal && !props.soCurso && !props.semComece && (
            <div className="nav-linha">
              <Link href="/comece" className={`nav-item ${ativo("/comece") ? "ativo" : ""}`}>
                <Icone nome="play" /> COMECE AQUI
              </Link>
            </div>
          )}


          {/* O que está com cadeado (liberado em outra etapa) vai sempre para baixo: as áreas trancadas no fim do menu
              e, dentro de cada área, os itens trancados no fim. Deixa clara a ordem da jornada. */}
          {[...lista.filter((g) => !grupoTrancado(g) || g.area), ...lista.filter((g) => grupoTrancado(g) && !g.area)].map((g) => g.area ? (
            // Área do mapa final: o nome leva à página da área; com abas, a seta abre as abas embaixo.
            <div key={g.id}>
              <div className="nav-area">
                <Link href={g.itens[0].href} className={`nav-item${g.id === "fale" ? " ia" : ""} ${ativo(g.itens[0].href.split(/[?#]/)[0]) ? "ativo" : g.itens.some((i) => ativo(i.href.split(/[?#]/)[0])) ? "dentro" : ""}`}>
                  <Icone nome={g.icone} /> {g.rotulo}{grupoTrancado(g) ? <Icone nome="lock" className="tranca" /> : null}
                  {g.itens.some((i) => i.ponto) && <span className="ponto" />}
                </Link>
                {g.itens.length > 1 && (
                  <button type="button" className="nav-abrir" aria-label={`Abas de ${g.rotulo}`} aria-expanded={!!abertos[g.id]} onClick={() => setAbertos((a) => ({ ...a, [g.id]: !a[g.id] }))}>
                    <Icone nome="chevron" className="seta" />
                  </button>
                )}
              </div>
              {g.itens.length > 1 && abertos[g.id] && (
                <div className="nav-sub">
                  {emOrdem(g).map((i, n, todos) => (
                    <div key={i.href} style={{ display: "contents" }}>
                      {i.separador && todos.slice(0, n).some((x) => !x.separador) && <small className="nav-separador">{i.separador}</small>}
                      <Link href={i.href} className={ativo(i.href) ? "ativo" : ""}>
                        <Icone nome={i.icone} /> {i.rotulo}
                        {itemTrancado(i, g) ? <span title="Abre em outra etapa" style={{ marginLeft: "auto", display: "inline-flex" }}><Icone nome="lock" className="tranca" /></span> : null}
                        {i.ponto && <span className="ponto" />}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div key={g.id}>
              <button
                className="nav-item nav-grupo"
                aria-expanded={!!abertos[g.id]}
                onClick={() => setAbertos((a) => ({ ...a, [g.id]: !a[g.id] }))}
              >
                <Icone nome={g.icone} /> {g.rotulo}{grupoTrancado(g) ? <Icone nome="lock" className="tranca" /> : null}
                {g.itens.some((i) => i.contador) && !abertos[g.id] ? <span className="contador-nav">{g.itens.reduce((n, i) => n + (i.contador ?? 0), 0)}</span> : null}
                <Icone nome="chevron" className="seta" />
              </button>
              {abertos[g.id] && (
                <div className="nav-sub">
                  {emOrdem(g).map((i, n, todos) => (
                    <div key={i.href} style={{ display: "contents" }}>
                      {i.separador && todos.slice(0, n).some((x) => !x.separador) && <small className="nav-separador">{i.separador}</small>}
                      <Link href={i.href} className={ativo(i.href) ? "ativo" : ""}>
                        <Icone nome={i.icone} /> {i.rotulo}
                        {itemTrancado(i, g) ? <span title="Abre em outra etapa" style={{ marginLeft: "auto", display: "inline-flex" }}><Icone nome="lock" className="tranca" /></span>
                          : i.emBreve ? <span className="em-breve">EM BREVE</span> : null}
                        {i.ponto && <span className="ponto" />}
                        {!!i.contador && <span className="contador-nav" title="Leads novos sem primeiro contato">{i.contador}</span>}
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {(!props.temPortal || props.soCurso) && (props.temPortal || props.equipe) && !props.soEnvio && (
            <Link href="/cursos" className={`nav-item ${ativo("/cursos") ? "ativo" : ""}`}>
              <Icone nome="play" /> Club Lojas Magnéticas{props.cursoFechado ? <Icone nome="lock" className="tranca" /> : null}
            </Link>
          )}

          {props.equipe && !ESTACIONADOS.includes("/empresa/webinar") && (
            <Link href="/empresa/webinar" className={`nav-item ${ativo("/empresa/webinar") ? "ativo" : ""}`}>
              <Icone nome="chart" /> WEBINAR
            </Link>
          )}

          {props.temPortal && !props.soCurso && !props.soEnvio && (
            <Link href="/indique" className={`nav-item ${ativo("/indique") ? "ativo" : ""}`}>
              <Icone nome="gift" /> Indique uma loja
              {props.trava?.("/indique") && <span title="Abre em outra etapa" style={{ marginLeft: "auto", display: "inline-flex" }}><Icone nome="lock" className="tranca" /></span>}
            </Link>
          )}

          {props.temPortal && !props.soCurso && !!props.soEnvio && (
            <Link href="/guia" className={`nav-item ${ativo("/guia") ? "ativo" : ""}`}>
              <Icone nome="help" /> Como usar o Hub
            </Link>
          )}
        </nav>

        <div className="side-pe">
          <div className="pe-pessoa">
            <Link href="/conta#foto" className="avatar" title="Trocar a foto">
              {props.foto
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={props.foto} alt="" />
                : (props.nome || "?").trim().charAt(0).toUpperCase()}
            </Link>
            <div style={{ minWidth: 0 }}>
              <b>Olá, {props.nome.split(" ")[0]}!</b>
              <small>
                {props.email ? <>{props.email} · </> : null}acesso ativo<span className="online" />
              </small>
            </div>
          </div>
          <div className="pe-botoes">
            <Link href="/conta"><Icone nome="pencil" /> Perfil</Link>
            <Link href="/conta#app"><Icone nome="phone" /> App</Link>
            <button type="button" onClick={() => supabaseBrowser().auth.signOut()}>Sair</button>
          </div>
        </div>
      </aside>
    </>
  );
}
