"use client";

// Gestão de Clientes entrou em Lojas (fusão de 23/12/2026): CS, plano, Placar, fundamentos, termômetro, contrato,
// os números do período e o "+ Nova cliente" estão lá. Quem abrir o endereço antigo vai para Lojas.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Carregando } from "@/lib/hub";

export default function GestaoDeClientes() {
  const router = useRouter();
  useEffect(() => { router.replace("/equipe/lojas"); }, [router]);
  return <Carregando />;
}
