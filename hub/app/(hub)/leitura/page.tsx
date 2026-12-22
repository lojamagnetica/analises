"use client";

import { LeituraDaSemana } from "@/components/LeituraDaSemana";
import { Titulo } from "@/components/Titulo";
import { QuatroFrentes } from "@/components/QuatroFrentes";
import { usePortal } from "@/lib/hub";
import Link from "next/link";

/** A leitura da semana, num atalho do Início (antes ficava aberta no topo). */
export default function Leitura() {
  const { portal } = usePortal();
  return (
    <>
      <Titulo titulo="Leitura da semana" sub="Toda segunda de manhã chega aqui a leitura dos números da sua semana: o que eles mostram, as ações, a missão do time e as perguntas para você responder." />
      {/* O Diagnóstico da loja mora no Placar dos 90 dias, mas é a base da Análise Profunda: a Leitura leva direto a ele. */}
      <p className="aviso mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span>A base desta leitura é o Diagnóstico da loja: o retrato completo, de onde sai a Análise Profunda.</span>
        <Link className="btn s peq" href="/painel">Abrir o Diagnóstico da loja</Link>
      </p>
      <LeituraDaSemana />
      {/* Os números de agora, dos relatórios que a loja já mandou (os mesmos da equipe). */}
      <div className="secao mt">Seus números agora</div>
      <QuatroFrentes portalId={portal.id} comoLoja />
    </>
  );
}
