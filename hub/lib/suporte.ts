// Roteiros de suporte: os problemas de acesso que se repetem loja a loja, com o passo a passo para a CS fechar
// sem escalar. Saiu do roteiro? Aí sim escala para a Camilla, com o histórico do que já foi tentado.
// Tirado das conversas da equipe (nov–dez/2026): senha que não cadastra, link que vence, e-mail que não chega,
// tela de erro, acesso só de envios, área com cadeado.

export type PassoRoteiro = { id: string; texto: string; acao?: "acesso" | "ver_como" | "mensagem" };
export type Roteiro = { id: string; titulo: string; sinais: RegExp; passos: PassoRoteiro[]; mensagem?: string };

export const ROTEIROS: Roteiro[] = [
  {
    id: "senha",
    titulo: "Não consegue entrar ou cadastrar a senha",
    sinais: /(senha|n[aã]o (consegue|consigo) entrar|cadastrar a senha|link (vencido|expirado)|e-?mail de confirma)/i,
    passos: [
      { id: "conta", texto: "Abra o acesso da loja (botão abaixo) e confira se a pessoa está na lista, com o e-mail certo." },
      { id: "nova", texto: "Toque em \"Nova senha\" na pessoa. O Hub cria uma senha fixa que não vence e não depende de e-mail.", acao: "acesso" },
      { id: "mandar", texto: "Mande a mensagem pronta no WhatsApp dela (endereço fixo, e-mail e senha) e peça para guardar a mensagem.", acao: "mensagem" },
      { id: "salvar", texto: "Peça para ela entrar e salvar o Hub na tela inicial do celular. Se o celular sugerir outra senha salva, apagar e digitar a nova." },
      { id: "confirmou", texto: "Ela respondeu \"entrei\" (ou o acesso mostra que ela entrou hoje)." },
    ],
  },
  {
    id: "erro_tela",
    titulo: "Erro ao abrir o Hub ou uma tela",
    sinais: /(erro|tela (branca|do unic[oó]rnio)|n[aã]o (abre|carrega)|travou|travando)/i,
    passos: [
      { id: "print", texto: "Peça um print da tela do erro e o caminho que ela tocou (qual botão, qual página)." },
      { id: "endereco", texto: "Confirme que ela abriu pelo endereço novo: hub.ometodolojamagnetica.com.br. Atalho antigo no celular costuma dar erro." },
      { id: "fora", texto: "Tela do unicórnio cor-de-rosa ou o site fora para todo mundo: é instabilidade do servidor. Peça para tentar de novo em 15 minutos, sem gerar senha nova." },
      { id: "ver_como", texto: "Abra a loja como ela (Abrir a loja) e repita o mesmo caminho. Se abrir para você, peça para ela fechar e abrir o app de novo.", acao: "ver_como" },
      { id: "confirmou", texto: "Ela conseguiu abrir." },
    ],
  },
  {
    id: "area",
    titulo: "A loja não vê uma área (Leitura, menu, campo para enviar)",
    sinais: /(n[aã]o (aparece|vejo|v[eê])|sem acesso a|n[aã]o tem acesso|n[aã]o encontrei|modo .*envios|leitura da semana|limitad)/i,
    passos: [
      { id: "tipo", texto: "No acesso da loja, veja o tipo de acesso da pessoa: \"só envios e caixa\" e \"vendedora\" não veem o portal inteiro. A Leitura e o menu ficam fechados para esses acessos.", acao: "acesso" },
      { id: "trocar", texto: "Se ela é a dona ou a gestora, desmarque \"só envios e caixa\" no acesso dela. Se é do administrativo ou vendedora, explique que o acesso dela é só para lançar e enviar." },
      { id: "cadeado", texto: "Área com cadeado abre por etapa (Conteúdo, Nossa marca). Explique que é normal e que abre em breve: liberar antes é decisão da Camilla." },
      { id: "ver_como", texto: "Abra a loja como ela e confira se a área aparece agora.", acao: "ver_como" },
      { id: "confirmou", texto: "Ela já vê o que precisava (ou entendeu por que não vê)." },
    ],
  },
  {
    id: "vendedora",
    titulo: "Criar login de vendedora (só o lançamento do dia)",
    sinais: /(login|acesso).*(vendedora|funcion[aá]ria)|(vendedora|funcion[aá]ria).*(login|acesso)/i,
    passos: [
      { id: "dados", texto: "Peça o nome e o e-mail da vendedora (o link fixo funciona mesmo sem e-mail)." },
      { id: "criar", texto: "No acesso da loja, escolha \"Vendedora: só o lançamento do dia\" e crie.", acao: "acesso" },
      { id: "mandar", texto: "Mande o link fixo ou a mensagem pronta para a dona repassar à vendedora.", acao: "mensagem" },
      { id: "confirmou", texto: "A vendedora entrou e lançou." },
    ],
  },
];

export const roteiro = (id: string | null | undefined) => ROTEIROS.find((r) => r.id === id) ?? null;
/** O roteiro que combina com o texto do pedido (o mais específico primeiro). */
export function roteiroDoTexto(t: string): Roteiro | null {
  return ROTEIROS.find((r) => r.id === "vendedora" && r.sinais.test(t))
    ?? ROTEIROS.find((r) => r.id !== "vendedora" && r.sinais.test(t)) ?? null;
}
