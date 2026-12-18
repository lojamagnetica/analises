"use client";

// Ver a imagem grande, sem baixar: tela cheia com anterior/próximo (setas, teclado e arrastar para o lado)
// e um toque na imagem para aproximar (depois é só arrastar para ver os detalhes).
import { useEffect, useRef, useState } from "react";

export type ItemAmpliar = { src: string; video?: boolean; nome?: string };

export function Ampliar({ itens, indice, aoMudar, aoBaixar }: {
  itens: ItemAmpliar[]; indice: number | null; aoMudar: (i: number | null) => void; aoBaixar?: (i: number) => void;
}) {
  const [perto, setPerto] = useState(false);
  const toque = useRef<number | null>(null);
  const ir = (d: number) => { if (indice === null) return; const n = indice + d; if (n >= 0 && n < itens.length) { setPerto(false); aoMudar(n); } };

  useEffect(() => {
    if (indice === null) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoMudar(null);
      if (e.key === "ArrowRight") ir(1);
      if (e.key === "ArrowLeft") ir(-1);
    };
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", tecla); document.body.style.overflow = antes; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice, itens.length]);

  if (indice === null || !itens[indice]) return null;
  const it = itens[indice];
  const seta = (lado: "Anterior" | "Próximo", d: number, off: boolean) => (
    <button type="button" aria-label={lado} disabled={off} onClick={(e) => { e.stopPropagation(); ir(d); }}
<<<<<<< HEAD
      style={{ background: "none", border: 0, color: "#fff", fontSize: 44, lineHeight: 1, cursor: "pointer", opacity: off ? 0.2 : 1, padding: "0 6px", flex: "none" }}>{d < 0 ? "‹" : "›"}</button>
=======
      style={{ background: "none", border: 0, color: "var(--escuro-texto)", fontSize: 44, lineHeight: 1, cursor: "pointer", opacity: off ? 0.2 : 1, padding: "0 6px", flex: "none" }}>{d < 0 ? "‹" : "›"}</button>
>>>>>>> origin/main
  );

  return (
    <div role="dialog" aria-modal="true" aria-label={`Imagem ${indice + 1} de ${itens.length}`} onClick={() => aoMudar(null)}
<<<<<<< HEAD
      style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(8,8,8,.94)", display: "flex", flexDirection: "column", padding: "52px 8px 14px" }}>
      <div style={{ position: "absolute", top: 16, left: 0, right: 0, textAlign: "center", color: "#fff", fontSize: 14 }}>
        {itens.length > 1 ? `${indice + 1} de ${itens.length}` : ""}{it.nome ? `${itens.length > 1 ? " · " : ""}${it.nome}` : ""}
      </div>
      <button type="button" onClick={() => aoMudar(null)} aria-label="Fechar"
        style={{ position: "absolute", top: 6, right: 12, background: "none", border: 0, color: "#fff", fontSize: 34, cursor: "pointer" }}>×</button>
=======
      style={{ position: "fixed", inset: 0, zIndex: 2000, background: "color-mix(in srgb, var(--escuro-fundo) 94%, transparent)", display: "flex", flexDirection: "column", padding: "52px 8px 14px" }}>
      <div style={{ position: "absolute", top: 16, left: 0, right: 0, textAlign: "center", color: "var(--escuro-texto)", fontSize: 14 }}>
        {itens.length > 1 ? `${indice + 1} de ${itens.length}` : ""}{it.nome ? `${itens.length > 1 ? " · " : ""}${it.nome}` : ""}
      </div>
      <button type="button" onClick={() => aoMudar(null)} aria-label="Fechar"
        style={{ position: "absolute", top: 6, right: 12, background: "none", border: 0, color: "var(--escuro-texto)", fontSize: 34, cursor: "pointer" }}>×</button>
>>>>>>> origin/main
      <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", gap: 4 }} onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => { toque.current = perto ? null : e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (toque.current === null) return; const dx = e.changedTouches[0].clientX - toque.current; if (Math.abs(dx) > 60) ir(dx < 0 ? 1 : -1); toque.current = null; }}>
        {itens.length > 1 && seta("Anterior", -1, indice === 0)}
        <div style={{ flex: 1, height: "100%", overflow: perto ? "auto" : "hidden", display: "flex", alignItems: perto ? "flex-start" : "center", justifyContent: perto ? "flex-start" : "center" }}>
          {it.video
            ? <video src={it.src} controls playsInline autoPlay style={{ maxWidth: "100%", maxHeight: "100%", borderRadius: 6, background: "#000" }} />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={it.src} alt={it.nome ?? `Imagem ${indice + 1}`} onClick={() => setPerto(!perto)} title={perto ? "Afastar" : "Aproximar"}
                style={perto
                  ? { width: "200%", maxWidth: "none", cursor: "zoom-out", borderRadius: 4 }
                  : { maxWidth: "100%", maxHeight: "100%", objectFit: "contain", cursor: "zoom-in", borderRadius: 6 }} />}
        </div>
        {itens.length > 1 && seta("Próximo", 1, indice === itens.length - 1)}
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 10 }} onClick={(e) => e.stopPropagation()}>
<<<<<<< HEAD
        {!it.video && <button type="button" className="btn s peq" style={{ color: "#fff", borderColor: "rgba(255,255,255,.6)", background: "transparent" }} onClick={() => setPerto(!perto)}>{perto ? "Afastar" : "Aproximar"}</button>}
=======
        {!it.video && <button type="button" className="btn s peq" style={{ color: "var(--escuro-texto)", borderColor: "rgba(255,255,255,.6)", background: "transparent" }} onClick={() => setPerto(!perto)}>{perto ? "Afastar" : "Aproximar"}</button>}
>>>>>>> origin/main
        {aoBaixar && <button type="button" className="btn p peq" onClick={() => aoBaixar(indice)}>Baixar</button>}
      </div>
    </div>
  );
}
