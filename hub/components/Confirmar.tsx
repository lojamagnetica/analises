"use client";

import { useEffect, useRef, useState } from "react";

/*
 * Confirmação, aviso e pergunta na própria tela, no lugar das janelas do navegador
 * (confirm/alert/prompt). Essas janelas podem vir bloqueadas e o botão parecia não fazer nada.
 * Uso: `if (!(await confirmar("Excluir…?"))) return;` · `avisar("Não salvou.")` · `const t = await perguntar("Nome:", "")`.
 * A caixa é montada uma vez no layout principal (<CaixaDeConfirmacao />).
 */

type Pedido =
  | { tipo: "confirmar"; texto: string; sim: string; fim: (v: boolean) => void }
  | { tipo: "avisar"; texto: string; fim: () => void }
  | { tipo: "perguntar"; texto: string; inicial: string; fim: (v: string | null) => void };

let fila: Pedido[] = [];
let ouvinte: ((p: Pedido | null) => void) | null = null;
const mostrar = () => ouvinte?.(fila[0] ?? null);
const pedir = (p: Pedido) => { fila = [...fila, p]; mostrar(); };
const fechar = () => { fila = fila.slice(1); mostrar(); };

/** "Excluir a ficha…?" vira o botão "Sim, excluir". */
function rotuloSim(texto: string) {
  const v = texto.trim().match(/^([A-Za-zÀ-ú]+)/)?.[1] ?? "";
  return /(ar|er|ir|or)$/i.test(v) && v.length > 3 ? `Sim, ${v.toLowerCase()}` : "Sim";
}

export function confirmar(texto: string, sim?: string): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  return new Promise((fim) => pedir({ tipo: "confirmar", texto, sim: sim ?? rotuloSim(texto), fim }));
}

export function avisar(texto: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  return new Promise((fim) => pedir({ tipo: "avisar", texto: String(texto), fim }));
}

export function perguntar(texto: string, inicial?: string | null): Promise<string | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  return new Promise((fim) => pedir({ tipo: "perguntar", texto, inicial: inicial ?? "", fim }));
}

export function CaixaDeConfirmacao() {
  const [p, setP] = useState<Pedido | null>(null);
  const [valor, setValor] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => { ouvinte = setP; mostrar(); return () => { ouvinte = null; }; }, []);
  useEffect(() => {
    if (!p) return;
    if (p.tipo === "perguntar") { setValor(p.inicial); setTimeout(() => campo.current?.focus(), 0); }
    else setTimeout(() => botao.current?.focus(), 0);
  }, [p]);

  if (!p) return null;
  const cancelar = () => {
    if (p.tipo === "confirmar") p.fim(false);
    else if (p.tipo === "perguntar") p.fim(null);
    else p.fim();
    fechar();
  };
  const ok = () => {
    if (p.tipo === "confirmar") p.fim(true);
    else if (p.tipo === "perguntar") p.fim(valor);
    else p.fim();
    fechar();
  };

  return (
    <div role="dialog" aria-modal="true" className="confirmar-fundo" onKeyDown={(e) => { if (e.key === "Escape") cancelar(); }} onClick={(e) => { if (e.target === e.currentTarget) cancelar(); }}>
      <div className="confirmar-caixa card">
        <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{p.texto}</p>
        {p.tipo === "perguntar" && (
          <input ref={campo} type="text" className="mt" value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ok(); }} />
        )}
        <div className="linha mt" style={{ gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          {p.tipo !== "avisar" && <button type="button" className="btn s peq" onClick={cancelar}>Cancelar</button>}
          <button ref={p.tipo === "perguntar" ? undefined : botao} type="button" className="btn p peq" onClick={ok}>
            {p.tipo === "confirmar" ? p.sim : "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
