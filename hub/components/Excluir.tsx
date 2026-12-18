"use client";
import { confirmar, avisar } from "@/components/Confirmar";

/** Botão discreto de excluir, sempre com confirmação. Tudo o que a loja cadastra precisa ter um. */
export function Excluir({ pergunta, fazer, aoFim, rotulo = "Excluir" }: { pergunta: string; fazer: () => Promise<unknown>; aoFim: () => void; rotulo?: string }) {
  return (
    <button type="button" className="link-loja" style={{ color: "var(--red)", fontSize: "var(--fs-apoio)" }} onClick={async (e) => {
      e.preventDefault();
      if (!(await confirmar(pergunta))) return;
      try { await fazer(); aoFim(); } catch (x) { avisar((x as Error).message); }
    }}>{rotulo}</button>
  );
}
