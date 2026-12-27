"use client";

import { Suspense } from "react";
import { MontadorDaLoja } from "@/components/MontadorDaLoja";
import { Carregando } from "@/lib/hub";

export default function MontadorConteudo() {
  return <Suspense fallback={<Carregando />}><MontadorDaLoja /></Suspense>;
}
