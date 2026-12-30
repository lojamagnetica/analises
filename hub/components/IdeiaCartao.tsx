"use client";

import Link from "next/link";
import { useState } from "react";
import { hoje } from "@/lib/formato";
import { postDaIdeia, type Ideia } from "@/lib/instagram";

/** Uma ideia da análise: escolhe o dia e ela entra na programação, pronta para ajustar. */
export function IdeiaCartao({ ideia, portalId, hora, loja }: { ideia: Ideia; portalId: string; hora: string; loja: string | null }) {
  const [escolhendo, setEscolhendo] = useState(false);
  const [data, setData] = useState(hoje());
  const [criando, setCriando] = useState(false);
  const [post, setPost] = useState<{ id: string; data: string } | null>(null);
  const [erro, setErro] = useState("");
  const criar = async () => {
    setErro(""); setCriando(true);
    try { setPost({ id: await postDaIdeia(ideia, portalId, data, hora, loja), data }); setEscolhendo(false); }
    catch (e) { setErro((e as Error).message); }
    setCriando(false);
  };
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
      <span className="selo espera">{ideia.formato}</span>
      <b>{ideia.titulo}</b>
      <p style={{ margin: "0 0 6px" }}>{ideia.texto}</p>
      <div className="linha" style={{ gap: 6, marginTop: "auto" }}>
        {post ? (
          <><small className="mudo">✓ Na programação, dia {post.data.slice(8)}/{post.data.slice(5, 7)}</small><Link className="btn s peq" href={`/conteudo/post?id=${post.id}`}>Abrir o post</Link></>
        ) : escolhendo ? (
          <>
            <input type="date" value={data} min={hoje()} onChange={(e) => setData(e.target.value)} style={{ maxWidth: 170 }} aria-label="Dia do post" />
            <button type="button" className="btn p peq" disabled={criando || !data} onClick={criar}>{criando ? "Criando…" : "Criar o post"}</button>
            <button type="button" className="btn s peq" onClick={() => setEscolhendo(false)}>Cancelar</button>
          </>
        ) : <button type="button" className="btn p peq" onClick={() => setEscolhendo(true)}>Virar post</button>}
      </div>
      {erro && <div className="aviso">{erro}</div>}
    </div>
  );
}
