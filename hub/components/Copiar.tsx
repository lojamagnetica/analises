"use client";

import { useState } from "react";
import { Icone } from "@/components/Icone";

export function Copiar({ texto, rotulo = "Copiar", leve }: { texto: string; rotulo?: string; /** Botão secundário, quando a tela já tem outro em destaque. */ leve?: boolean }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className={`btn ${leve ? "s" : "p"} peq`}
      onClick={async () => {
        try { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* sem permissão */ }
      }}
    >
      <Icone nome={ok ? "check" : "copy"} /> {ok ? "Copiado" : rotulo}
    </button>
  );
}
