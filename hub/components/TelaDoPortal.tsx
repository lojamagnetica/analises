"use client";

import { useEffect, useRef, useState } from "react";
import { BASE } from "@/lib/config";

/** A tela de verdade do portal da cliente (menu, topo e página), do tamanho de um computador, encaixada no slide.
 *  Fica em modo demonstração: as etapas abrem todas e nada é salvo. */
export function TelaDoPortal({ portalId, caminho, altura = 860 }: { portalId: string; caminho: string; altura?: number }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.7);
  const L = 1360, A = altura;
  useEffect(() => {
    const medir = () => { const w = caixa.current?.clientWidth ?? 0; if (w) setEscala(Math.min(1, w / L)); };
    medir();
    const ro = new ResizeObserver(medir);
    if (caixa.current) ro.observe(caixa.current);
    return () => ro.disconnect();
  }, []);
  const sep = caminho.includes("?") ? "&" : "?";
  const url = `${BASE}${caminho}${sep}verComoLoja=${portalId}&demo=1`;
  return (
    <div ref={caixa} style={{ width: "100%", height: A * escala, overflow: "hidden", borderRadius: 14, border: "1px solid var(--line)", boxShadow: "0 8px 24px rgba(0,0,0,.12)", background: "#fff" }}>
      <iframe key={url} src={url} title="Tela do portal" style={{ width: L, height: A, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0" }} />
    </div>
  );
}


/** O portal da cliente num celular, já na página certa: é como a loja usa no dia a dia. Modo demonstração. */
export function CelularDoPortal({ portalId, caminho, largura = 290 }: { portalId: string; caminho: string; largura?: number }) {
  const sep = caminho.includes("?") ? "&" : "?";
  const url = `${BASE}${caminho}${sep}verComoLoja=${portalId}&demo=1`;
  const escala = (largura - 20) / 390;
  return (
    <div style={{ width: largura, height: Math.round(844 * escala) + 20, borderRadius: 38, border: "10px solid var(--escuro-fundo)", overflow: "hidden", background: "#fff", boxShadow: "0 18px 40px rgba(0,0,0,.22)", flexShrink: 0 }}>
      <iframe key={url} src={url} title="Hub no celular" style={{ width: 390, height: 844, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0" }} />
    </div>
  );
}
