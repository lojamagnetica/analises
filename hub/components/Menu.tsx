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
export type Grupo = { id: string; rotulo: string; icone: string; itens: Item[] };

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
  opcoes: { extras?: string[]; areaCampanhas?: boolean; vendaDiaria?: boolean } = {}): Grupo[] {
  const g: Grupo[] = [];
  const cs = equipe && monta && !aprova;
  // Equipe de duas (Camilla e Claudia, dez/2026): um menu só, na mesma ordem para as duas, sem itens repetidos.
  // O que é só da Camilla (quem aprova) vem marcado; telas parecidas abrem uma pela outra (atalho no topo).
  if (equipe) {
    g.push({
      id: "dia", rotulo: "Meu dia", icone: "target",
      itens: [
        // Meu dia: tem o botão "Ver como a Claudia" e o atalho para a Minha central.
        { href: "/empresa/cs", rotulo: "Meu dia", icone: "target" },
        // Solicitações: todo pedido com tipo, loja, dono e prazo (só decisão é da Camilla).
        { href: "/empresa/solicitacoes", rotulo: "Solicitações", icone: "inbox" },
        { href: "/empresa/combinados", rotulo: "Combinados", icone: "note" },
        ...(aprova ? [{ href: "/equipe/aprovar", rotulo: "Revisar e liberar", icone: "check", soMentora: true }] : []),
        // Trilha de montagem: a Claudia libera por checklist; a Camilla vê depois e pode recolher.
        ...(monta ? [{ href: "/equipe/liberar", rotulo: "Liberar (montagem)", icone: "check" }] : []),
        ...(aprova ? [{ href: "/equipe/liberado", rotulo: "Liberado pela Claudia", icone: "refresh", soMentora: true }] : []),
        { href: "/equipe/agenda", rotulo: "Agenda", icone: "cal" },
      ],
    });
    g.push({
      id: "lojas", rotulo: "Lojas", icone: "relacionamento",
      itens: [
        // Minhas lojas abre a ficha de cada loja; os Contatos levam às Conversas da equipe.
        { href: "/equipe/lojas", rotulo: "Minhas lojas", icone: "users" },
        { href: "/equipe/contatos", rotulo: "Conversas e contatos", icone: "chat" },
        { href: "/empresa/historias", rotulo: "Histórias das lojas", icone: "book" },
        { href: "/equipe/portais/novo", rotulo: "Novo portal", icone: "plus" },
      ],
    });
    g.push({
      id: "montar", rotulo: "O que montamos para as lojas", icone: "spark",
      itens: [
        ...(cs ? [{ href: "/empresa/minha-central/diagnostico", rotulo: "Preparar diagnóstico", icone: "spark" }] : []),
        // Leituras da semana: o rascunho que o Hub monta toda segunda, a revisão da Claudia e o que falta publicar.
        { href: "/equipe/leituras", rotulo: "Leituras da semana", icone: "chart" },
        { href: "/equipe/em-atualizacao", rotulo: "Selos de atualização", icone: "check" },
        { href: "/equipe/modelos", rotulo: "Modelos de carrossel", icone: "pencil" },
        { href: "/equipe/designs", rotulo: "Designs do Canva", icone: "pencil" },
        { href: "/equipe/modelos", rotulo: "Modelos para revisar", icone: "check" },
        { href: "/equipe/acoes", rotulo: "Ações do Mês", icone: "bolt", soMentora: true },
        { href: "/equipe/programa", rotulo: "Programa Brasil", icone: "gift" },
        { href: "/equipe/gincanas", rotulo: "Gincanas", icone: "gift", soMentora: true },
        { href: "/equipe/biblioteca", rotulo: "Biblioteca", icone: "book" },
        { href: "/equipe/guias", rotulo: "Guias em vídeo", icone: "play" },
      ],
    });
    // Área particular da Camilla: o conteúdo do perfil dela, a marca pessoal e o estúdio (só ela vê).
    if (estudio && aprova) g.push({ id: "minha-area", rotulo: "Minha área", icone: "lock", itens: [{ href: "/empresa/estudio", rotulo: "Meu conteúdo e marca", icone: "spark" }] });
    g.push({
      id: "conteudo-casa", rotulo: "Nosso conteúdo", icone: "insta",
      itens: [
        // Calendário de conteúdos da Claudia: a mesma página do Conteúdo da casa, com o perfil dela.
        ...(aprova ? [{ href: "/empresa/conteudo", rotulo: "Conteúdo da casa", icone: "insta" }]
          : calendario ? [{ href: "/empresa/conteudo", rotulo: "Meu calendário de conteúdos", icone: "cal" }] : []),
        { href: "/empresa/marca", rotulo: "Marca", icone: "tag" },
      ],
    });
    g.push({
      id: "comercial", rotulo: "Comercial", icone: "funnel",
      itens: [
        // Leads e funil tem o atalho para o Painel comercial (renovação e upgrade).
        { href: "/equipe/comercial/leads", rotulo: "Leads e funil", icone: "funnel" },
        { href: "/equipe/comercial/venda", rotulo: "Nova venda", icone: "plus" },
        { href: "/empresa/iscas", rotulo: "Radar das iscas", icone: "search" },
      ],
    });
    g.push({
      id: "empresa", rotulo: "Empresa", icone: "home",
      itens: [
        { href: "/empresa", rotulo: "Painel da empresa", icone: "chart" },
        { href: "/empresa/formacao", rotulo: "Formação 2027.1", icone: "cal" },
        { href: "/empresa/plano-2026", rotulo: "Plano de acompanhamento 2026", icone: "target" },
        { href: "/empresa/financeiro", rotulo: "Financeiro", icone: "calc" },
        // Produtos tem o atalho para os Planos (o que cada plano inclui).
        { href: "/empresa/produtos", rotulo: "Produtos e planos", icone: "box" },
        { href: "/empresa/contratos", rotulo: "Modelos de contrato", icone: "note" },
        { href: "/empresa/acessos", rotulo: "Acessos", icone: "gear" },
        ...(monta ? [{ href: "/empresa/agentes", rotulo: "Agentes", icone: "robot" }] : []),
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
  const portal: Grupo[] = [
    { id: "minha-loja", rotulo: "Minha loja", icone: "folder", itens: [
      it("/personalizacao", "Minha loja", "sliders", "loja", { ponto: persFaltam > 0 }),
      it("/marca", "Marca", "spark", "loja"),
      it("/nossa-historia", "Nossa marca", "book", "marca"),
      it("/guia-marcas", "Guia das marcas", "tag", "marca"),
      it("/mural", "Mural da loja", "target", "loja"),
    ] },
    { id: "estrategia", rotulo: "Estratégia e plano", icone: "map", itens: [
      it("/painel", "Diagnóstico da loja", "chart", "loja"),
      it("/foco", "Contrato de Foco", "target", "loja"),
      ...(consultoria ? [] : [it("/plano", "Plano de ação", "target", "jornada"), it("/ciclo", "Placar dos 90 dias", "target", "jornada")]),
    ] },
    { id: "vendas-frente", rotulo: "Vendas", icone: "bag", itens: [
      // Loja na mão: as Vendas do dia no lugar do Fechamento de caixa (o caixa se soma sozinho).
      ...(vendaDiaria ? lojaNaMao("/gestao/vendas") : [it("/gestao/caixa", "Fechamento de caixa", "calc", "gestao")]),
      it("/gestao/resultado", "Resultado do mês", "target", "gestao"),
      it("/live-shop", "Live Shop", "video", "vendas", { soAtivada: "live" }),
      it("/clientes/experiencia", "Experiência do cliente", "spark", "clientes"),
      it("/envios", "Envios da loja", "folder", "gestao"),
      // Só aparece para a loja com uma medição de Vendas por canal em andamento (o layout esconde nas outras).
      it("/gestao/canais", "Vendas por canal", "chart", "gestao"),
    ] },
    { id: "estoque-frente", rotulo: "Estoque", icone: "box", itens: [
      it("/estoque-compras", "Estoque e compras", "box", "estoque"),
      it("/estoque", "Diagnóstico do estoque", "chart", "loja"),
      it("/estoque#otb", "Guia de compras (OTB)", "calc", "loja"),
      it("/personalizacao/etapa?n=8", "Estoque e relatórios", "folder", "loja"),
      ...(vendaDiaria ? [...lojaNaMao("/gestao/minhas-compras"), ...lojaNaMao("/gestao/estoque-loja")] : []),
    ] },
    { id: "pessoas", rotulo: "Pessoas", icone: "team", itens: [
      it("/time", "Área da equipe", "team", "pessoas"),
      it("/pessoas", "Equipe e vendedoras", "users", "pessoas"),
      it("/mural#escala", "Escala e folgas", "cal", "loja"),
      it("/gestao/vez", "Lista da vez", "users", "gestao"),
      it("/gestao/pontos", "Gamificação do time", "target", "gestao"),
      it("/pessoas/contratacao", "Contratação", "plus", "pessoas", { separador: "Aprofundamento" }),
      it("/pessoas/organograma", "Organograma", "team", "pessoas"),
      it("/pessoas/retorno", "Dar retorno", "chat", "pessoas"),
      it("/pessoas/desenvolvimento", "Desenvolvimento", "target", "pessoas"),
      it("/pessoas/reunioes", "Reuniões prontas", "cal", "pessoas"),
      it("/pessoas/gincanas", "Gincanas", "gift", "pessoas"),
    ] },
    { id: "clientes-frente", rotulo: "Clientes", icone: "heart", itens: [
      it("/clientes", "Carteira de clientes", "users", "clientes"),
      it("/clientes/tipos", "Ações por tipo de cliente", "target", "clientes"),
      it("/clientes/missoes", "Missão da semana", "target", "clientes"),
      it("/clientes/acoes-link", "Ações com link", "bolt", "clientes"),
      it("/clientes/campanhas", "Top 10 campanhas", "bolt", "clientes"),
      it("/clientes/grupo-vip", "Grupo VIP", "star", "clientes", { soAtivada: "vip" }),
      ...(vendaDiaria ? lojaNaMao("/gestao/crediario") : []),
    ] },
    { id: "conteudo-frente", rotulo: "Conteúdo", icone: "insta", itens: [
      it("/conteudo/semana", "Conteúdo da semana", "cal", "conteudo"),
      // Campanhas absorve as Ações do Mês: na loja com a área Campanhas abre as campanhas; nas outras, as Ações do Mês.
      areaCampanhas ? it("/campanhas", "Campanhas", "gift", "vendas") : it("/acoes", "Campanhas", "gift", "vendas"),
      it("/conteudo", "Análise do Instagram", "insta", "conteudo"),
      it("/conteudo/montador", "Modelos e montador de carrossel", "pencil", "conteudo"),
      // Gaveta de posts utilitários (horário, contratação, datas, avisos): fora da pauta e do calendário.
      it("/conteudo/avisos", "Avisos e datas", "note", "conteudo"),
      it("/campanha/calendario", "Calendário de postagens", "cal", "vendas"),
      it("/campanha/planejar", "Planejador de campanha", "bolt", "vendas"),
      it("/conteudo/bio", "Link da Bio", "link", "conteudo"),
      it("/conteudo/desafio", "Desafio Loja Viral", "spark", "conteudo"),
    ] },
  ];
  const fim: Grupo = consultoria
    ? { id: "consultoria", rotulo: "Minha consultoria", icone: "target", itens: [
        it("/consultoria", "Painel da consultoria", "chart", "consultoria"),
        it("/leitura", "Leitura da semana", "chart", "consultoria"),
        it("/recebidos", "O que você recebeu", "folder", "consultoria"),
        it("/reunioes", "Reuniões e resumos", "video", "consultoria"),
        it("/consultoria/planner", "Planner e rotina da gestão", "cal", "consultoria"),
        it("/consultoria/reunioes", "Reuniões de gestão", "users", "consultoria"),
        it("/consultoria/materiais", "Materiais", "folder", "consultoria"),
        it("/cursos", "Curso", "play", "consultoria"),
        it("/guia", "Como usar o Hub", "help", "consultoria"),
        it("/notas", "Notas", "note", "consultoria"),
        it("/contrato", "Contrato e renovação", "note", "consultoria"),
      ] }
    : { id: "jornada", rotulo: "Minha mentoria", icone: "map", itens: [
        it("/leitura", "Leitura da semana", "chart", "jornada"),
        it("/recebidos", "O que você recebeu", "folder", "jornada"),
        it("/reunioes", "Reuniões e resumos", "video", "jornada"),
        it("/cursos", "Curso", "play", "jornada"),
        it("/guia", "Como usar o Hub", "help", "jornada"),
        it("/notas", "Notas", "note", "jornada"),
        it("/contrato", "Contrato e renovação", "note", "jornada"),
      ] };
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
  g.push(fim);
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
  vendas: "Esta parte", clientes: "Clientes", conteudo: "Conteúdo", jornada: "Minha mentoria", consultoria: "Minha consultoria",
};

export function Menu(props: { trancados?: string[]; cursoFechado?: boolean; ocultos?: string[]; equipe: boolean; temPortal: boolean; consultoria: boolean; persFaltam: number; trava?: (href: string) => boolean; nome: string; email: string; foto: string | null; estudio?: boolean; soCurso?: boolean; canais?: string[]; aprova?: boolean; monta?: boolean; conversas?: boolean; calendario?: boolean; semComece?: boolean; soEnvio?: boolean; semEquipe?: boolean; apoioConteudo?: string | null; vendaDiaria?: boolean; extras?: string[]; areaCampanhas?: boolean; planoMensal?: boolean }) {
  const caminho = usePathname().replace(/(.)\/$/, "$1");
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
  const lista = grupos(props.equipe, props.temPortal, props.persFaltam, props.consultoria, props.estudio, props.soCurso, props.canais, props.aprova, props.monta, props.conversas, props.calendario,
    { extras: props.extras, areaCampanhas: props.areaCampanhas, vendaDiaria: props.vendaDiaria })
    .map((g) => ({ ...g, itens: g.itens.map((i) => (i.href === "/empresa/cs" && leadsNovos ? { ...i, contador: leadsNovos } : i)) }))
    // A equipe esconde da loja uma área (o id da área) ou uma página só (o endereço dela, ex.: "/gestao/canais").
    .map((g) => ({ ...g, itens: g.itens.filter((i) => !oculto(i, g)) }))
    // Loja sem equipe: sai o que é de time; o Conteúdo mostra quem ajuda.
    .filter((g) => !props.semEquipe || g.id !== "pessoas")
    .map((g) => (props.semEquipe ? { ...g, itens: g.itens.filter((i) => !DE_TIME.test(i.href)) } : g))
    .map((g) => (g.id === "conteudo-frente" && props.apoioConteudo ? { ...g, rotulo: `Conteúdo · ${props.apoioConteudo}` } : g))
    // Onboarding: só onde a loja manda os arquivos e as informações.
    .map((g) => (props.soEnvio ? { ...g, itens: g.itens.filter((i) => i.href.startsWith("/personalizacao") || i.href === "/envios" || LOJA_NA_MAO.includes(i.href)) } : g))
    // Plano Mensal ligado nesta loja: o Plano de ação vira o histórico de 2026 (somente leitura).
    .map((g) => (props.planoMensal ? { ...g, itens: g.itens.map((i) => (i.href === "/plano" ? { ...i, href: "/plano-mensal/historico", rotulo: "Plano 2026 (histórico)" } : i)) } : g))
    .filter((g) => g.itens.length > 0);
  // Cadeado: a área do item (ou do grupo) trancada nesta loja, a etapa da jornada ou o curso fechado.
  const itemTrancado = (i: Item, g: Grupo) => !!props.trancados?.includes(i.area ?? g.id) || !!props.trancados?.includes(i.href.split(/[?#]/)[0]) || !!props.trava?.(i.href.split(/[?#]/)[0]) || (i.href === "/cursos" && !!props.cursoFechado);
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
                <Icone nome="home" /> INÍCIO
              </Link>
              <button className="nav-busca" aria-label="Buscar" onClick={() => setBusca(busca === null ? "" : null)}>
                <Icone nome="search" tamanho={18} />
              </button>
            </div>
          )}

          {/* Frente 1 · Início: o Início e o plano do ano (PLANEJE AQUI). */}
          {props.temPortal && !props.soCurso && !props.soEnvio && props.planoMensal && (
            <div className="nav-linha">
              <Link href="/plano-mensal" className={`nav-item ${ativo("/plano-mensal") ? "ativo" : ""}`}>
                <Icone nome="kanban" /> PLANO MENSAL
              </Link>
            </div>
          )}
          {props.temPortal && !props.soCurso && !props.soEnvio && !props.planoMensal && !props.ocultos?.includes("/planeje") && (
            <div className="nav-linha">
              <Link href="/planeje" className={`nav-item ${ativo("/planeje") ? "ativo" : ""}`}>
                <Icone nome="kanban" /> MEU PLANO 2026
              </Link>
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

          {/* O Planner de gestão diário (no lugar da antiga Bússola do gestor): a rotina de gestão com dia fixo. */}
          {props.temPortal && !props.soCurso && !props.soEnvio && !props.ocultos?.includes("/consultoria/planner") && (
            <div className="nav-linha">
              <Link href="/consultoria/planner" className={`nav-item ${ativo("/consultoria/planner") ? "ativo" : ""}`}>
                <Icone nome="cal" /> PLANNER DE GESTÃO{props.trava?.("/consultoria/planner") ? <Icone nome="lock" className="tranca" /> : null}
              </Link>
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

          {props.temPortal && !props.soCurso && (
            <div className="nav-linha">
              <Link href="/assistente" className={`nav-item ia ${ativo("/assistente") ? "ativo" : ""}`}>
                <Icone nome="chat" /> Fale com a Camilla
              </Link>
            </div>
          )}

          {/* O que está com cadeado (liberado em outra etapa) vai sempre para baixo: as áreas trancadas no fim do menu
              e, dentro de cada área, os itens trancados no fim. Deixa clara a ordem da jornada. */}
          {[...lista.filter((g) => !grupoTrancado(g)), ...lista.filter((g) => grupoTrancado(g))].map((g) => (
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
              <Icone nome="play" /> CURSO{props.cursoFechado ? <Icone nome="lock" className="tranca" /> : null}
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
