"use client";

// O Painel da empresa saiu (fusão de 23/12/2026): a tela inicial da equipe é a Entregas (Plano de acompanhamento 2026).
// Os blocos foram para as telas donas: faturamento e ativas por plano no Financeiro, comercial do mês no Comercial,
// renovações como filtro em Lojas, aniversários no Meu dia; os contadores de execução ficam só no Meu dia.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Carregando } from "@/lib/hub";

export default function Inicio() {
  const router = useRouter();
  useEffect(() => { router.replace("/empresa/plano-2026"); }, [router]);
  return <Carregando />;
}
