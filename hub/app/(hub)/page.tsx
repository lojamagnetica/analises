"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Carregando, useHub } from "@/lib/hub";

export default function Raiz() {
  const hub = useHub();
  const router = useRouter();
  useEffect(() => {
    router.replace(hub.comprador ? "/calendario-2027" : hub.equipe && !hub.portal ? "/empresa" : hub.portal ? "/inicio" : "/sem-portal");
  }, [hub, router]);
  return <Carregando />;
}
