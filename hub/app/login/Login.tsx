"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { BASE } from "@/lib/config";

export function Login({ erroInicial }: { erroInicial?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(erroInicial ? { ok: false, texto: erroInicial } : null);
  const [enviando, setEnviando] = useState(false);
  // O endereço que a equipe manda já traz o e-mail (?email=): a pessoa só digita a senha.
  useEffect(() => {
    try { const e = new URLSearchParams(location.search).get("email"); if (e) setEmail(e); } catch { /* sem endereço */ }
  }, []);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password: senha });
    setEnviando(false);
    if (error) return setMsg({ ok: false, texto: "E-mail ou senha incorretos." });
    // Quem veio do app das Conversas volta para ele, não para o Hub.
    let volta = "/";
    try { const v = localStorage.getItem("lm_depois_login"); if (v && v.startsWith("/") && !v.startsWith("//")) volta = v; localStorage.removeItem("lm_depois_login"); } catch { /* sem armazenamento */ }
    router.replace(volta);
  }

  // Esqueci a senha: a própria pessoa recebe no e-mail um link que entra e abre "Crie a sua senha" (Conta).
  async function esqueciSenha() {
    if (!email) return setMsg({ ok: false, texto: "Digite o seu e-mail primeiro e toque de novo em \"Esqueci a senha\"." });
    setEnviando(true);
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}${BASE}/auth/confirm/?next=${encodeURIComponent("/conta?senha=1")}` },
    });
    setEnviando(false);
    setMsg(
      error
        ? { ok: false, texto: "Não encontramos esse e-mail. Confira se digitou certo. Se você entra por um link fixo, use o seu link." }
        : { ok: true, texto: "Pronto! Abra o e-mail que acabamos de mandar e toque no link: você entra e cria uma senha nova." },
    );
  }

  return (
    <form className="card" onSubmit={entrar}>
      <h1>Entrar</h1>
      <p className="mudo">Digite o seu e-mail e a sua senha.</p>
      <label className="rotulo" htmlFor="email">E-mail</label>
      <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label className="rotulo" htmlFor="senha">Senha</label>
      <input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      {msg && <div className={`aviso mt ${msg.ok ? "ok" : ""}`}>{msg.texto}</div>}
      <div className="linha mt">
        <button className="btn p" disabled={enviando || !senha} type="submit">Entrar</button>
      </div>
      <button className="link-loja" disabled={enviando} type="button" onClick={esqueciSenha} style={{ fontSize: "var(--fs-texto-p)", marginTop: 14 }}>
        Esqueci a senha
      </button>
      <p className="mudo" style={{ fontSize: "var(--fs-apoio)", marginTop: 6 }}>
        Mandamos um link para o seu e-mail: você entra e cria uma senha nova, na hora.
      </p>
    </form>
  );
}
