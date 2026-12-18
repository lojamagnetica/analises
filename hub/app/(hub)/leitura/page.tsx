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
      <Titulo titulo="Leitura da semana" sub="Toda segunda a Camilla lê os números da sua semana e deixa aqui o que eles mostram e as ações para a semana." />
      <LeituraDaSemana />
      {/* Os números de agora, dos relatórios que a loja já mandou (os mesmos da equipe). */}
      <div className="secao mt">Seus números agora</div>
      <QuatroFrentes portalId={portal.id} comoLoja />
    </>
  );
}
