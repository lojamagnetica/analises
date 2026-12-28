"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icone } from "@/components/Icone";
import { guiaDaTela } from "@/lib/guia";
import type { Entrada } from "@/lib/entrada";
import { passoDeAgora } from "@/lib/primeiros-passos";

/** O guia em qualquer tela da loja: um botão no topo abre o próximo passo dela e para que serve a tela aberta. */
export function GuiaDaTela({ caminho, entrada, persFaltam }: { caminho: string; entrada: Entrada | null; persFaltam: number }) {
  const [aberto, setAberto] = useState(false);
  const fechar = useRef<HTMLButtonElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => { setAberto(false); }, [caminho]);
  useEffect(() => {
    if (!aberto) return;
    fechar.current?.focus();
    const volta = botao.current;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", tecla);
    return () => { window.removeEventListener("keydown", tecla); volta?.focus(); };
  }, [aberto]);

  const passo = passoDeAgora(entrada, persFaltam);
  const tela = guiaDaTela(caminho);
  const jaEstaNele = passo.href.split("?")[0] === caminho || (passo.href === "/plano" && caminho === "/plano-mensal");
  return (
    <>
      <button ref={botao} type="button" className="redondo" title="Guia desta tela" aria-label="Guia desta tela" aria-expanded={aberto} onClick={() => setAberto(true)}><Icone nome="help" /></button>
      {aberto && (
        <div className="guia-fundo" onClick={() => setAberto(false)}>
          <aside className="guia-tela" role="dialog" aria-modal="true" aria-label="Guia desta tela" onClick={(e) => e.stopPropagation()}>
            <div className="linha entre">
              <b>Guia</b>
              <button ref={fechar} type="button" className="btn s peq" onClick={() => setAberto(false)}>Fechar</button>
            </div>
            <div className="card card-borda">
              <small className="mudo">Seu próximo passo</small>
              <b style={{ display: "block", margin: "4px 0" }}>{passo.titulo}</b>
              <p className="ajuda" style={{ margin: 0 }}>{passo.nota}</p>
              {passo.estado === "aberto" && (jaEstaNele
                ? <span className="selo andamento" style={{ marginTop: 10 }}>Você já está aqui</span>
                : <Link className="btn p peq" href={passo.href} style={{ marginTop: 10 }}>Fazer agora</Link>)}
            </div>
            {tela && (
              <div>
                <small className="mudo">Nesta tela</small>
                <p style={{ margin: "4px 0 8px" }}>{tela.oque}</p>
                <ol>{tela.passos.map((p) => <li key={p}>{p}</li>)}</ol>
              </div>
            )}
            <div className="linha" style={{ gap: 8, marginTop: "auto" }}>
              <Link className="btn s peq" href="/guia">Ver o guia completo</Link>
              <Link className="btn s peq" href="/assistente">Tirar uma dúvida</Link>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
