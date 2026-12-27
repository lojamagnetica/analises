"use client";

// Prévia de um modelo da biblioteca, vestido com uma marca (a da loja ou a de exemplo), só para ver.
import { useEffect, useRef, useState } from "react";
import { coresTrocadas, guardarHtml, htmlDoModelo, montarNoFrame, trocarCores, valoresPadrao, type Modelo } from "@/lib/modelos";
import { vestirHtml } from "@/lib/avisos";
import type { Identidade } from "@/lib/montador";

/** Marca de exemplo da revisão: mostra o modelo montado com uma marca que não é a do design original. */
const logoExemplo = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="160"><text x="240" y="105" font-family="Georgia, serif" font-size="74" font-style="italic" text-anchor="middle" fill="#7A2E3A">sua marca</text></svg>')}`;
export const MARCA_EXEMPLO: Identidade = { cores: { fundo: "#F4EDE4", apoio: "#E6D3C3", destaque: "#7A2E3A", texto: "#2B1D17" }, logo_img: logoExemplo, letra_apoio: "poppins" };

/** Fotos de exemplo da revisão: cada slot de foto ganha uma "foto da loja", para ver o que acontece quando a loja troca as fotos. */
const TONS = [["#8C6A5A", "#C9A894"], ["#5F6F68", "#A9B8AE"], ["#6B5B7A", "#B7A9C4"], ["#7A6A4F", "#C8B98F"]];
const fotoExemplo = (i: number) => {
  const [a, b] = TONS[i % TONS.length];
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="750" fill="url(#g)"/><text x="300" y="390" font-family="Arial, sans-serif" font-size="44" fill="#ffffff" fill-opacity=".85" text-anchor="middle">foto da loja ${i + 1}</text></svg>`)}`;
};
const comFotosDeTeste = (m: Modelo) => {
  const v = valoresPadrao(m); let i = 0;
  for (const c of m.campos) if (c.tipo === "foto") v[c.chave] = fotoExemplo(i++);
  return v;
};

export function PreviaModelo({ modelo, marca, largura = 320, fotosDeTeste = false, valores }: { modelo: Modelo; marca: Identidade | null; largura?: number; fotosDeTeste?: boolean; valores?: Record<string, string> }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [erro, setErro] = useState("");
  const escala = largura / modelo.largura;
  useEffect(() => {
    let vivo = true;
    htmlDoModelo(modelo).then((h) => {
      if (!vivo || !frame.current) return;
      const vestido = vestirHtml(h, marca);
      guardarHtml(`previa:${modelo.id}`, vestido);
      // Textos do carrossel (modelos_carrossel.textos) por cima dos do modelo, sem mudar a peça original.
      const v = { ...(fotosDeTeste ? comFotosDeTeste(modelo) : valoresPadrao(modelo)), ...(valores ?? {}) };
      return montarNoFrame(frame.current, trocarCores(vestido, coresTrocadas(vestido, v)), modelo, v);
    }).catch((e) => setErro((e as Error).message));
    return () => { vivo = false; };
  }, [modelo, marca, fotosDeTeste, JSON.stringify(valores ?? {})]); // eslint-disable-line react-hooks/exhaustive-deps
  if (erro) return <div className="card mudo" style={{ width: largura }}>{erro}</div>;
  return (
    <div style={{ width: largura, height: modelo.altura * escala, overflow: "hidden", borderRadius: 14, boxShadow: "var(--sombra)", background: "var(--soft)" }}>
      <iframe ref={frame} title={`Prévia: ${modelo.nome}`} style={{ width: modelo.largura, height: modelo.altura, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0", pointerEvents: "none" }} />
    </div>
  );
}
