"use client";

// Marca (Minha loja): o kit completo e definitivo da loja, fonte única do Hub. Sem cadeado desde o primeiro dia.
import { useEffect } from "react";
import { MinhaMarca } from "@/components/MinhaMarca";
import { Titulo } from "@/components/Titulo";
import { usePortal } from "@/lib/hub";

export default function Marca() {
  const { portal } = usePortal();
  useEffect(() => { document.title = "Marca · magnética.hub"; }, []);
  return (
    <>
      <Titulo titulo="Marca" sub="A identidade da sua loja num lugar só: a logo, as cores, a letra, a foto da loja e o kit completo. Tudo o que o Hub monta para você (carrosséis, campanhas, peças) sai com ela." />
      <MinhaMarca portalId={portal.id} loja={portal.loja} />
    </>
  );
}
