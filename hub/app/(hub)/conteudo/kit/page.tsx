"use client";

// O "Kit da marca" virou a página Marca (Minha loja), fonte única da identidade da loja. O endereço antigo leva para lá.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Carregando } from "@/lib/hub";

export default function KitDaMarca() {
  const router = useRouter();
  useEffect(() => { router.replace("/conteudo/montador"); }, [router]);
  return <Carregando />;
}
