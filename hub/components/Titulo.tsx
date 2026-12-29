"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Icone } from "@/components/Icone";

export function Titulo({ titulo, sub, voltar, aba }: { titulo: React.ReactNode; sub?: React.ReactNode; voltar?: { href: string; rotulo: string }; aba?: string }) {
  useEffect(() => {
    const t = aba ?? (typeof titulo === "string" ? titulo : "");
    document.title = t ? `${t} · magnética.hub` : "magnética.hub";
  }, [aba, titulo]);
  return (
    <div className="titulo-pagina">
      {voltar && (
        <Link className="voltar" href={voltar.href}>
          <Icone nome="back" tamanho={16} /> {voltar.rotulo}
        </Link>
      )}
      {/* O ponto em luz vermelha é da identidade; título que já termina em pontuação fica como está. */}
      <h1 className={typeof titulo === "string" && /[\p{L}\d)]$/u.test(titulo.trim()) ? "com-ponto" : undefined} style={{ marginTop: voltar ? 8 : 0 }}>{titulo}</h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}
