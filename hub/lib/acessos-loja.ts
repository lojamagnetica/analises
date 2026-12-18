"use client";

// Acesso das lojas pela CS, sem esperar a Camilla: criar e liberar acesso, nova senha (vale como reenviar o convite),
// login limitado de vendedora (só o lançamento do dia) e remover. Tudo fica registrado com quem fez (equipe_acessos_registro).
// Quem cria a conta é a função "acesso" do Supabase (só atende a equipe).
import { supabaseBrowser } from "@/lib/supabase/client";
import { desligarPessoa, gerarLink, linkFixoVendedora } from "@/lib/acoes";

export type TipoAcesso = "loja" | "envios" | "vendedora";
export const TIPOS_ACESSO: { id: TipoAcesso; rotulo: string; ajuda: string }[] = [
  { id: "loja", rotulo: "Dona ou gestora: vê o portal inteiro", ajuda: "Quem toca a loja e participa da mentoria." },
  { id: "envios", rotulo: "Administrativo: só envios e caixa", ajuda: "Lança o caixa, manda os relatórios e vê o mural." },
  { id: "vendedora", rotulo: "Vendedora: só o lançamento do dia", ajuda: "Lança as vendas do dia. Sem boletos, sem corrigir e sem excluir." },
];

export type Pessoa = { id: string; nome: string | null; email: string | null; ultimo_acesso: string | null; so_caixa: boolean; vendedora: boolean; gerente: boolean };
export type Registro = { id: string; acao: string; pessoa_nome: string | null; pessoa_email: string | null; por_nome: string | null; obs: string | null; em: string };

const sb = () => supabaseBrowser();

export const tipoDe = (p: Pick<Pessoa, "so_caixa" | "vendedora">): TipoAcesso => (p.vendedora ? "vendedora" : p.so_caixa ? "envios" : "loja");
export const rotuloAcesso = (p: Pick<Pessoa, "so_caixa" | "vendedora" | "gerente">) =>
  p.gerente ? "link gerencial" : p.vendedora ? "vendedora · só o lançamento do dia" : p.so_caixa ? "só envios e caixa" : "vê o portal inteiro";

export async function buscarAcessos(portalId: string) {
  const [p, r, portal] = await Promise.all([
    sb().from("perfis").select("id, nome, email, ultimo_acesso, so_caixa, vendedora, gerente").eq("portal_id", portalId).order("nome"),
    sb().from("equipe_acessos_registro").select("id, acao, pessoa_nome, pessoa_email, por_nome, obs, em").eq("portal_id", portalId).order("em", { ascending: false }).limit(30),
    sb().from("portais").select("id, loja, ativo, whatsapp").eq("id", portalId).single(),
  ]);
  return {
    pessoas: (p.data ?? []) as Pessoa[],
    registro: (r.data ?? []) as Registro[],
    portal: portal.data as { id: string; loja: string; ativo: boolean; whatsapp: string | null } | null,
  };
}

/** Deixa no registro quem fez o quê. Sem registro, a ação não conta como feita. */
async function registrar(portalId: string, acao: string, pessoa: { nome?: string | null; email?: string | null }, por: string, obs?: string) {
  const { error } = await sb().from("equipe_acessos_registro").insert({ portal_id: portalId, acao, pessoa_nome: pessoa.nome ?? null, pessoa_email: pessoa.email ?? null, por_nome: por, obs: obs ?? null });
  if (error) throw new Error(`A ação foi feita, mas não ficou registrada: ${error.message}`);
}

async function aplicarTipo(userId: string, tipo: TipoAcesso) {
  const dados = tipo === "loja" ? { so_caixa: false, vendedora: false, gerente: false }
    : tipo === "envios" ? { so_caixa: true, vendedora: false, gerente: false }
    : { so_caixa: true, vendedora: true, gerente: false };
  const { data, error } = await sb().from("perfis").update(dados).eq("id", userId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para ajustar o tipo de acesso. Atualize a página e tente de novo.");
}

export type Criado = { nome: string; email: string; senha: string; link: string; fixo?: string };

/** Cria (ou renova) o acesso de uma pessoa na loja, já com o tipo certo, e registra. */
export async function criarAcesso(portalId: string, nome: string, email: string, tipo: TipoAcesso, por: string): Promise<Criado> {
  const e = email.trim().toLowerCase();
  if (!e.includes("@")) throw new Error("Escreva um e-mail válido.");
  const a = await gerarLink(e, nome.trim(), portalId);
  const { data: perfil } = await sb().from("perfis").select("id").eq("email", e).eq("portal_id", portalId).maybeSingle();
  let fixo: string | undefined;
  if (perfil?.id) {
    await aplicarTipo(perfil.id, tipo);
    if (tipo === "vendedora") fixo = await linkFixoVendedora(perfil.id);
  }
  await registrar(portalId, tipo === "vendedora" ? "Criou login de vendedora" : tipo === "envios" ? "Criou acesso só de envios" : "Criou acesso da loja", { nome, email: e }, por);
  return { nome: nome.trim(), email: a.email, senha: a.senha, link: a.link, fixo };
}

/** Nova senha fixa (vale também como reenviar o convite: a mensagem sai de novo, sem depender de e-mail). */
export async function novaSenha(portalId: string, p: Pessoa, por: string): Promise<Criado> {
  const a = await gerarLink(p.email ?? "", p.nome ?? "");
  await registrar(portalId, "Gerou nova senha e reenviou o acesso", p, por);
  return { nome: p.nome ?? "", email: a.email, senha: a.senha, link: a.link, fixo: p.vendedora ? await linkFixoVendedora(p.id) : undefined };
}

export async function mudarTipo(portalId: string, p: Pessoa, tipo: TipoAcesso, por: string) {
  await aplicarTipo(p.id, tipo);
  await registrar(portalId, `Mudou o acesso para: ${TIPOS_ACESSO.find((t) => t.id === tipo)?.rotulo ?? tipo}`, p, por);
}

export async function remover(portalId: string, p: Pessoa, por: string) {
  await desligarPessoa(portalId, p.id);
  await registrar(portalId, "Tirou o acesso da loja", p, por);
}

/** Libera o portal (ativo) para a loja entrar. */
export async function liberarPortal(portalId: string, por: string) {
  const { data, error } = await sb().from("portais").update({ ativo: true }).eq("id", portalId).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não deu para liberar o portal.");
  await registrar(portalId, "Liberou o portal da loja", {}, por);
}

/** A mensagem pronta para o WhatsApp, no padrão das que já funcionaram com as lojas. */
export function mensagemAcesso(c: Criado, quem: string) {
  const primeiro = c.nome.split(" ")[0] || "";
  if (c.fixo) {
    return `Oi${primeiro ? `, ${primeiro}` : ""}! Aqui é a ${quem}, da Loja Magnética. O seu acesso ao Hub para lançar as vendas do dia está pronto 💛\n\n1️⃣ Toque neste endereço (ele é só seu e não vence):\n${c.fixo}\n\n2️⃣ Salve na tela inicial do celular para abrir com um toque.\n\nGuarde esta mensagem.`;
  }
  return `Oi${primeiro ? `, ${primeiro}` : ""}! Aqui é a ${quem}, da Loja Magnética. O seu acesso ao Hub está pronto 💛\n\n1️⃣ Toque neste endereço (ele é sempre o mesmo, não vence):\n${c.link}\n\n2️⃣ O seu e-mail já aparece preenchido. Na senha, digite:\n${c.senha}\n\n3️⃣ Toque em Entrar. Depois salve o Hub na tela inicial do celular.\n\nGuarde esta mensagem e me responde aqui quando entrar.`;
}
