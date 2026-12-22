"use client";

// Acessos da loja: quem entra, com que tipo de acesso, nova senha, link fixo, criar, ligar à pessoa do time e desativar.
// Serve à lojista (Área da equipe: Vendedora e Envios e caixa do próprio portal) e à equipe Magnética (suporte, tudo).
// Tudo fica registrado em acessos_registro (quem fez, o quê, quando). A criação passa pela função "acesso" do Supabase,
// que confere quem pede; as mudanças passam por funções do banco que conferem a mesma coisa (dono_do_portal).
import { erroDaFuncao, supabaseBrowser } from "@/lib/supabase/client";
import { SITE_HUB } from "@/lib/config";
import { linkFixoVendedora, type Acesso } from "@/lib/acoes";

const sb = () => supabaseBrowser();

export const TIPOS_ACESSO = [
  { id: "inteiro", nome: "Portal inteiro", ajuda: "dona, sócia: vê tudo", soEquipe: true },
  { id: "envios", nome: "Envios e caixa", ajuda: "ADM: manda o caixa e os relatórios", soEquipe: false },
  { id: "vendedora", nome: "Vendedora", ajuda: "o painel dela: meta, lista da vez, clientes para chamar", soEquipe: false },
  { id: "gerente", nome: "Gestora (Gerente)", ajuda: "controla o fluxo do time e a Lista da vez; resultado, caixa, plano do mês e conteúdo", soEquipe: true },
] as const;
export type TipoAcesso = (typeof TIPOS_ACESSO)[number]["id"];

export type PessoaAcesso = {
  id: string; nome: string | null; email: string | null; ultimo_acesso: string | null; so_caixa: boolean | null; vendedora: boolean | null; gerente: boolean | null;
  equipe_id?: string | null; equipe_nome?: string | null; link_fixo?: boolean; ativo?: boolean; desligado_em?: string | null; desligado_por?: string | null;
};
export const tipoDe = (p: PessoaAcesso): TipoAcesso => (!p.so_caixa ? "inteiro" : p.gerente ? "gerente" : p.vendedora ? "vendedora" : "envios");
/** E-mail técnico de quem entra só pelo link fixo (ninguém recebe e-mail nele). */
export const semEmail = (e: string | null) => !!e && e.endsWith("@sem-email.lojamagnetica.app");

export type RegistroAcesso = { id: string; alvo_nome: string | null; acao: string; detalhe: string | null; por_nome: string | null; em: string };
export type PessoaDoTime = { id: string; nome: string; funcao: string | null; loja: string | null; ativo: boolean | null };

/** Quem tem (ou já teve) acesso a este portal. Ativas primeiro. */
export async function pessoasDaLoja(portalId: string): Promise<PessoaAcesso[]> {
  const { data, error } = await sb().rpc("acessos_da_loja", { p_portal: portalId });
  if (error) throw new Error(error.message);
  return (data ?? []) as PessoaAcesso[];
}
export async function registrosDaLoja(portalId: string): Promise<RegistroAcesso[]> {
  const { data } = await sb().rpc("acessos_registro_da_loja", { p_portal: portalId });
  return (data ?? []) as RegistroAcesso[];
}
/** O time cadastrado em Pessoas (para ligar cada acesso a uma pessoa). */
export async function timeDaLoja(portalId: string): Promise<PessoaDoTime[]> {
  const { data } = await sb().from("loja_equipe").select("id, nome, funcao, loja, ativo").eq("portal_id", portalId).order("nome");
  return (data ?? []) as PessoaDoTime[];
}
async function registrar(portalId: string, alvo: { id?: string | null; nome?: string | null }, acao: string, detalhe: string | null) {
  // O registro não pode travar o acesso já criado: se falhar, só avisa no console.
  const { error } = await sb().rpc("acessos_registrar", { p_portal: portalId, p_alvo: alvo.id ?? null, p_alvo_nome: alvo.nome ?? null, p_acao: acao, p_detalhe: detalhe });
  if (error) console.warn("registro de acesso:", error.message);
}

const slug = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "vendedora";
const paginaDeEntrar = (email: string) => `${SITE_HUB}/?email=${encodeURIComponent(email)}`;

export type Resultado = { pessoa: { id: string; nome: string }; acesso?: Acesso; linkFixo?: string; mensagem: string };
const msgSenha = (nome: string, loja: string, a: Acesso) =>
  `Oi, ${nome.split(" ")[0] || "tudo bem"}! Este é o seu acesso ao Hub da ${loja}:\n${a.link}\nE-mail: ${a.email}\nSenha: ${a.senha}\nNo primeiro acesso, troque a senha em Conta e salve no celular. Se esquecer, toque em "Esqueci a senha" na tela de entrar.`;
const msgFixo = (nome: string, loja: string, link: string) =>
  `Oi, ${nome.split(" ")[0]}! Este é o seu link para o app da ${loja} no Hub (meta, lista da vez e clientes para chamar):\n${link}\nEle entra direto, sem e-mail e sem senha, e não vence. Guarde na tela inicial do celular.`;

async function chamarAcesso(corpo: Record<string, unknown>) {
  const { data, error } = await sb().functions.invoke("acesso", { body: corpo });
  if (error) throw new Error(await erroDaFuncao(error));
  return data as { email: string; senha: string; user_id?: string; ok?: boolean };
}

/** Cria (ou renova) o acesso de uma pessoa da loja, já com o tipo e ligado à pessoa do time.
 *  Vendedora sem e-mail entra pelo link fixo. Nenhum acesso de vendedora nasce sem a pessoa do time. */
export async function criarAcesso(portalId: string, loja: string, dados: { nome: string; email?: string; tipo: TipoAcesso; pessoaId?: string | null }): Promise<Resultado> {
  const nome = dados.nome.trim();
  if (!nome) throw new Error("Escreva o nome da pessoa.");
  if (dados.tipo === "vendedora" && !dados.pessoaId) throw new Error("Escolha de quem é este acesso (a pessoa do time, em Pessoas).");
  let email = (dados.email ?? "").trim().toLowerCase();
  if (!email && dados.tipo !== "vendedora") throw new Error("Para este tipo de acesso, escreva o e-mail da pessoa.");
  const fixo = !email;
  if (!email) email = `${slug(nome)}-${Math.random().toString(36).slice(2, 7)}@sem-email.lojamagnetica.app`;
  const r = await chamarAcesso({ email, nome, portal_id: portalId, tipo: dados.tipo, pessoa_id: dados.pessoaId ?? null });
  const id = r.user_id ?? "";
  const tipoNome = TIPOS_ACESSO.find((t) => t.id === dados.tipo)?.nome ?? dados.tipo;
  if (fixo) {
    const link = await linkFixoVendedora(id);
    await registrar(portalId, { id, nome }, "criou login de vendedora", "Link fixo, sem e-mail");
    return { pessoa: { id, nome }, linkFixo: link, mensagem: msgFixo(nome, loja, link) };
  }
  const acesso: Acesso = { link: paginaDeEntrar(r.email), email: r.email, senha: r.senha };
  await registrar(portalId, { id, nome }, "criou ou renovou o acesso", `${tipoNome} · ${r.email}`);
  return { pessoa: { id, nome }, acesso, mensagem: msgSenha(nome, loja, acesso) };
}

/** Nova senha (a anterior deixa de valer). Exceção: a própria pessoa troca pelo "Esqueci a senha". */
export async function novaSenha(portalId: string, loja: string, p: PessoaAcesso): Promise<Resultado> {
  if (!p.email) throw new Error("Esta pessoa não tem e-mail no cadastro.");
  const r = await chamarAcesso({ email: p.email, nome: p.nome ?? "", portal_id: portalId, tipo: tipoDe(p), pessoa_id: p.equipe_id ?? null });
  const acesso: Acesso = { link: paginaDeEntrar(r.email), email: r.email, senha: r.senha };
  await registrar(portalId, p, "gerou nova senha", null);
  return { pessoa: { id: p.id, nome: p.nome ?? "" }, acesso, mensagem: msgSenha(p.nome ?? "", loja, acesso) };
}

/** O link fixo (trocar = o anterior deixa de valer). */
export async function linkDaVendedora(portalId: string, loja: string, p: PessoaAcesso, trocar: boolean): Promise<Resultado> {
  const link = await linkFixoVendedora(p.id, trocar);
  await registrar(portalId, p, trocar ? "trocou o link fixo" : "copiou o link fixo", null);
  return { pessoa: { id: p.id, nome: p.nome ?? "" }, linkFixo: link, mensagem: msgFixo(p.nome ?? "", loja, link) };
}

/** Muda o tipo de acesso. A função do banco registra e confere quem pode. */
export async function mudarTipo(p: PessoaAcesso, tipo: TipoAcesso) {
  const { error } = await sb().rpc("acesso_mudar_tipo", { p_user: p.id, p_tipo: tipo });
  if (error) throw new Error(error.message);
}

/** Liga o acesso à pessoa do time (sem isso a vendedora não vê os números dela). */
export async function ligarPessoa(p: PessoaAcesso, pessoaId: string | null) {
  const { error } = await sb().rpc("acesso_ligar_pessoa", { p_user: p.id, p_pessoa: pessoaId });
  if (error) throw new Error(error.message);
}

/** Desativa: login, link fixo e (se for do time) o link da Lista da vez morrem na hora. O histórico fica. */
export async function desativar(portalId: string, p: PessoaAcesso, pessoaTambem = true) {
  await chamarAcesso({ acao: "desativar", user_id: p.id, portal_id: portalId, pessoa_tambem: pessoaTambem });
}
