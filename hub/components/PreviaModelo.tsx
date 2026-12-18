"use client";

// Prévia de um modelo da biblioteca, vestido com uma marca (a da loja ou a de exemplo), só para ver.
import { useEffect, useRef, useState } from "react";
import { guardarHtml, htmlDoModelo, montarNoFrame, valoresPadrao, type Modelo } from "@/lib/modelos";
import { vestirHtml } from "@/lib/avisos";
import type { Identidade } from "@/lib/montador";

/** Marca de exemplo da revisão: mostra o modelo montado com uma marca que não é a do design original. */
const logoExemplo = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160"><text x="240" y="105" font-family="Georgia, serif" font-size="74" font-style="italic" text-anchor="middle" fill="#7A2E3A">sua marca</text></svg>')}`;
export const MARCA_EXEMPLO: Identidade = { cores: { fundo: "#F4EDE4", apoio: "#E6D3C3", destaque: "#7A2E3A", texto: "#2B1D17" }, logo_img: logoExemplo, letra_apoio: "poppins" };

export function PreviaModelo({ modelo, marca, largura = 320 }: { modelo: Modelo; marca: Identidade | null; largura?: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [erro, setErro] = useState("");
  const escala = largura / modelo.largura;
  useEffect(() => {
    let vivo = true;
    htmlDoModelo(modelo).then((h) => {
      if (!vivo || !frame.current) return;
      const vestido = vestirHtml(h, marca);
      guardarHtml(`previa:${modelo.id}`, vestido);
      return montarNoFrame(frame.current, vestido, modelo, valoresPadrao(modelo));
    }).catch((e) => setErro((e as Error).message));
    return () => { vivo = false; };
  }, [modelo, marca]);
  if (erro) return <div className="card mudo" style={{ width: largura }}>{erro}</div>;
  return (
    <div style={{ width: largura, height: modelo.altura * escala, overflow: "hidden", borderRadius: 14, boxShadow: "var(--sombra)", background: "var(--soft)" }}>
      <iframe ref={frame} title={`Prévia: ${modelo.nome}`} style={{ width: modelo.largura, height: modelo.altura, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0", pointerEvents: "none" }} />
    </div>
  );
}
