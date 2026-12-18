"use client";

import { ContratoFoco } from "@/components/ContratoFoco";
import { Titulo } from "@/components/Titulo";

// Contrato de Foco: o resultado nº 1 dos próximos 90 dias (o mesmo quadro do Diagnóstico da loja), num lugar só no menu.
export default function Foco() {
  return (
    <>
      <Titulo titulo="Contrato de Foco" sub="O resultado nº 1 da sua loja nos próximos 90 dias, o número que vamos acompanhar e os fundamentos que estamos trabalhando." />
      <ContratoFoco />
    </>
  );
}
