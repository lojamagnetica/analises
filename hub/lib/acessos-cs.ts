"use client";

// Acessos da loja feitos pela CS, sem depender da Camilla: criar e liberar acesso, nova senha, login limitado de
// vendedora (sem e-mail, com o link fixo que não vence) e o tipo de acesso de cada pessoa. Tudo fica registrado em
// acessos_registro (quem fez, o quê, quando). A criação passa pela função "acesso" do Supabase, que confere se é da equipe.
import { supabaseBrowser } from "@/lib/supabase/client";
import { gerarLink, linkFixoVendedora, type Acesso } from "@/lib/acoes";

const sb = () => supabaseBrowser();

export const TIPOS_ACESSO = [
  { id: "inteiro", nome: "Portal inteiro", ajuda: "dona, sócia: vê tudo" },
  { id: "envios", nome: "Envios e caixa", ajuda: "ADM: manda o caixa e os relatórios" },
  { id: "vendedora", nome: "Vendedora", ajuda: "só o lançamento do dia, sem e-mail" },
  { id: "gerente", nome: "Gerente", ajuda: "resultado, caixa, plano do mês e conteúdo" },
] as const;
export type TipoAcesso = (typeof TIPOS_ACESSO)[number]["id"];
const FLAGS: Record<TipoAcesso, { so_caixa: boolean; vendedora: boolean; gerente: boolean }> = {
  inteiro: { so_caixa: false, vendedora: false, gerente: false },
  envios: { so_caixa: true, vendedora: false, gerente: false },
  vendedora: { so_caixa: true, vendedora: true, gerente: false },
  gerente: { so_caixa: true, vendedora: false, gerente: true },
};

export type PessoaAcesso = { id: string; nome: string | null; email: string | null; ultimo_acesso: string | null; so_caixa: boolean | null; vendedora: boolean | null; gerente: boolean | null };
export const tipoDe = (p: PessoaAcesso): TipoAcesso => (!p.so_caixa ? "inteiro" : p.gerente ? "gerente" : p.vendedora ? "vendedora" : "envios");
/** E-mail técnico da vendedora que entra só pelo link fixo (ninguém recebe e-mail nele). */
export const semEmail = (e: string | null) => !!e && e.endsWith("@sem-email.lojamagnetica.app");

export type RegistroAcesso = { id: string; alvo_nome: string | null; acao: string; detalhe: string | null; por_nome: string | null; em: string };

export async function pessoasDaLoja(portalId: string): Promise<PessoaAcesso[]> {
  const { data, error } = await sb().from("perfis").select("id, nome, email, ultimo_acesso, so_caixa, vendedora, gerente").eq("portal_id", portalId).neq("papel", "equipe").order("nome");
  if (error) throw new Error(error.message);
  return (data ?? []) as PessoaAcesso[];
}
export async function registrosDaLoja(portalId: string): Promise<RegistroAcesso[]> {
  const { data } = await sb().from("acessos_registro").select("id, alvo_nome, acao, detalhe, por_nome, em").eq("portal_id", portalId).order("em", { ascending: false }).limit(20);
  return (data ?? []) as RegistroAcesso[];
}
async function registrar(portalId: string, alvo: { id?: string | null; nome?: string | null }, acao: string, detalhe: string | null, porNome: string) {
  // O registro não pode travar o acesso já criado: se falhar, só avisa no console.
  const { error } = await sb().from("acessos_registro").insert({ portal_id: portalId, alvo_id: alvo.id ?? null, alvo_nome: alvo.nome ?? null, acao, detalhe, por_nome: porNome });
  if (error) console.warn("registro de acesso:", error.message);
}

const slug = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "vendedora";

export type Resultado = { pessoa: { id: string; nome: string }; acesso?: Acesso; linkFixo?: string; mensagem: string };
const msgSenha = (nome: string, loja: string, a: Acesso) =>
  `Oi, ${nome.split(" ")[0] || "tudo bem"}! Aqui é a Claudia, da Loja Magnética. Este é o seu acesso ao Hub da ${loja}:\n${a.link}\nE-mail: ${a.email}\nSenha: ${a.senha}\nNo primeiro acesso, salve a senha no celular.`;
const msgFixo = (nome: string, loja: string, link: string) =>
  `Aqui é a Claudia, da Loja Magnética. Este é o link da ${nome.split(" ")[0]} para lançar as vendas do dia no Hub da ${loja}:\n${link}\nEle entra direto, sem e-mail e sem senha, e não vence. Guarde na tela inicial do celular.`;

/** Cria (ou renova) o acesso de uma pessoa da loja, já com o tipo. Vendedora não precisa de e-mail: entra pelo link fixo. */
export async function criarAcesso(portalId: string, loja: string, dados: { nome: string; email?: string; tipo: TipoAcesso }, porNome: string): Promise<Resultado> {
  const nome = dados.nome.trim();
  if (!nome) throw new Error("Escreva o nome da pessoa.");
  let email = (dados.email ?? "").trim().toLowerCase();
  if (!email && dados.tipo !== "vendedora") throw new Error("Para este tipo de acesso, escreva o e-mail da pessoa.");
  if (!email) email = `${slug(nome)}-${Math.random().toString(36).slice(2, 7)}@sem-email.lojamagnetica.app`;
  const acesso = await gerarLink(email, nome, portalId);
  const { data: p, error } = await sb().from("perfis").select("id, nome").eq("email", acesso.email).maybeSingle();
  if (error || !p) throw new Error("O acesso foi criado, mas não achei a pessoa para ajustar o tipo. Abra de novo os acessos da loja.");
  const { data: mudou, error: e2 } = await sb().from("perfis").update({ ...FLAGS[dados.tipo], nome }).eq("id", p.id).select("id");
  if (e2) throw new Error(e2.message);
  if (!mudou?.length) throw new Error("Não salvou o tipo de acesso: nada mudou no banco.");
  const tipoNome = TIPOS_ACESSO.find((t) => t.id === dados.tipo)?.nome ?? dados.tipo;
  if (dados.tipo === "vendedora") {
    const link = await linkFixoVendedora(p.id as string);
    await registrar(portalId, { id: p.id, nome }, "criou login de vendedora", "Link fixo, sem e-mail", porNome);
    return { pessoa: { id: p.id as string, nome }, linkFixo: link, mensagem: msgFixo(nome, loja, link) };
  }
  await registrar(portalId, { id: p.id, nome }, "criou ou renovou o acesso", `${tipoNome} · ${acesso.email}`, porNome);
  return { pessoa: { id: p.id as string, nome }, acesso, mensagem: msgSenha(nome, loja, acesso) };
}

/** Nova senha (a anterior deixa de valer). */
export async function novaSenha(portalId: string, loja: string, p: PessoaAcesso, porNome: string): Promise<Resultado> {
  if (!p.email) throw new Error("Esta pessoa não tem e-mail no cadastro.");
  const acesso = await gerarLink(p.email, p.nome ?? "", portalId);
  await registrar(portalId, p, "gerou nova senha", null, porNome);
  return { pessoa: { id: p.id, nome: p.nome ?? "" }, acesso, mensagem: msgSenha(p.nome ?? "", loja, acesso) };
}

/** O link fixo da vendedora (trocar = o anterior deixa de valer). */
export async function linkDaVendedora(portalId: string, loja: string, p: PessoaAcesso, trocar: boolean, porNome: string): Promise<Resultado> {
  const link = await linkFixoVendedora(p.id, trocar);
  await registrar(portalId, p, trocar ? "trocou o link fixo" : "copiou o link fixo", null, porNome);
  return { pessoa: { id: p.id, nome: p.nome ?? "" }, linkFixo: link, mensagem: msgFixo(p.nome ?? "", loja, link) };
}

/** Muda o tipo de acesso da pessoa (portal inteiro, envios e caixa, vendedora, gerente). */
export async function mudarTipo(portalId: string, p: PessoaAcesso, tipo: TipoAcesso, porNome: string) {
  const { data, error } = await sb().from("perfis").update(FLAGS[tipo]).eq("id", p.id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
  await registrar(portalId, p, "mudou o tipo de acesso", `${TIPOS_ACESSO.find((t) => t.id === tipoDe(p))?.nome} → ${TIPOS_ACESSO.find((t) => t.id === tipo)?.nome}`, porNome);
}
