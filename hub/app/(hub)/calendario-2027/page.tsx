"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ROTA } from "@/lib/calendario2027";
import { Carregando } from "@/lib/hub";

/** Endereço antigo: o programa mora no fundamento 04.2 do Club. */
export default function Antigo() {
  const router = useRouter();
  useEffect(() => { router.replace(ROTA); }, [router]);
  return <Carregando />;
}
