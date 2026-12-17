"use client";

import { confirmar } from "@/components/Confirmar";
import { useState } from "react";
import { liberarMetodoClientes } from "@/lib/clientes";
import { useHub } from "@/lib/hub";

/** Aviso de rascunho de "Carteira ativa" (só a equipe vê), com o botão de liberar para todas as lojas. */
export function RascunhoClientes() {
  const [feito, setFeito] = useState("");
  const [erro, setErro] = useState("");
  const { aprova } = useHub();
  if (feito) return <div className="aviso ok mb">{feito}</div>;
  return (
    <div className="aviso mb">
      <b>Rascunho:</b> as lojas ainda não veem as ações por tipo de cliente, o Top 10 campanhas e a experiência do cliente.{" "}
      {!aprova ? <small className="mudo">Só a Camilla libera para as lojas.</small> : <button type="button" className="btn p peq" style={{ marginLeft: 8 }} onClick={async () => {
        if (!(await confirmar("Liberar Carteira ativa (ações por tipo, Top 10 campanhas e experiência) para todas as lojas?"))) return;
        try { await liberarMetodoClientes(true); setFeito("Liberado: todas as lojas já veem este conteúdo."); } catch (e) { setErro((e as Error).message); }
      }}>Liberar para as lojas</button>}
      {erro && <div className="mt">{erro}</div>}
    </div>
  );
}
