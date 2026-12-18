"use client";

import { useEffect, useState } from "react";
import { resolverErro } from "@/lib/erro-versao";

/** Erro que derruba o Hub inteiro: se for só versão nova publicada, recarrega na hora; senão explica em português. */
export default function ErroGeral({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Enquanto confere se é só versão nova publicada, mostra "Abrindo…" (sem a tela de erro).
  const [conferindo, setConferindo] = useState(true);
  useEffect(() => { let vivo = true; resolverErro(error).then((r) => { if (!r && vivo) { console.error(error); setConferindo(false); } }); return () => { vivo = false; }; }, [error]);
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "Poppins, Arial, sans-serif", background: "#FBF8F5", color: "#1C100C", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        {conferindo ? <p>Abrindo…</p> : (
          <div style={{ maxWidth: 420, padding: 24 }}>
            <h1 style={{ fontSize: "var(--fs-numero-p)" }}>Esta página não abriu</h1>
            <p>Tente de novo. Se continuar, fale com a Camilla e diga em qual página aconteceu.</p>
            <p style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => reset()}>Tentar de novo</button>
              <button type="button" onClick={() => location.reload()}>Recarregar</button>
            </p>
          </div>
        )}
      </body>
    </html>
  );
}
