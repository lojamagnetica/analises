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

const NA_MAO: Item[] = [
  { href: "/gestao/vendas", rotulo: "Vendas do dia", icone: "bag" },
  { href: "/gestao/crediario", rotulo: "Crediário", icone: "calc" },
  { href: "/gestao/minhas-compras", rotulo: "Compras", icone: "box" },
  { href: "/gestao/estoque-loja", rotulo: "Estoque", icone: "tag" },
];

type Item = { href: string; rotulo: string; icone: string; emBreve?: boolean; ponto?: boolean; soMentora?: boolean };
export type Grupo = { id: string; rotulo: string; icone: string; itens: Item[] };

// Estacionados (17/12/2026): somem do menu e do "Como usar o Hub", mas as páginas e os dados continuam guardados.
// Para reativar, é só tirar daqui (grupo pelo id, página pelo endereço).
export const ESTACIONADOS = ["marca", "/notas", "/empresa/historias", "/empresa/webinar"];
const estacionar = (g: Grupo[]) => g
  .filter((x) => !ESTACIONADOS.includes(x.id))
  .map((x) => ({ ...x, itens: x.itens.filter((i) => !ESTACIONADOS.includes(i.href)) }));

/** O grupo do menu a que a página pertence: o item de endereço mais longo que contém a página. */
export function grupoDaPagina(lista: Grupo[], caminho: string) {
  let melhor: { g: Grupo; n: number } | null = null;
  for (const g of lista) for (const i of g.itens) {
    const h = i.href.split("?")[0];
    if ((caminho === h || caminho.startsWith(h + "/")) && (!melhor || h.length > melhor.n)) melhor = { g, n: h.length };
  }
  return melhor?.g;
}

/** O menu sem os estacionados (o que a pessoa vê). */
export function grupos(...a: Parameters<typeof todosOsGrupos>) {
  return estacionar(todosOsGrupos(...a));
}

/** Todas as áreas, inclusive as estacionadas: serve para manter o cadeado de quem abrir uma página pelo link. */
export function todosOsGrupos(equipe: boolean, temPortal: boolean, persFaltam: number, consultoria: boolean, estudio = false, soCurso = false, canais: string[] = [], aprova = false, monta = aprova, conversas = false, calendario = false): Grupo[] {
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
        ...(aprova ? [{ href: "/equipe/aprovar", rotulo: "Para revisar", icone: "check", soMentora: true }] : []),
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
        { href: "/equipe/modelos", rotulo: "Modelos de carrossel", icone: "pencil" },
        { href: "/equipe/designs", rotulo: "Designs do Canva", icone: "pencil" },
        { href: "/equipe/acoes", rotulo: "Ações do Mês", icone: "bolt", soMentora: true },
        { href: "/equipe/programa", rotulo: "Programa Brasil", icone: "gift" },
        { href: "/equipe/gincanas", rotulo: "Gincanas", icone: "gift", soMentora: true },
        { href: "/equipe/biblioteca", rotulo: "Biblioteca", icone: "book" },
        { href: "/equipe/guias", rotulo: "Guias em vídeo", icone: "play" },
      ],
    });
    g.push({
      id: "conteudo-casa", rotulo: "Nosso conteúdo", icone: "insta",
      itens: [
        // Calendário de conteúdos da Claudia: a mesma página do Conteúdo da casa, com o perfil dela.
        ...(aprova ? [{ href: "/empresa/conteudo", rotulo: "Conteúdo da casa", icone: "insta" }]
          : calendario ? [{ href: "/empresa/conteudo", rotulo: "Meu calendário de conteúdos", icone: "cal" }] : []),
        ...(estudio ? [{ href: "/empresa/estudio", rotulo: "Meu estúdio", icone: "pencil" }] : []),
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
  const consultoriaOuMentoria: Grupo = consultoria
    ? {
        id: "consultoria", rotulo: "Minha consultoria", icone: "target",
        itens: [
          { href: "/consultoria", rotulo: "Painel da consultoria", icone: "chart" },
          { href: "/leitura", rotulo: "Leitura da semana", icone: "chart" },
          { href: "/consultoria/planner", rotulo: "Planner e rotina da gestão", icone: "cal" },
          { href: "/consultoria/reunioes", rotulo: "Reuniões de gestão", icone: "users" },
          { href: "/consultoria/materiais", rotulo: "Materiais", icone: "folder" },
          { href: "/recebidos", rotulo: "O que você recebeu", icone: "folder" },
          { href: "/reunioes", rotulo: "Encontros", icone: "video" },
          { href: "/notas", rotulo: "Notas", icone: "note" },
          { href: "/contrato", rotulo: "Contrato e renovação", icone: "note" },
        ],
      }
    : {
        id: "jornada", rotulo: "Minha mentoria", icone: "map",
        itens: [
          { href: "/plano", rotulo: "Plano de ação", icone: "target" },
          { href: "/ciclo", rotulo: "Placar dos 90 dias", icone: "target" },
          { href: "/leitura", rotulo: "Leitura da semana", icone: "chart" },
          { href: "/reunioes", rotulo: "Reuniões", icone: "video" },
          { href: "/recebidos", rotulo: "O que você recebeu", icone: "folder" },
          { href: "/notas", rotulo: "Notas", icone: "note" },
          { href: "/contrato", rotulo: "Contrato e renovação", icone: "note" },
        ],
      };
  if (consultoria) g.push(consultoriaOuMentoria);
  g.push(
    {
      id: "loja", rotulo: "Minha loja", icone: "folder",
      itens: [
        { href: "/personalizacao", rotulo: "Dados da loja", icone: "sliders", ponto: persFaltam > 0 },
        // O resultado do Diagnóstico: o resumo e a análise de estoque (a do Instagram fica em Conteúdo).
        { href: "/painel", rotulo: "Diagnóstico da loja", icone: "chart" },
        { href: "/estoque", rotulo: "Diagnóstico de estoque", icone: "box" },
        { href: "/personalizacao/etapa?n=8", rotulo: "Estoque e relatórios", icone: "box" },
        { href: "/mural", rotulo: "Mural da loja", icone: "target" },
      ],
    },
    {
      // A marca da loja: entregue com cadeado aberto na semana depois do Diagnóstico.
      id: "marca", rotulo: "Nossa marca", icone: "book",
      itens: [
        { href: "/nossa-historia", rotulo: "Nossa história", icone: "book" },
        { href: "/guia-marcas", rotulo: "Guia das marcas", icone: "tag" },
        { href: "/conteudo/kit", rotulo: "Kit da marca", icone: "spark" },
      ],
    },
    {
      id: "gestao", rotulo: "Gestão estratégica", icone: "calc",
      itens: [
        { href: "/gestao/caixa", rotulo: "Fechamento de caixa", icone: "calc" },
        { href: "/gestao/vez", rotulo: "Lista da vez", icone: "users" },
        { href: "/gestao/pontos", rotulo: "Gamificação do time", icone: "target" },
        { href: "/envios", rotulo: "Envios da loja", icone: "folder" },
        { href: "/gestao/resultado", rotulo: "Resultado do mês", icone: "target" },
        // Só aparece para a loja com uma medição de Vendas por canal em andamento (o layout esconde nas outras).
        { href: "/gestao/canais", rotulo: "Vendas por canal", icone: "chart" },
      ],
    },
    {
      // Área nova: nasce com cadeado em todas as lojas e abre quando estiver pronta.
      id: "estoque", rotulo: "Estoque e compras", icone: "box",
      itens: [{ href: "/estoque-compras", rotulo: "Estoque e compras", icone: "box" }],
    },
    {
      id: "pessoas", rotulo: "Gestão de pessoas", icone: "team",
      itens: [
        { href: "/pessoas/contratacao", rotulo: "Contratação", icone: "plus" },
        { href: "/pessoas", rotulo: "Minha equipe e perfis", icone: "users" },
        { href: "/pessoas/organograma", rotulo: "Organograma", icone: "team" },
        { href: "/pessoas/retorno", rotulo: "Dar retorno", icone: "chat" },
        { href: "/pessoas/reunioes", rotulo: "Reuniões prontas", icone: "cal" },
        { href: "/pessoas/desenvolvimento", rotulo: "Desenvolvimento", icone: "target" },
        { href: "/pessoas/gincanas", rotulo: "Gincanas", icone: "gift" },
      ],
    },
    {
      id: "vendas", rotulo: "Vendas", icone: "funnel",
      itens: [
        { href: "/acoes", rotulo: "Ações do Mês", icone: "bolt" },
        { href: "/planeje", rotulo: "PLANEJE AQUI", icone: "kanban" },
        { href: "/campanha/calendario", rotulo: "Calendário magnético", icone: "cal" },
        { href: "/campanha/planejar", rotulo: "Planejador de campanha", icone: "bolt" },
        { href: "/scripts", rotulo: "Scripts de venda", icone: "chat" },
      ],
    },
    {
      id: "clientes", rotulo: "Carteira ativa", icone: "users",
      itens: [
        { href: "/clientes", rotulo: "Minhas clientes", icone: "users" },
        { href: "/clientes/tipos", rotulo: "Ações por tipo de cliente", icone: "target" },
        { href: "/clientes/missoes", rotulo: "Missão da semana", icone: "target" },
        { href: "/clientes/campanhas", rotulo: "Top 10 campanhas", icone: "bolt" },
        { href: "/clientes/experiencia", rotulo: "Experiência do cliente", icone: "spark" },
      ],
    },
    {
      id: "conteudo", rotulo: "Conteúdo", icone: "insta",
      itens: [
        { href: "/conteudo", rotulo: "Análise do Instagram", icone: "insta" },
        { href: "/conteudo/semana", rotulo: "Programação da semana", icone: "cal" },
        { href: "/conteudo/montador", rotulo: "Montador de carrossel", icone: "pencil" },
        { href: "/conteudo/bio", rotulo: "Link da Bio", icone: "link" },
        { href: "/conteudo/desafio", rotulo: "Desafio Loja Viral", icone: "spark" },
      ],
    },
  );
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
  if (!consultoria) g.push(consultoriaOuMentoria);
  return g;
}

export function Menu(props: { trancados?: string[]; cursoFechado?: boolean; ocultos?: string[]; equipe: boolean; temPortal: boolean; consultoria: boolean; persFaltam: number; trava?: (href: string) => boolean; nome: string; email: string; foto: string | null; estudio?: boolean; soCurso?: boolean; canais?: string[]; aprova?: boolean; monta?: boolean; conversas?: boolean; calendario?: boolean; semComece?: boolean; soEnvio?: boolean; semEquipe?: boolean; apoioConteudo?: string | null; vendaDiaria?: boolean }) {
  const caminho = usePathname().replace(/(.)\/$/, "$1");
  const [aberta, setAberta] = useState(false);
  const [busca, setBusca] = useState<string | null>(null);
  const lista = grupos(props.equipe, props.temPortal, props.persFaltam, props.consultoria, props.estudio, props.soCurso, props.canais, props.aprova, props.monta, props.conversas, props.calendario)
    .filter((g) => !props.ocultos?.includes(g.id))
    // Também dá para esconder uma página só, guardando o endereço dela (ex.: "/gestao/canais").
    .map((g) => ({ ...g, itens: g.itens.filter((i) => !props.ocultos?.includes(i.href)) }))
    // Loja sem equipe: sai o que é de time; o Conteúdo mostra quem ajuda.
    .filter((g) => !props.semEquipe || g.id !== "pessoas")
    .map((g) => (props.semEquipe ? { ...g, itens: g.itens.filter((i) => !DE_TIME.test(i.href)) } : g))
    // Loja na mão: Vendas do dia, Crediário e Compras no topo da Gestão; o caixa se soma sozinho.
    .map((g) => (props.vendaDiaria && g.id === "gestao" ? { ...g, itens: [...NA_MAO, ...g.itens.filter((i) => i.href !== "/gestao/caixa")] } : g))
    .map((g) => (g.id === "conteudo" && props.apoioConteudo ? { ...g, rotulo: `Conteúdo · ${props.apoioConteudo}` } : g))
    // Onboarding: só as áreas onde a loja manda os arquivos e as informações.
    .filter((g) => !props.soEnvio || g.id === "loja" || (props.vendaDiaria && g.id === "gestao"))
    .map((g) => (props.soEnvio ? { ...g, itens: g.itens.filter((i) => i.href.startsWith("/personalizacao") || LOJA_NA_MAO.includes(i.href)) } : g))
    // Área que ficou sem nenhum item (tudo escondido nesta loja) não aparece: grupo vazio só confunde.
    .filter((g) => g.itens.length > 0);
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
                <Icone nome="cal" /> PLANNER DE GESTÃO{props.trava?.("/consultoria/planner") ? " 🔒" : ""}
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
          {[...lista.filter((g) => !props.trancados?.includes(g.id)), ...lista.filter((g) => props.trancados?.includes(g.id))].map((g) => (
            <div key={g.id}>
              <button
                className="nav-item nav-grupo"
                aria-expanded={!!abertos[g.id]}
                onClick={() => setAbertos((a) => ({ ...a, [g.id]: !a[g.id] }))}
              >
                <Icone nome={g.icone} /> {g.rotulo}{props.trancados?.includes(g.id) ? " 🔒" : ""}
                <Icone nome="chevron" className="seta" />
              </button>
              {abertos[g.id] && (
                <div className="nav-sub">
                  {[...g.itens.filter((i) => !props.trava?.(i.href)), ...g.itens.filter((i) => props.trava?.(i.href))].map((i) => (
                    <Link key={i.href} href={i.href} className={ativo(i.href) ? "ativo" : ""}>
                      <Icone nome={i.icone} /> {i.rotulo}
                      {props.trava?.(i.href) ? <span className="em-breve" title="Abre depois da etapa anterior">🔒</span>
                        : i.emBreve ? <span className="em-breve">EM BREVE</span> : null}
                      {i.ponto && <span className="ponto" />}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}

          {(props.temPortal || props.equipe) && !props.soEnvio && (
            <Link href="/cursos" className={`nav-item ${ativo("/cursos") ? "ativo" : ""}`}>
              <Icone nome="play" /> CURSO{props.cursoFechado ? " 🔒" : ""}
            </Link>
          )}

          {props.equipe && !ESTACIONADOS.includes("/empresa/webinar") && (
            <Link href="/empresa/webinar" className={`nav-item ${ativo("/empresa/webinar") ? "ativo" : ""}`}>
              <Icone nome="chart" /> WEBINAR
            </Link>
          )}

          {props.temPortal && !props.soCurso && !props.soEnvio && (
            <Link href="/indique" className={`nav-item ${ativo("/indique") ? "ativo" : ""}`}>
              <Icone nome="gift" /> Indique uma loja 🎁
              {props.trava?.("/indique") && <span className="em-breve" title="Abre depois da etapa anterior">🔒</span>}
            </Link>
          )}

          {props.temPortal && !props.soCurso && (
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
