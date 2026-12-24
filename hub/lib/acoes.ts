"use client";

// Todas as alterações do Hub. Rodam no navegador com a sessão de quem está logado:
// as regras do banco (RLS) garantem que cada mentorado só mexe no próprio portal
// e que só a equipe faz o que é da equipe.
import { supabaseBrowser, erroDaFuncao } from "@/lib/supabase/client";
import { BASE, SITE_HUB } from "@/lib/config";
import { BLOCOS_PLANEJE, ETAPAS, ROTINA_GESTAO, chaveSituacao, type Respostas, type Situacao } from "@/lib/conteudo";
import { localParaIso } from "@/lib/formato";
import { FUNDAMENTOS } from "@/lib/carteira";

const sb = () => supabaseBrowser();
const txt = (f: FormData, k: string, max = 4000) => String(f.get(k) ?? "").trim().slice(0, max);
const apelidos = (s: string) => s.split(",").map((a) => a.trim()).filter(Boolean);
const agora = () => new Date().toISOString();

// ───── Mentorado ─────

/** Salva a etapa. Dado marcado como "Ainda não tenho" vira tarefa no Plano; quando é preenchido depois, a tarefa se fecha. */
export async function salvarEtapa(portalId: string, numero: number, form: FormData, extra?: { semRelatorio?: boolean }) {
  // Os Dados da loja e o formulário da rotina de gestão (Planner) salvam do mesmo jeito.
  const etapa = [...ETAPAS, ROTINA_GESTAO].find((e) => e.numero === numero);
  if (!etapa) return;
  const respostas: Respostas = {};
  const faltam: Record<string, string> = {};
  for (const c of etapa.campos) {
    const st = (c.dado ? txt(form, chaveSituacao(c.id), 20) : "") as Situacao | "";
    if (st === "estimado" || st === "nao_tenho") respostas[chaveSituacao(c.id)] = st;
    if (st === "nao_tenho") {
      respostas[c.id] = c.tipo === "multi" ? [] : "";
      faltam[c.id] = `Conseguir o dado: ${c.rotulo.replace(/\?$/, "")} (Dados da loja · ${etapa.titulo})`;
    } else {
      respostas[c.id] = c.tipo === "multi" ? form.getAll(c.id).map(String) : txt(form, c.id);
    }
  }
  const chaves = etapa.campos.filter((c) => c.dado).map((c) => c.id);
  if (numero === 8) {
    chaves.push("relatorio");
    if (extra?.semRelatorio) faltam.relatorio = "Pedir ao suporte do sistema o relatório de estoque e subir em Dados da loja · Estoque e fornecedores";
  }
  const { error } = await sb().from("personalizacao").upsert({ portal_id: portalId, etapa: numero, respostas, concluida: true, updated_at: agora() });
  if (error) throw new Error(error.message);
  await sb().rpc("pendencias_da_etapa", { p_portal: portalId, p_etapa: numero, p_faltam: faltam, p_chaves: chaves });
}

export async function marcarPlano(id: string, feito: boolean) {
  await sb().from("plano_itens").update({ feito, feito_em: feito ? agora() : null }).eq("id", id);
}

export async function salvarPlaneje(portalId: string, mes: number, bloco: string, texto: string) {
  if (mes < 0 || mes > 11 || !BLOCOS_PLANEJE.includes(bloco)) return;
  await sb().from("planeje").upsert({ portal_id: portalId, mes, bloco, texto: texto.slice(0, 8000), updated_at: agora() });
}

export async function kanbanCriar(portalId: string, titulo: string) {
  const t = titulo.trim().slice(0, 300);
  if (t) await sb().from("kanban_cards").insert({ portal_id: portalId, titulo: t, coluna: 0 });
}
export async function kanbanMover(id: string, coluna: number) {
  await sb().from("kanban_cards").update({ coluna: Math.max(0, Math.min(4, coluna)) }).eq("id", id);
}
export async function kanbanApagar(id: string) {
  await sb().from("kanban_cards").delete().eq("id", id);
}

export async function notaCriar(portalId: string, autor: string, form: FormData) {
  const titulo = txt(form, "titulo", 200) || "Sem título";
  const conteudo = txt(form, "conteudo", 20000);
  if (!conteudo && titulo === "Sem título") return;
  await sb().from("notas").insert({ portal_id: portalId, autor, titulo, conteudo });
}
export async function notaApagar(id: string) {
  await sb().from("notas").delete().eq("id", id);
}

export async function limparChat(portalId: string) {
  await sb().from("chat_mensagens").delete().eq("portal_id", portalId);
}

export async function salvarNome(form: FormData) {
  const nome = txt(form, "nome", 120);
  if (nome) await sb().rpc("salvar_meu_nome", { novo: nome });
}

/** Foto de perfil: recorta no quadrado do meio e reduz para 256 px em JPEG antes de salvar. Sem arquivo, remove. */
export async function salvarFoto(arquivo: File | null) {
  let foto: string | null = null;
  if (arquivo) {
    const img = await createImageBitmap(arquivo).catch(() => {
      throw new Error("Não deu para abrir essa imagem. Use uma foto em JPG ou PNG.");
    });
    const lado = Math.min(img.width, img.height);
    const tela = document.createElement("canvas");
    tela.width = tela.height = 256;
    tela.getContext("2d")!.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 256, 256);
    foto = tela.toDataURL("image/jpeg", 0.85);
  }
  const { error } = await sb().rpc("salvar_minha_foto", { nova: foto });
  if (error) throw new Error("Não deu para salvar a foto. Tente outra imagem.");
}

// ───── Equipe ─────

/** O acesso da pessoa: sempre o mesmo endereço (a página de entrar), o e-mail e a senha. Não vence. */
export type Acesso = { link: string; email: string; senha: string };
// Endereço curto e fixo: hub.ometodolojamagnetica.com.br leva para a tela de entrar, já com o e-mail.
const paginaDeEntrar = (email: string) => `${SITE_HUB}/?email=${encodeURIComponent(email)}`;

/**
 * Cria ou renova o acesso de uma pessoa com e-mail e senha, sem depender de e-mail nem de link que expira.
 * Quem cria é a função "acesso" do Supabase, que confere se quem pediu é da equipe e, com portalId, liga a pessoa ao portal.
 */
export function gerarLink(email: string, nome: string, portalId?: string) {
  return umLinkPorVez(email, async () => {
    const { data, error } = await sb().functions.invoke("acesso", { body: { email, nome, portal_id: portalId ?? null } });
    if (error) throw new Error(await erroDaFuncao(error));
    const r = data as { email: string; senha: string };
    return { link: paginaDeEntrar(r.email), email: r.email, senha: r.senha };
  });
}

/** Link fixo da vendedora (não vence, entra sem e-mail nem senha). trocar = anula o anterior e cria outro. */
export async function linkFixoVendedora(userId: string, trocar = false) {
  const { data, error } = await sb().rpc("acesso_link_gerar", { p_user: userId, p_trocar: trocar });
  if (error) throw new Error(error.message);
  return `${typeof window !== "undefined" ? window.location.origin : SITE_HUB}${BASE}/entrar?t=${data as string}`;
}

// Cada link novo anula o anterior da mesma pessoa. Clique repetido no botão (ou dois botões ao mesmo tempo)
// gerava vários links no mesmo segundo e o que ia para a cliente já nascia morto. Aqui, enquanto um link
// está sendo gerado para um e-mail, qualquer outro pedido para o mesmo e-mail recebe esse mesmo link.
const gerandoLink = new Map<string, Promise<Acesso>>();
function umLinkPorVez(email: string, gerar: () => Promise<Acesso>) {
  const chave = email.trim().toLowerCase();
  const emAndamento = gerandoLink.get(chave);
  if (emAndamento) return emAndamento;
  const pedido = gerar().finally(() => gerandoLink.delete(chave));
  gerandoLink.set(chave, pedido);
  return pedido;
}

async function linkOuAviso(email: string, nome: string, portalId: string) {
  try {
    return { acesso: await gerarLink(email, nome, portalId) };
  } catch (e) {
    return { aviso: `Não foi possível criar o acesso de ${email}: ${(e as Error).message}` };
  }
}

export async function criarPortal(form: FormData) {
  const loja = txt(form, "loja", 200);
  if (!loja) throw new Error("Preencha o nome da loja.");
  const email = txt(form, "email", 200).toLowerCase();
  const responsavel = txt(form, "responsavel", 200);
  const { data: portal, error } = await sb()
    .from("portais")
    .insert({
      loja,
      responsavel: responsavel || null,
      email: email || null,
      whatsapp: txt(form, "whatsapp", 60) || null,
      aniversario: txt(form, "aniversario", 10) || null,
      tipo: txt(form, "tipo", 40) || "Mentoria",
      inicio: txt(form, "inicio", 10) || null,
      plano_inicio: txt(form, "plano_inicio", 10) || null,
      meet_url: txt(form, "meet_url", 500) || null,
      apelidos: apelidos(txt(form, "apelidos", 500)),
    })
    .select("id")
    .single();
  if (error || !portal) throw new Error(error?.message ?? "Erro ao criar o portal");

  // O Plano de Ação começa a partir do modelo da Biblioteca; a equipe ajusta depois.
  const { data: modelo } = await sb().from("plano_modelo").select("mes, ordem, texto").order("mes").order("ordem");
  if (modelo?.length) await sb().from("plano_itens").insert(modelo.map((m) => ({ ...m, portal_id: portal.id })));

  const acesso: { acesso?: Acesso; aviso?: string } = email ? await linkOuAviso(email, responsavel, portal.id) : {};
  return { id: portal.id as string, ...acesso };
}

export async function atualizarPortal(id: string, form: FormData) {
  const { error } = await sb().from("portais").update({
    loja: txt(form, "loja", 200),
    responsavel: txt(form, "responsavel", 200) || null,
    email: txt(form, "email", 200) || null,
    whatsapp: txt(form, "whatsapp", 60) || null,
    aniversario: txt(form, "aniversario", 10) || null,
    tipo: txt(form, "tipo", 40) || "Mentoria",
    inicio: txt(form, "inicio", 10) || null,
    plano_inicio: txt(form, "plano_inicio", 10) || null,
    meet_url: txt(form, "meet_url", 500) || null,
    apelidos: apelidos(txt(form, "apelidos", 500)),
    lojas: apelidos(txt(form, "lojas", 500)),
    ativo: form.get("ativo") === "on",
  }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function convidarPessoa(portalId: string, form: FormData): Promise<{ acesso?: Acesso; aviso?: string }> {
  const email = txt(form, "email", 200).toLowerCase();
  if (!email) return {};
  return linkOuAviso(email, txt(form, "nome", 200), portalId);
}

export async function desligarPessoa(portalId: string, userId: string) {
  await sb().from("perfis").update({ portal_id: null }).eq("id", userId).eq("portal_id", portalId);
}

export async function planoAdicionar(portalId: string, form: FormData) {
  const texto = txt(form, "texto", 500);
  if (!texto) return;
  const { error } = await sb().from("plano_itens").insert({ portal_id: portalId, mes: Number(form.get("mes")) || 1, ordem: 99, texto });
  if (error) throw new Error(`Não incluiu a tarefa: ${error.message}`);
}
/** Tema de um mês do Plano de Ação desta loja (vazio tira o tema e fica só "Mês N"). */
export async function salvarTituloMes(portalId: string, mes: number, texto: string) {
  const { data, error: e1 } = await sb().from("portais").select("plano_titulos").eq("id", portalId).single();
  if (e1) throw new Error(e1.message);
  const titulos = { ...((data?.plano_titulos ?? {}) as Record<string, string>) };
  if (texto.trim()) titulos[String(mes)] = texto.trim().slice(0, 120); else delete titulos[String(mes)];
  const { error } = await sb().from("portais").update({ plano_titulos: titulos }).eq("id", portalId);
  if (error) throw new Error(`Não salvou o título: ${error.message}`);
}
export async function planoApagar(id: string) {
  const { error } = await sb().from("plano_itens").delete().eq("id", id);
  if (error) throw new Error(`Não excluiu a tarefa: ${error.message}`);
}

export async function reuniaoSalvar(portalId: string, id: string | null, form: FormData) {
  // Data obrigatória; hora opcional (em branco = "horário a combinar", guardada ao meio-dia de Recife).
  const diaR = txt(form, "dia", 10), horaR = txt(form, "hora", 5);
  const quando = txt(form, "data", 20) || (diaR ? `${diaR}T${horaR || "12:00"}` : "");
  const aCombinar = !!diaR && !horaR;
  const dados = {
    titulo: txt(form, "titulo", 300) || "Reunião individual",
    selecionar: txt(form, "selecionar", 20) || "Pendente",
    status: txt(form, "status", 20) || "Não iniciada",
    gravacao_url: txt(form, "gravacao_url", 1000) || null,
    meet_url: txt(form, "meet_url", 1000) || null,
    ata: txt(form, "ata", 20000) || null,
    ...(quando ? { data: localParaIso(quando), hora_a_combinar: aCombinar } : {}),
  };
  // Confere o retorno: se o banco não mudou nada, mostra erro (nunca sucesso silencioso).
  const { data, error } = id
    ? await sb().from("reunioes").update(dados).eq("id", id).select("id")
    : quando ? await sb().from("reunioes").insert({ ...dados, portal_id: portalId }).select("id") : { data: null, error: { message: "Falta a data." } };
  if (error) throw new Error(`Não salvou a reunião: ${error.message}`);
  if (!data?.length) throw new Error("Não salvou a reunião: nada mudou no banco. Atualize a página e tente de novo.");
}
export async function reuniaoApagar(id: string) {
  const { data, error } = await sb().from("reunioes").delete().eq("id", id).select("id");
  if (error) throw new Error(`Não apagou a reunião: ${error.message}`);
  if (!data?.length) throw new Error("Não apagou a reunião: ela não estava mais no banco.");
}

// ───── Biblioteca ─────

export async function scriptSalvar(id: string | null, form: FormData) {
  const dados = {
    categoria: txt(form, "categoria", 60),
    titulo: txt(form, "titulo", 200),
    quando: txt(form, "quando", 500),
    texto: txt(form, "texto", 8000),
    ordem: Number(form.get("ordem")) || 0,
  };
  if (!dados.categoria || !dados.titulo || !dados.texto) return;
  if (id) await sb().from("scripts").update(dados).eq("id", id);
  else await sb().from("scripts").insert(dados);
}
export async function scriptApagar(id: string) {
  await sb().from("scripts").delete().eq("id", id);
}

export async function aulaSalvar(id: string | null, form: FormData) {
  const dados = {
    modulo: txt(form, "modulo", 200),
    titulo: txt(form, "titulo", 200),
    descricao: txt(form, "descricao", 2000),
    video_url: txt(form, "video_url", 1000) || null,
    ordem: Number(form.get("ordem")) || 0,
  };
  if (!dados.modulo || !dados.titulo) return;
  if (id) await sb().from("aulas").update(dados).eq("id", id);
  else await sb().from("aulas").insert(dados);
}
export async function aulaApagar(id: string) {
  await sb().from("aulas").delete().eq("id", id);
}

export async function passoSalvar(numero: number, form: FormData) {
  await sb().from("jornada_passos").update({
    titulo: txt(form, "titulo", 200),
    descricao: txt(form, "descricao", 500),
    conteudo: txt(form, "conteudo", 30000),
  }).eq("numero", numero);
}

export async function modeloAdicionar(form: FormData) {
  const texto = txt(form, "texto", 500);
  if (texto) await sb().from("plano_modelo").insert({ mes: Number(form.get("mes")) || 1, ordem: 99, texto });
}
export async function modeloApagar(id: string) {
  await sb().from("plano_modelo").delete().eq("id", id);
}

// ───── Empresa: ficha, contratos e equipe ─────

const dataOuNulo = (f: FormData, k: string) => txt(f, k, 10) || null;

export async function fichaSalvar(portalId: string, form: FormData) {
  const etapa = Number(form.get("etapa"));
  const termometro = txt(form, "termometro", 20) || null;
  // Ajuste à mão do termômetro: só com motivo e vale 7 dias (lojas_situacao); mudar a cor ou o motivo renova o prazo.
  const termometroMotivo = termometro ? txt(form, "termometro_motivo", 300) || null : null;
  if (termometro && !termometroMotivo) throw new Error("Escreva o motivo do ajuste do termômetro (ou deixe em “usar a regra”).");
  const { data: antes } = await sb().from("fichas").select("termometro, termometro_motivo").eq("portal_id", portalId).maybeSingle();
  const { error } = await sb().from("fichas").upsert({
    portal_id: portalId,
    plano_id: txt(form, "plano_id", 40) || null,
    jornada: txt(form, "jornada", 40) || null,
    situacao: txt(form, "situacao", 40) || "Em andamento",
    etapa: etapa >= 1 && etapa <= 8 ? etapa : null,
    termometro,
    termometro_motivo: termometroMotivo,
    ...(termometro !== (antes?.termometro ?? null) || termometroMotivo !== (antes?.termometro_motivo ?? null) ? { termometro_em: termometro ? new Date().toLocaleDateString("sv-SE", { timeZone: "America/Recife" }) : null } : {}),
    resultado_n1: txt(form, "resultado_n1", 1000) || null,
    indicador: txt(form, "indicador", 300) || null,
    foco_curto: txt(form, "foco_curto", 90) || null,
    // Cada fundamento: "nao", "trabalhando" ou "implantado" (o placar conta só os implantados).
    fundamentos: FUNDAMENTOS.filter((x) => form.get(`fund:${x}`) === "implantado"),
    fundamentos_trabalhando: FUNDAMENTOS.filter((x) => form.get(`fund:${x}`) === "trabalhando"),
    condicao_especial: txt(form, "condicao_especial", 500) || null,
    instagram: txt(form, "instagram", 300) || null,
    grupo_whatsapp: txt(form, "grupo_whatsapp", 500) || null,
    pasta_interna: txt(form, "pasta_interna", 500) || null,
    data_diagnostico: dataOuNulo(form, "data_diagnostico"),
    responsavel_cs: txt(form, "responsavel_cs", 60) || null,
    observacoes: txt(form, "observacoes", 8000) || null,
    updated_at: agora(),
  });
  if (error) throw new Error(error.message);
}

export async function contratoSalvar(portalId: string, id: string | null, form: FormData) {
  const valor = Number(String(form.get("valor") ?? "").replace(/\./g, "").replace(",", "."));
  const dados = {
    plano_id: txt(form, "plano_id", 40) || null,
    inicio: dataOuNulo(form, "inicio"),
    fim: dataOuNulo(form, "fim"),
    valor: Number.isFinite(valor) && valor > 0 ? valor : null,
    condicao: txt(form, "condicao", 1000) || null,
    status: txt(form, "status", 20) || "Ativo",
  };
  const { error } = id
    ? await sb().from("contratos").update(dados).eq("id", id)
    : await sb().from("contratos").insert({ ...dados, portal_id: portalId });
  if (error) throw new Error(error.message);
}
export async function contratoApagar(id: string) {
  await sb().from("contratos").delete().eq("id", id);
}

/** Anexa o contrato assinado (PDF ou foto). A cliente vê em "Contrato e renovação". Troca o anterior, se houver. */
export async function contratoAnexar(portalId: string, id: string, arquivo: File, anterior?: string | null) {
  if (!arquivo.size) throw new Error("Escolha o arquivo do contrato assinado.");
  if (arquivo.size > 25 * 1024 * 1024) throw new Error("O arquivo passa de 25 MB.");
  const limpo = arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);
  const caminho = `${portalId}/contrato/${Date.now()}__${limpo}`;
  const { error } = await sb().storage.from("relatorios").upload(caminho, arquivo, { upsert: false });
  if (error) throw new Error("Não deu para subir o arquivo. Confira a internet e tente de novo.");
  const { error: e2 } = await sb().from("contratos").update({ arquivo: caminho }).eq("id", id);
  if (e2) { await sb().storage.from("relatorios").remove([caminho]); throw new Error(e2.message); }
  if (anterior) await sb().storage.from("relatorios").remove([anterior]);
}
export async function contratoRemoverAnexo(id: string, caminho: string) {
  const { error } = await sb().from("contratos").update({ arquivo: null }).eq("id", id);
  if (error) throw new Error(error.message);
  await sb().storage.from("relatorios").remove([caminho]);
}

/** Acesso (e-mail e senha) para uma pessoa nova da equipe; a função "acesso" já dá a ela o papel de equipe. */
export async function convidarEquipe(form: FormData) {
  const email = txt(form, "email", 200).toLowerCase();
  if (!email) throw new Error("Preencha o e-mail.");
  const nome = txt(form, "nome", 200);
  const funcao = txt(form, "funcao", 80);
  return umLinkPorVez(email, async () => {
    const { data, error } = await sb().functions.invoke("acesso", { body: { email, nome, funcao, equipe: true } });
    if (error) throw new Error(await erroDaFuncao(error));
    const r = data as { email: string; senha: string };
    return { link: paginaDeEntrar(r.email), email: r.email, senha: r.senha };
  });
}

export async function equipeFuncao(userId: string, funcao: string) {
  await sb().from("perfis").update({ funcao: funcao.trim().slice(0, 80) || null }).eq("id", userId);
}

export async function equipeRemover(userId: string) {
  await sb().from("perfis").update({ papel: "mentorado" }).eq("id", userId);
}
