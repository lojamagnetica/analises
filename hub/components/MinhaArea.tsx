"use client";

import Link from "next/link";
import { Titulo } from "@/components/Titulo";

// Área particular da Camilla: o conteúdo do perfil dela, a marca pessoal e o estúdio, num lugar só.
// Só aparece para quem aprova (a Camilla); o banco já guarda tudo só para ela.
const ABAS = [
  { id: "conteudo", rotulo: "Meu conteúdo", href: "/empresa/conteudo?perfil=camilla" },
  { id: "curso", rotulo: "Roteiros do curso", href: "/empresa/estudio/curso" },
  { id: "marca", rotulo: "Minha marca", href: "/empresa/conteudo?perfil=camilla&aba=marca" },
  { id: "capas", rotulo: "Capas de reel", href: "/empresa/estudio/capas" },
  { id: "estudio", rotulo: "Estúdio", href: "/empresa/estudio" },
] as const;

export type AbaMinhaArea = (typeof ABAS)[number]["id"];

export function MinhaArea({ aba }: { aba: AbaMinhaArea }) {
  return (
    <>
      <Titulo titulo="Meu conteúdo e marca" aba={ABAS.find((a) => a.id === aba)?.rotulo}
        sub="Sua área particular: o calendário e os roteiros do @camillaribeiromentora, a sua marca e o estúdio de criação. Só você vê o que está aqui." />
      <div className="chips mb">
        {ABAS.map((a) => (
          <Link key={a.id} href={a.href} className="chip" aria-pressed={a.id === aba}
            style={a.id === aba ? { borderColor: "var(--red)", color: "var(--red)", fontWeight: 700 } : undefined}>{a.rotulo}</Link>
        ))}
      </div>
    </>
  );
}
