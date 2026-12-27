"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ROTA } from "@/lib/calendario2027";
import { Carregando } from "@/lib/hub";

/** Endereço antigo de um módulo: abre o mesmo módulo dentro do 04.2. */
export default function Antigo() {
  const router = useRouter();
  useEffect(() => { router.replace(`${ROTA}/modulo${location.search}`); }, [router]);
  return <Carregando />;
}
