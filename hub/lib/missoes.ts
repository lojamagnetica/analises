"use client";

// Missão da semana de CRM: uma força de venda unificada. Uma missão igual para o time todo (o mesmo foco,
// o mesmo modelo de mensagem e a mesma meta por pessoa). A lista de clientes sai do sistema da loja.
// Cada pessoa conta pelo link dela o que mandou, quem respondeu e quem comprou; a gestora acompanha cada uma.
import { hoje } from "@/lib/formato";
import { semanaDe } from "@/lib/leitura";
import { supabaseBrowser } from "@/lib/supabase/client";

export type Missao = { id: string; portal_id: string; semana: string; /** "" = o portal inteiro; com mais de uma loja, o nome da loja. */ loja: string; foco: string; criterio: string; mensagem: string; meta: number; obs: string; created_at: string;
  /** Missão por vendedora (0331): sem pessoa = a do time. Motivo e número do resultado que a geraram; de onde veio. */
  pessoa_id?: string | null; motivo?: string; indicador?: string; origem?: "gestora" | "leitura" | "sugestao" | string };
export type MissaoPessoa = { id: string; missao_id: string; portal_id: string; pessoa_id: string | null; pessoa_nome: string; token: string; enviadas: number; respostas: number; vendas: number };

export type Foco = { id: string; nome: string; tipo: "Clientes" | "Venda"; criterio: string; mensagem: string };
/** As missões prontas. {nome} = cliente, {consultora} = quem manda, {loja} = loja, {produto} = coleção ou linha. */
export const FOCOS: Foco[] = [
  { id: "resgate", nome: "Resgate", tipo: "Clientes", criterio: "Na sua carteira (no sistema), puxe as clientes que não compram há mais de 60 dias.",
    mensagem: "Oi, {nome}! Aqui é {consultora}, da {loja}. Faz um tempinho que você não passa por aqui e lembrei de você com as novidades. Separei umas peças que combinam com o que você já levou. Já posso te mandar as fotos no tamanho certo? Ou, melhor ainda, se você conseguir vir aqui na loja, vai ser um prazer te receber e você prova com calma." },
  { id: "lancamento", nome: "Lançamento", tipo: "Venda", criterio: "Na sua carteira (no sistema), puxe as clientes que compraram nos últimos 6 meses (as que mais compram primeiro).",
    mensagem: "Oi, {nome}! Aqui é {consultora}, da {loja}. Chegou {produto} e você é uma das primeiras pessoas que eu quero mostrar. Já posso te mandar as fotos no tamanho certo? Ou, melhor ainda, se você conseguir vir aqui na loja, vai ser um prazer te receber e você prova com calma." },
  { id: "linha", nome: "Ação de uma linha", tipo: "Venda", criterio: "Na sua carteira (no sistema), puxe as clientes que já compraram essa linha ou peças parecidas.",
    mensagem: "Oi, {nome}! Aqui é {consultora}, da {loja}. Lembrei de você quando chegaram as novidades de {produto}. Separei algumas que combinam com o que você gosta. Já posso te mandar as fotos no tamanho certo? Ou, melhor ainda, se você conseguir vir aqui na loja, vai ser um prazer te receber e você prova com calma." },
  { id: "vip", nome: "Melhores clientes", tipo: "Clientes", criterio: "Na sua carteira (no sistema), puxe as clientes que mais compraram nos últimos 12 meses.",
    mensagem: "Oi, {nome}! Aqui é {consultora}, da {loja}. Você é muito especial para nós, por isso quero te mostrar as novidades antes de todo mundo. Vou reservar um horário só para você esta semana: fica melhor no começo ou no fim da semana?" },
  { id: "posvenda", nome: "Pós-venda em 24 horas", tipo: "Clientes", criterio: "Toda cliente que você atendeu: mande em até 24 horas depois do atendimento. Sem oferecer nada: é o carimbo de conexão.",
    mensagem: "Oi, {nome}! Aqui é {consultora}, da {loja}. Foi muito bom te atender! 💛 Este é o meu WhatsApp: salva aí, que qualquer coisa que você precisar, um ajuste, uma troca ou uma dica de como usar a peça, é só me chamar." },
  { id: "segunda", nome: "Segunda compra (até 30 dias)", tipo: "Venda", criterio: "Na sua carteira (no sistema), puxe as clientes que compraram há 15 a 30 dias e já receberam o pós-venda.",
    mensagem: "Oi, {nome}! Aqui é {consultora}, da {loja}. Lembrei de você: chegaram peças que combinam com o que você levou. Já posso te mandar as fotos no tamanho certo? Ou, melhor ainda, se você conseguir vir aqui na loja, vai ser um prazer te receber e você prova com calma." },
  // Missão nascida do resultado (conversão bem abaixo da loja): as clientes que ela atendeu e não compraram.
  { id: "retomar", nome: "Retomar quem você atendeu e não comprou", tipo: "Venda", criterio: "As clientes que você atendeu na Lista da vez e não compraram na semana (a lista vem pronta na sua missão).",
    mensagem: "Oi, {nome}! Aqui é {consultora}, da {loja}. Foi muito bom te atender aqui na loja! Fiquei pensando no que você procurava e separei outras opções que combinam com você. Te mando as fotos ou você já consegue vir na loja ver e provar com calma?" },
  { id: "aniversario", nome: "Aniversariantes do mês", tipo: "Clientes", criterio: "Na primeira semana do mês: na sua carteira (no sistema), puxe todas as clientes que fazem aniversário neste mês. São 3 mensagens: o convite agora, só o parabéns no dia (sem falar do presente) e o lembrete faltando 5 dias para o presente expirar.",
    mensagem: "Convite · na primeira semana do mês\nOi, {nome}! Aqui é {consultora}. Este é o mês do seu aniversário, e nós da {loja} preparamos um presente especial para você: durante todo o mês do seu aniversário, você recebe {presente} nas suas compras aqui na loja. Já vamos escolher o seu presente? Será um privilégio te ajudar nessa escolha.\n---\nNo dia do aniversário · só o parabéns (no dia chegam muitas mensagens: não é hora de vender)\nOi, {nome}! Aqui é {consultora}, da {loja}. Feliz aniversário! 🎉 Que o seu novo ano venha leve e cheio de bons dias.\n---\nLembrete · faltando 5 dias para o presente expirar\nOi, {nome}! Aqui é {consultora}, da {loja}. Passando para lembrar: faltam 5 dias para o seu presente de aniversário expirar ({presente} nas suas compras até o fim do mês). Já separo umas peças para você: você consegue vir amanhã ou fica melhor no fim de semana?" },
];

/** O foco que o Hub sugere pelo momento da loja: abaixo do ritmo, as melhores clientes; senão, um por semana do mês. */
export function focoSugerido(abaixo: number | null, dia = hoje()) {
  if (abaixo != null && abaixo > 0.1) return { foco: "vip", porque: `A loja está ${Math.round(abaixo * 100)}% abaixo do ritmo da meta: quem mais compra é quem responde mais rápido.` };
  const semana = Math.min(3, Math.floor((Number(dia.slice(8)) - 1) / 7));
  return [
    { foco: "aniversario", porque: "Primeira semana do mês: o convite para todas as aniversariantes do mês, com o presente que vale o mês inteiro." },
    { foco: "segunda", porque: "Garantir a segunda compra de quem comprou nos últimos 30 dias (o pós-venda de 24 horas já criou a conexão)." },
    { foco: "resgate", porque: "Meio do mês: chamar quem não compra há mais de 60 dias antes de virar cliente perdida." },
    { foco: "resgate", porque: "Fim do mês: resgatar quem sumiu ajuda a fechar a meta." },
  ][semana];
}

export const semanaAtual = () => semanaDe(hoje());

const sb = () => supabaseBrowser();
async function ok<T extends { error: { message: string } | null }>(p: PromiseLike<T>) {
  const r = await p;
  if (r.error) throw new Error(r.error.message);
  return r;
}
export async function buscarMissoes(portalId: string) {
  const [m, p] = await Promise.all([
    sb().from("loja_missoes").select("*").eq("portal_id", portalId).order("semana", { ascending: false }).limit(26),
    sb().from("loja_missao_pessoas").select("*").eq("portal_id", portalId),
  ]);
  return { missoes: (m.data ?? []) as Missao[], pessoas: (p.data ?? []) as MissaoPessoa[] };
}
type CamposMissao = Pick<Missao, "semana" | "loja" | "foco" | "criterio" | "mensagem" | "meta" | "obs"> & Partial<Pick<Missao, "motivo" | "indicador" | "origem">>;
async function salvar(portalId: string, d: CamposMissao, pessoa: string | null, time: { id: string; nome: string }[]) {
  const { semana, loja, ...campos } = d;
  const { data, error } = await sb().rpc("missao_salvar", { p_portal: portalId, p_semana: semana, p_loja: loja ?? "", p_pessoa: pessoa, p_campos: campos, p_time: time });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("A missão não foi gravada: nada mudou no banco.");
  return data as Missao;
}
/** A missão do time: entra quem do time ainda não tem missão nesta semana (quem tem a individual continua nela). */
export const salvarMissao = (portalId: string, d: CamposMissao, time: { id: string; nome: string }[]) => salvar(portalId, d, null, time);
/** A missão de uma vendedora: a linha dela passa para a individual, com o que ela já marcou na semana. */
export const salvarMissaoIndividual = (portalId: string, d: CamposMissao, pessoa: { id: string; nome: string }) => salvar(portalId, d, pessoa.id, [pessoa]);
/** A individual volta para a do time (a contagem da pessoa vai junto) e é excluída. Sem missão do time na semana, avisa. */
export async function voltarAoTime(m: Missao) {
  const { data, error } = await sb().rpc("missao_voltar_ao_time", { p_missao: m.id });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ainda não tem missão do time nesta semana: lance a do time primeiro.");
  await excluirMissao(m.id);
}
export const excluirMissao = (id: string) => ok(sb().from("loja_missoes").delete().eq("id", id));
export const tirarPessoa = (id: string) => ok(sb().from("loja_missao_pessoas").delete().eq("id", id));

/** A missão individual, em particular (nunca no grupo): o motivo em segunda pessoa, a missão e o link dela. */
export function mensagemIndividual(m: Missao, p: MissaoPessoa, link: (token: string) => string) {
  const f = FOCOS.find((x) => x.id === m.foco);
  return [
    `Oi, ${p.pessoa_nome.split(" ")[0]}! A sua missão desta semana:`,
    m.motivo || "", `*${f?.nome ?? m.foco}*`, m.criterio, `Meta: ${m.meta} mensagens até sábado, com o modelo do link.`, m.obs, "",
    `O seu link (marque o que mandou, quem respondeu e quem comprou): ${link(p.token)}`,
  ].filter((x) => x !== undefined && x !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}

/** A mensagem para o grupo do time: a missão do time e o link de cada pessoa dela (a individual vai em particular). */
export function mensagemGrupo(m: Missao, pessoas: MissaoPessoa[], link: (token: string) => string) {
  const f = FOCOS.find((x) => x.id === m.foco);
  return [
    `*Missão da semana: ${f?.nome ?? m.foco}*`,
    m.criterio, `Meta: ${m.meta} mensagens por pessoa até sábado, com o modelo do link.`, m.obs, "",
    "O link de cada um (marque o que mandou, quem respondeu e quem comprou):",
    ...pessoas.map((p) => `• ${p.pessoa_nome.split(" ")[0]}: ${link(p.token)}`),
  ].filter((x) => x !== undefined && x !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}
