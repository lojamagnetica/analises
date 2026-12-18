"use client";

import { LeituraDaSemana } from "@/components/LeituraDaSemana";
import { Titulo } from "@/components/Titulo";
import { QuatroFrentes } from "@/components/QuatroFrentes";
import { usePortal } from "@/lib/hub";

/** A leitura da semana, num atalho do Início (antes ficava aberta no topo). */
export default function Leitura() {
  const { portal } = usePortal();
  return (
    <>
      <Titulo titulo="Leitura da semana" sub="Toda segunda de manhã chega aqui a leitura dos números da sua semana: o que eles mostram, as ações, a missão do time e as perguntas para você responder." />
      <LeituraDaSemana />
      {/* Os números de agora, dos relatórios que a loja já mandou (os mesmos da equipe). */}
      <div className="secao mt">Seus números agora</div>
      <QuatroFrentes portalId={portal.id} comoLoja />
    </>
  );
}
