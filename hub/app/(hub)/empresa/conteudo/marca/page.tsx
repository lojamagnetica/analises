"use client";

import Link from "next/link";
import { KitLojasMagneticas } from "@/components/KitLojasMagneticas";
import { Titulo } from "@/components/Titulo";
import { useEquipe } from "@/lib/hub";

// Kit da marca Lojas Magnéticas (@lojasmagneticas): tudo em alta para baixar e usar no perfil da empresa.
export default function Pagina() {
  useEquipe();
  return (
    <>
      <Titulo titulo="Kit da marca Lojas Magnéticas" sub="Tudo do perfil @lojasmagneticas em alta: logos, símbolos, letras, estampa, destaques e foto de perfil. Os roteiros ficam no Conteúdo da casa, no perfil da empresa." />
      <Link className="btn s peq mb" href="/empresa/conteudo?perfil=magnetica&aba=prontos">← Roteiros do @lojasmagneticas</Link>
      <KitLojasMagneticas />
    </>
  );
}
