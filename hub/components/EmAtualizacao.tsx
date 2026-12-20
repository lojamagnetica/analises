"use client";

// Selo "⟳ Em atualização": aparece ao lado do bloco quando a equipe liga a superfície (Equipe › Selos de atualização).
// Não esconde o dado. Some sozinho quando a equipe desliga.
import { useEffect, useState } from "react";
import { useLojaFocoDe } from "@/lib/hub";
import { buscarMarcas, marcaAtiva, ouvirMarcas, type Marca } from "@/lib/em-atualizacao";

export function EmAtualizacao({ portalId, superficie, style }: { portalId: string | null | undefined; superficie: string; style?: React.CSSProperties }) {
  const loja = useLojaFocoDe(portalId ?? "");
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [versao, setVersao] = useState(0);
  useEffect(() => ouvirMarcas(() => setVersao((v) => v + 1)), []);
  useEffect(() => {
    let vivo = true;
    if (portalId) buscarMarcas(portalId).then((m) => { if (vivo) setMarcas(m); });
    return () => { vivo = false; };
  }, [portalId, versao]);
  const m = portalId ? marcaAtiva(marcas, superficie, loja) : null;
  if (!m) return null;
  return (
    <span className="selo-atualizacao" data-superficie={superficie} role="status"
      title={m.nota ? `Em atualização: ${m.nota}` : "Este número está sendo corrigido pela equipe. Ele continua aqui enquanto isso."} style={style}>
      <span aria-hidden className="selo-atualizacao-giro">⟳</span> Em atualização
    </span>
  );
}
