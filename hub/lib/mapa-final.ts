// Mapa final das áreas da loja (G1, aprovado pela Camilla em 22/12/2026). Contas puras, sem banco (entram em teste).
// Um nome e um lugar para cada área: o menu lateral, os 12 atalhos do Início e as abas de cada área saem daqui.
// Atalho não é área: é o mesmo destino de um item do menu, destacado. Nada existe só no atalho.

/** Porta única de cada relatório do sistema: a área dona do dado (nada de área genérica de envios). */
export const PORTA_DO_RELATORIO: Record<string, { href: string; area: string }> = {
  // Venda: Caixa › Semana e mês
  lista_vendas: { href: "/gestao/semana#relatorios", area: "Caixa" },
  mais_vendidos: { href: "/gestao/semana#relatorios", area: "Caixa" },
  faturamento: { href: "/gestao/semana#relatorios", area: "Caixa" },
  vendas_12m: { href: "/gestao/semana#relatorios", area: "Caixa" },
  vendas_24m: { href: "/gestao/semana#relatorios", area: "Caixa" },
  // Estoque: Estoque e Compras
  estoque_linha: { href: "/estoque-compras/relatorios#relatorios", area: "Estoque e Compras" },
  estoque_marca: { href: "/estoque-compras/relatorios#relatorios", area: "Estoque e Compras" },
  estoque: { href: "/estoque-compras/relatorios#relatorios", area: "Estoque e Compras" },
  // Clientes: Clientes › Crediário e relatórios
  crediario_semana: { href: "/clientes/crediario#relatorios", area: "Clientes" },
  contas_receber: { href: "/clientes/crediario#relatorios", area: "Clientes" },
  receber: { href: "/clientes/crediario#relatorios", area: "Clientes" },
  vendas_cliente: { href: "/clientes/crediario#relatorios", area: "Clientes" },
  clientes: { href: "/clientes/crediario#relatorios", area: "Clientes" },
};
/** As chaves de relatório de cada porta. */
export const RELATORIOS_DA_AREA = {
  caixa: ["lista_vendas", "mais_vendidos", "faturamento", "vendas_12m", "vendas_24m"],
  estoque: ["estoque_linha", "estoque_marca"],
  clientes: ["crediario_semana", "contas_receber", "vendas_cliente", "clientes"],
} as const;
/** Onde se manda um relatório (sem chave conhecida: Caixa › Semana e mês, que lista tudo o que falta com o link certo). */
export const portaDoRelatorio = (chave?: string | null) => PORTA_DO_RELATORIO[chave ?? ""]?.href ?? "/gestao/semana#relatorios";
/** O mesmo pelo texto (título do relatório ou da pendência), para os links antigos. */
export function portaPeloTexto(t: string) {
  const s = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/credi|receber|promiss|cliente/.test(s)) return "/clientes/crediario#relatorios";
  if (/estoque|marca|idade das pecas/.test(s)) return "/estoque-compras/relatorios#relatorios";
  return "/gestao/semana#relatorios";
}

/** Os 12 atalhos da loja, na ordem do mapa (o Desafio entra como 13º só enquanto estiver ativo). */
export const ATALHOS_DA_LOJA = [
  { href: "/gestao/caixa", rotulo: "Caixa", icone: "calc", cor: "var(--green)" },
  { href: "/conteudo/semana", rotulo: "Conteúdo da semana", icone: "cal", cor: "var(--orange)" },
  { href: "/conteudo/montador", rotulo: "Montador de conteúdo", icone: "pencil", cor: "var(--blue)" },
  { href: "/campanhas", rotulo: "Campanha do mês", icone: "gift", cor: "var(--red)" },
  { href: "/clientes", rotulo: "Clientes", icone: "heart", cor: "var(--purple)" },
  { href: "/leitura", rotulo: "Leitura da semana", icone: "chart", cor: "var(--purple)" },
  { href: "/plano-mensal", rotulo: "Plano do mês", icone: "kanban", cor: "var(--green)" },
  { href: "/ciclo", rotulo: "Placar dos 90 dias", icone: "target", cor: "var(--purple)" },
  { href: "/campanha/calendario", rotulo: "Calendário anual de Ações estratégicas", icone: "cal", cor: "var(--orange)" },
  { href: "/reunioes", rotulo: "Reuniões e combinados", icone: "users", cor: "var(--blue)" },
  { href: "/mural", rotulo: "Mural da loja", icone: "target", cor: "var(--red)" },
  { href: "/assistente", rotulo: "Fale com a Camilla", icone: "chat", cor: "var(--orange)" },
] as const;
export const ATALHO_DESAFIO = { href: "/conteudo/desafio", rotulo: "Desafio Loja Viral", icone: "spark", cor: "var(--red)" } as const;

/** O desafio está ativo: ligado pela equipe (menu_extra "desafio") e ainda não terminou, ou já começou e está nos 21 dias. */
export function desafioAtivo(o: { ligado: boolean; inicio?: string | null; hoje: string }) {
  const fim = o.inicio ? new Date(Date.parse(`${o.inicio}T12:00:00Z`) + 20 * 86_400_000).toISOString().slice(0, 10) : null;
  if (o.inicio && fim) return o.hoje <= fim && (o.ligado || o.hoje >= o.inicio);
  return o.ligado;
}

/** Ordem do menu lateral da loja (id do grupo). Início, Comece aqui e Indique ficam fora: são fixos da barra. */
export const ORDEM_DO_MENU = [
  "caixa", "conteudo-semana", "montador", "campanha", "plano", "calendario", "placar", "leitura", "estoque", "clientes",
  "pessoas", "reunioes", "mural", "fale", "desafio", "curso", "consultoria", "config",
] as const;
export const NOME_DO_GRUPO: Record<(typeof ORDEM_DO_MENU)[number], string> = {
  caixa: "Caixa", "conteudo-semana": "Conteúdo da semana", montador: "Montador de conteúdo", campanha: "Campanha do mês",
  plano: "Plano do mês", calendario: "Calendário anual de Ações estratégicas", placar: "Placar dos 90 dias",
  leitura: "Leitura da semana", estoque: "Estoque e Compras", clientes: "Clientes", pessoas: "Área da equipe",
  reunioes: "Reuniões e combinados", mural: "Mural da loja", fale: "Fale com a Camilla", desafio: "Desafio Loja Viral",
  curso: "Club Lojas Magnéticas", consultoria: "Minha consultoria", config: "Configurações do portal",
};

/** O jeito antigo de planejar por conta própria. Na loja em que a equipe já entrega o plano, a campanha e os posts prontos,
 *  estas páginas (e o "Montar a minha semana") saem por portais.menu_oculto; nada é apagado e dá para voltar no Editar portal. */
export const JEITO_ANTIGO = ["/planeje", "/planeje/mes", "/campanha/calendario", "/campanha/planejar", "montar-semana"];
/** Página escondida que ganhou outro lugar: o link antigo leva para lá, nunca para uma tela sem saída. */
const ONDE_FICOU: Record<string, string> = { "/planeje": "/plano-mensal", "/planeje/mes": "/plano-mensal", "/campanha/calendario": "/campanhas", "/campanha/planejar": "/campanhas", "/conteudo/montador": "/conteudo/semana" };
export const ondeFicou = (href: string) => ONDE_FICOU[href.split(/[?#]/)[0]];
