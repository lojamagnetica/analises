"use client";

// Envios: só para quem não enxerga as áreas (onboarding e acesso Envios e caixa) e para a vendedora.
// Na loja completa, cada relatório sobe na área dona do dado (mapa final, G1): este endereço leva a Caixa › Semana e mês.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { EnviosOuSemana } from "@/components/EnviosOuSemana";
import { Carregando, usePortal } from "@/lib/hub";
import { emOnboarding } from "@/lib/entrada";

export default function Envios() {
  const { vendedora, soCaixa, entrada } = usePortal();
  const router = useRouter();
  const lojaCompleta = !vendedora && !soCaixa && !emOnboarding(entrada);
  useEffect(() => { if (lojaCompleta) router.replace(`/gestao/semana${window.location.hash || ""}`); }, [lojaCompleta, router]);
  return lojaCompleta ? <Carregando /> : <EnviosOuSemana />;
}
