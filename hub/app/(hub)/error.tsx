"use client";

import { useEffect, useState } from "react";
import { resolverErro } from "@/lib/erro-versao";

/** Erro numa página do Hub: versão nova publicada recarrega na hora; erro de verdade aparece em português, com o caminho de volta. */
export default function ErroPagina({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Enquanto confere se é só versão nova publicada, mostra "Abrindo…" (sem a tela de erro).
  const [conferindo, setConferindo] = useState(true);
  useEffect(() => { let vivo = true; resolverErro(error).then((r) => { if (!r && vivo) { console.error(error); setConferindo(false); } }); return () => { vivo = false; }; }, [error]);
  if (conferindo) return <p className="mudo">Abrindo…</p>;
  return (
    <div className="card">
      <h2>Esta página não abriu</h2>
      <p>Tente de novo. Se continuar, fale com a Camilla e diga em qual página aconteceu.</p>
      <p className="mudo" style={{ fontSize: "var(--fs-legenda)" }}>{error.message}</p>
      <div className="linha" style={{ gap: 8 }}>
        <button type="button" className="btn p" onClick={() => reset()}>Tentar de novo</button>
        <button type="button" className="btn s" onClick={() => location.reload()}>Recarregar a página</button>
      </div>
    </div>
  );
}
