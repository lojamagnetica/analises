"use client";

// Link fixo da vendedora (/entrar?t=...): entra no app dela sem e-mail nem senha. O link não vence.
// Só entra quando a pessoa toca no botão: assim a prévia do WhatsApp não abre a sessão de ninguém.
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Simbolo } from "@/components/Simbolo";
import { supabaseBrowser } from "@/lib/supabase/client";

function Entrar() {
  const router = useRouter();
  const t = useSearchParams().get("t") ?? "";
  const linkOk = /^[0-9a-f-]{36}$/.test(t);
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState("");

  async function entrar() {
    if (entrando) return;
    setEntrando(true);
    setErro("");
    const sb = supabaseBrowser();
    const { data, error } = await sb.functions.invoke("entrar-link", { body: { t } });
    const hash = (data as { token_hash?: string } | null)?.token_hash;
    if (error || !hash) {
      let msg = "Este link não vale mais. Peça o seu link para a gestora.";
      try { const corpo = await (error as { context?: Response })?.context?.json(); if (corpo?.erro) msg = corpo.erro; } catch { /* mantém a mensagem */ }
      setEntrando(false);
      return setErro(msg);
    }
    const { error: e2 } = await sb.auth.verifyOtp({ type: "magiclink", token_hash: hash });
    if (e2) { setEntrando(false); return setErro("Não foi possível entrar agora. Toque de novo."); }
    router.replace("/");
  }

  if (!linkOk) return <div className="card">Este link não está completo. Peça o seu link para a gestora.</div>;
  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Seu app da loja</h2>
      <p className="mudo">Este link é só seu e não vence. Toque para entrar.</p>
      <button className="btn p" type="button" onClick={entrar} disabled={entrando}>{entrando ? "Entrando…" : "Entrar"}</button>
      {erro && <div className="aviso mt">{erro}</div>}
      <p className="ajuda mt">Dica: depois de entrar, salve na tela inicial do celular para abrir com um toque.</p>
    </div>
  );
}

export default function PaginaEntrar() {
  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: "24px 16px" }}>
      <div className="linha" style={{ gap: 10, marginBottom: 16 }}><Simbolo tamanho={28} /><b>magnética.hub</b></div>
      <Suspense fallback={<div className="carregando">Carregando…</div>}><Entrar /></Suspense>
    </main>
  );
}
