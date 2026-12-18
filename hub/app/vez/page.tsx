"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Simbolo } from "@/components/Simbolo";
import { VezPainel } from "@/components/VezPainel";
import { vezAcesso, vezCriarSenha, vezEntrarSenha, vezRecuperarSenha, type AcessoVez } from "@/lib/vez";
import { exibirLoja } from "@/lib/nome-loja";

function Vez() {
  const link = useSearchParams().get("t") ?? "";
  const linkOk = /^[0-9a-f-]{36}$/.test(link);
  const guardada = `vez-chave:${link}`;
  const [chave, setChave] = useState<string | null | undefined>(undefined);
  const [acesso, setAcesso] = useState<AcessoVez | null | undefined>(undefined);
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  // A palavra de recuperação: criada junto com a senha; com ela, a própria vendedora cria outra senha se esquecer.
  const [palavra, setPalavra] = useState("");
  const [esqueci, setEsqueci] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    let c: string | null = null;
    try { c = localStorage.getItem(guardada); } catch { /* sem armazenamento */ }
    setChave(c);
    if (!c && linkOk) vezAcesso(link).then(setAcesso).catch(() => setAcesso(null));
    if (!linkOk) setAcesso(null);
  }, [guardada, link, linkOk]);
  const sair = useCallback(() => { try { localStorage.removeItem(guardada); } catch { /* */ } setChave(null); if (linkOk) vezAcesso(link).then(setAcesso).catch(() => setAcesso(null)); }, [guardada, link, linkOk]);

  if (chave === undefined) return <div className="carregando">Carregando…</div>;
  if (chave) return <VezPainel token={chave} perdeu={sair} />;
  if (acesso === undefined) return <div className="carregando">Carregando…</div>;
  if (!acesso) return <div className="card">Este link não vale mais. Peça o seu link para a gestora.</div>;
  // loja com o link sem senha: o próprio link abre o painel (quem tem senha também pode usar a senha em outro aparelho)
  if (acesso.sem_senha) return <VezPainel token={link} perdeu={sair} />;
  const criar = !acesso.tem_senha;
  const novaSenha = criar || esqueci;
  const enviar = async () => {
    setErro("");
    if (esqueci && palavra.trim().length < 3) { setErro("Digite a sua palavra de recuperação."); return; }
    if (senha.trim().length < 4) { setErro("A senha precisa ter pelo menos 4 números ou letras."); return; }
    if (novaSenha && senha !== senha2) { setErro("As duas senhas não estão iguais."); return; }
    if (criar && palavra.trim().length < 3) { setErro("Escolha uma palavra de recuperação com pelo menos 3 letras."); return; }
    setEnviando(true);
    try {
      const c = criar ? await vezCriarSenha(link, senha, palavra) : esqueci ? await vezRecuperarSenha(link, palavra, senha) : await vezEntrarSenha(link, senha);
      try { localStorage.setItem(guardada, c); } catch { /* sem armazenamento: pede a senha de novo na próxima vez */ }
      setChave(c);
    } catch (e) { setErro((e as Error).message); } finally { setEnviando(false); }
  };
  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h1 style={{ margin: "0 0 6px", fontSize: "var(--fs-numero-p)" }}>Oi, {acesso.nome}!</h1>
      {criar
        ? <p style={{ marginTop: 0 }}>Este é o seu acesso ao Hub{acesso.loja ? `, da ${exibirLoja(acesso.loja)}` : ""}: os seus números, o objetivo do dia e a Lista da vez. <b>Crie a sua senha</b> para entrar. Depois, neste celular, você não precisa digitar de novo.</p>
        : esqueci ? <p style={{ marginTop: 0 }}>Digite a sua palavra de recuperação e crie uma senha nova. Os outros celulares saem e entram de novo com a senha nova.</p>
        : <p style={{ marginTop: 0 }}>Digite a sua senha para entrar neste celular. Depois ele fica conectado.</p>}
      <form onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        {esqueci && <>
          <label className="rotulo">Sua palavra de recuperação</label>
          <input type="text" autoComplete="off" autoCapitalize="none" value={palavra} onChange={(e) => setPalavra(e.target.value)} style={{ width: "100%", fontSize: "var(--fs-cartao)" }} autoFocus />
        </>}
        <label className="rotulo">{novaSenha ? "Crie a sua senha (pelo menos 4 números ou letras)" : "Sua senha"}</label>
        <input type="password" inputMode="text" autoComplete={novaSenha ? "new-password" : "current-password"} value={senha} onChange={(e) => setSenha(e.target.value)} style={{ width: "100%", fontSize: "var(--fs-cartao)" }} autoFocus={!esqueci} />
        {novaSenha && <>
          <label className="rotulo">Repita a senha</label>
          <input type="password" autoComplete="new-password" value={senha2} onChange={(e) => setSenha2(e.target.value)} style={{ width: "100%", fontSize: "var(--fs-cartao)" }} />
        </>}
        {criar && <>
          <label className="rotulo">Palavra de recuperação</label>
          <input type="text" autoComplete="off" autoCapitalize="none" value={palavra} onChange={(e) => setPalavra(e.target.value)} placeholder="Ex.: o nome do seu bichinho" style={{ width: "100%", fontSize: "var(--fs-cartao)" }} />
          <p className="ajuda" style={{ margin: "4px 0 0" }}>Uma palavra só sua, fácil de lembrar. Se esquecer a senha, é com ela que você cria outra, sem precisar de ninguém.</p>
        </>}
        {erro && <div className="aviso mt">{erro}</div>}
        <button className="btn p mt" type="submit" disabled={enviando} style={{ width: "100%", fontSize: "var(--fs-cartao)", padding: 14 }}>{enviando ? "Entrando…" : criar ? "Criar senha e entrar" : esqueci ? "Criar senha nova e entrar" : "Entrar"}</button>
      </form>
      {!criar && !esqueci && (acesso.tem_palavra
        ? <button type="button" className="link-loja mt" onClick={() => { setEsqueci(true); setErro(""); setSenha(""); setSenha2(""); }}>Esqueci a senha</button>
        : <p className="ajuda" style={{ marginBottom: 0 }}>Esqueceu a senha? Você ainda não criou a palavra de recuperação: peça para a gestora zerar a senha e crie outra no próximo acesso.</p>)}
      {esqueci && <button type="button" className="link-loja mt" onClick={() => { setEsqueci(false); setErro(""); setPalavra(""); }}>Voltar e entrar com a senha</button>}
    </div>
  );
}


export default function PaginaVez() {
  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: "20px 16px 40px" }}>
      <div className="linha" style={{ gap: 10, marginBottom: 14 }}><Simbolo tamanho={26} /><b>magnética.hub</b></div>
      <Suspense fallback={<div className="carregando">Carregando…</div>}><Vez /></Suspense>
    </main>
  );
}
