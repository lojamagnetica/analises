"use client";

// Pessoas na visão da equipe Magnética por loja: Lista da vez, mensagem × compra e carteira do time nos últimos 7 dias.
import Link from "next/link";
import { useDados } from "@/lib/hub";
import { hoje } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";
import { buscarLeituraTime, frasePessoas } from "@/lib/area-equipe";

export function FrasePessoas({ portalId }: { portalId: string }) {
  const hj = hoje();
  const { dados } = useDados(() => buscarLeituraTime(portalId, somarDias(hj, -6), hj).catch(() => []), [portalId, hj]);
  const frase = dados ? frasePessoas(dados) : null;
  if (!frase) return null;
  return (
    <div className="aviso mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
      <span><b>Pessoas, últimos 7 dias:</b> {frase}.</span>
      <Link className="link-loja" href={`/time?portal=${portalId}`}>Abrir a Área da equipe</Link>
    </div>
  );
}
