"use client";

// O Guia das marcas deixou de existir (mapa final, G1, 22/12/2026): não migra para área nenhuma.
// Os dados ficam guardados; quem abrir o endereço antigo vai para a Área da equipe.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Carregando } from "@/lib/hub";

export default function GuiaDasMarcas() {
  const router = useRouter();
  useEffect(() => { router.replace("/time"); }, [router]);
  return <Carregando />;
}
