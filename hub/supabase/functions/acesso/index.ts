// Cria (ou renova) o acesso de uma mentorada com e-mail e senha que não vencem, e liga a conta dela ao portal.
// A loja entra sempre pelo mesmo endereço (a página de entrar do Hub): nada de link de uso único que expira.
// Com equipe: true, cria o acesso de uma pessoa nova da equipe e já dá a ela o papel de equipe.
// Roda dentro do Supabase (usa a chave de serviço que o próprio Supabase fornece). Atende a equipe e, para Vendedora e
// Envios e caixa do próprio portal, a dona (Área da equipe). { acao: "desativar", user_id, portal_id } desativa o acesso.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// O Hub chama esta função direto do navegador (site estático), então ela responde ao CORS.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-hub-interno",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const TIPOS_DA_DONA = ["vendedora", "envios"];
const FLAGS: Record<string, { so_caixa: boolean; vendedora: boolean; gerente: boolean }> = {
  inteiro: { so_caixa: false, vendedora: false, gerente: false },
  envios: { so_caixa: true, vendedora: false, gerente: false },
  vendedora: { so_caixa: true, vendedora: true, gerente: false },
  gerente: { so_caixa: true, vendedora: false, gerente: true },
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405);

  // Chamada interna (do próprio banco, com a chave guardada em chaves_internas), da equipe logada
  // ou da dona do portal (a lojista administra a própria equipe: só Vendedora e Envios e caixa, só no portal dela).
  const interno = req.headers.get("x-hub-interno");
  let liberado = false;
  if (interno) {
    const adm = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await adm.from("chaves_internas").select("valor").eq("nome", "acesso").maybeSingle();
    liberado = !!data?.valor && data.valor.length >= 32 && data.valor === interno;
  }
  const corpo = await req.json().catch(() => ({}));
  const { email, nome, portal_id, equipe: daEquipe, funcao, tipo, pessoa_id, acao, user_id } = corpo;
  const usuario = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  let doEquipe = liberado;
  if (!liberado) {
    const { data: equipe } = await usuario.rpc("is_equipe");
    doEquipe = equipe === true;
    if (!doEquipe) {
      const { data: dono } = portal_id ? await usuario.rpc("dono_do_portal", { p: portal_id }) : { data: false };
      const podeDona = dono === true && daEquipe !== true && (acao === "desativar" || TIPOS_DA_DONA.includes(String(tipo)));
      if (!podeDona) return json({ erro: "Só a gestão da loja ou a equipe Magnética podem mexer nos acessos." }, 403);
    }
  }

  const admin = createClient(URL, SERVICO, { auth: { persistSession: false, autoRefreshToken: false } });

  // Desativar: a função do banco confere a permissão e tira o portal, o link fixo e o link da Lista da vez;
  // aqui o login fica bloqueado no Auth (a sessão aberta não renova).
  if (acao === "desativar") {
    const { data: r, error } = await usuario.rpc("acesso_desativar", { p_user: user_id, p_pessoa_tambem: corpo.pessoa_tambem !== false });
    if (error) return json({ erro: error.message }, 400);
    const { error: e2 } = await admin.auth.admin.updateUserById(String(user_id), { ban_duration: "876000h" });
    if (e2) return json({ erro: `Desativado no Hub, mas o login não foi bloqueado: ${e2.message}` }, 400);
    return json({ ok: true, ...(r as Record<string, unknown>) });
  }

  const e = String(email ?? "").trim().toLowerCase();
  if (!e.includes("@")) return json({ erro: "E-mail inválido." }, 400);
  if (tipo === "vendedora" && portal_id && !pessoa_id) return json({ erro: "Escolha de quem é este acesso (a pessoa do time)." }, 400);
  if (pessoa_id) {
    const { data: p } = await admin.from("loja_equipe").select("id").eq("id", pessoa_id).eq("portal_id", portal_id).maybeSingle();
    if (!p) return json({ erro: "Esta pessoa não é do time desta loja." }, 400);
  }
  // Senha simples de ler e digitar no celular: "Loja" + 6 números. A pessoa pode trocar depois em Conta.
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000;
  const senha = `Loja${n}`;
  let userId: string | undefined;
  const novo = await admin.auth.admin.createUser({ email: e, password: senha, email_confirm: true, user_metadata: { nome: nome ?? "" } });
  if (novo.data?.user) userId = novo.data.user.id;
  else {
    // Já tem conta: acha pelo link de entrada (não manda e-mail) e troca a senha, já confirmando o e-mail.
    const r = await admin.auth.admin.generateLink({ type: "magiclink", email: e });
    userId = r.data?.user?.id;
    if (!userId) return json({ erro: r.error?.message ?? novo.error?.message ?? "Não foi possível criar o acesso." }, 400);
    // Pelo portal de uma loja, nunca troca a senha de alguém da equipe.
    if (daEquipe !== true) {
      const { data: perfil } = await admin.from("perfis").select("papel, portal_id, desligado_de, so_caixa").eq("id", userId).maybeSingle();
      if (perfil?.papel === "equipe") return json({ erro: `${e} é da equipe e não pode ser ligado a um portal.` }, 400);
      // A dona só renova o acesso de quem é (ou foi) do portal dela, e nunca de quem vê o portal inteiro.
      if (!doEquipe) {
        const doPortal = perfil?.portal_id === portal_id || (!perfil?.portal_id && perfil?.desligado_de === portal_id);
        if (!doPortal) return json({ erro: `${e} já tem acesso em outro portal. Fale com a equipe Magnética.` }, 400);
        if (perfil?.portal_id === portal_id && !perfil?.so_caixa) return json({ erro: `${e} vê o portal inteiro: só a equipe Magnética mexe nesse acesso.` }, 400);
      }
    }
    // ban_duration "none": reativa quem tinha sido desativado.
    const { error } = await admin.auth.admin.updateUserById(userId, { password: senha, email_confirm: true, ban_duration: "none" });
    if (error) return json({ erro: error.message }, 400);
  }

  if (daEquipe === true) {
    const dados: Record<string, string | null> = { papel: "equipe", portal_id: null, funcao: funcao ? String(funcao).slice(0, 80) : null };
    if (nome) dados.nome = nome;
    await admin.from("perfis").update(dados).eq("id", userId);
  } else if (portal_id) {
    const dados: Record<string, unknown> = { portal_id, desligado_de: null, desligado_em: null, desligado_por: null };
    if (nome) dados.nome = nome;
    // Com o tipo, o acesso já nasce certo; vendedora nasce ligada à pessoa do time (sem isso ela não vê os números).
    if (tipo && FLAGS[String(tipo)]) Object.assign(dados, FLAGS[String(tipo)]);
    if (pessoa_id) {
      const { data: p } = await admin.from("loja_equipe").select("id").eq("id", pessoa_id).eq("portal_id", portal_id).maybeSingle();
      if (!p) return json({ erro: "Esta pessoa não é do time desta loja." }, 400);
      const { data: outro } = await admin.from("perfis").select("id").eq("equipe_id", pessoa_id).eq("portal_id", portal_id).neq("id", userId).limit(1);
      if ((outro ?? []).length) return json({ erro: "Esta pessoa já tem outro acesso ligado. Desative o outro antes." }, 400);
      dados.equipe_id = pessoa_id;
      await admin.from("loja_equipe").update({ ativo: true }).eq("id", pessoa_id);
    } else if (tipo === "vendedora") return json({ erro: "Escolha de quem é este acesso (a pessoa do time)." }, 400);
    await admin.from("perfis").update(dados).eq("id", userId);
  }
  return json({ email: e, senha, user_id: userId });
});
