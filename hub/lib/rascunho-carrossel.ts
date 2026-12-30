"use client";

// Rascunho do carrossel: o que a loja está montando fica guardado neste aparelho (IndexedDB, porque as fotos não cabem
// no localStorage). Fechou no meio, ao abrir o mesmo carrossel ela continua de onde parou. Nada disso vai para o banco.
import { useCallback, useEffect, useRef, useState } from "react";

type Guardado<T> = { chave: string; em: number; dados: T };
const BANCO = "lm-rascunhos", LOJA = "carrossel", VALIDADE = 60 * 86400000;

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: "chave" });
    r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); r.onblocked = () => falha(new Error("bloqueado"));
  });
}
async function usar<R>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const b = await abrir();
  try {
    return await new Promise<R>((ok, falha) => {
      const t = b.transaction(LOJA, modo), r = fn(t.objectStore(LOJA));
      t.oncomplete = () => ok(r.result); t.onerror = () => falha(t.error); t.onabort = () => falha(t.error);
    });
  } finally { b.close(); }
}
export async function lerRascunho<T>(chave: string): Promise<Guardado<T> | null> {
  const g = (await usar("readonly", (s) => s.get(chave))) as Guardado<T> | undefined;
  if (g && Date.now() - g.em > VALIDADE) { await apagarRascunho(chave); return null; }
  return g ?? null;
}
export const guardarRascunho = <T,>(chave: string, dados: T) => usar("readwrite", (s) => s.put({ chave, em: Date.now(), dados }));
export const apagarRascunho = (chave: string) => usar("readwrite", (s) => s.delete(chave));

/** Guarda sozinho, meio segundo depois da última mudança e na hora de sair. `dados` null = nada mudou (apaga o rascunho).
 *  Só grava depois de `pronto` (o rascunho anterior já foi lido), para nunca passar por cima dele com a tela vazia. */
export function useRascunho<T>(chave: string | null, dados: T | null, pronto: boolean) {
  const [estado, setEstado] = useState<"" | "guardado" | "falhou">("");
  const falta = useRef<(() => Promise<void>) | null>(null);
  const gravar = useCallback(async (k: string, d: T | null) => {
    falta.current = null;
    try { if (d) await guardarRascunho(k, d); else await apagarRascunho(k); setEstado(d ? "guardado" : ""); }
    catch { setEstado(d ? "falhou" : ""); }
  }, []);
  useEffect(() => {
    if (!chave || !pronto) return;
    const agora = () => gravar(chave, dados);
    falta.current = agora;
    const t = setTimeout(agora, 500);
    return () => clearTimeout(t);
  }, [chave, dados, pronto, gravar]);
  // Trocou de carrossel (ou abriu de novo): grava o que faltava do anterior antes de ler o próximo.
  useEffect(() => () => { falta.current?.(); }, [chave, pronto]);
  useEffect(() => {
    const sair = () => { falta.current?.(); };
    window.addEventListener("pagehide", sair); document.addEventListener("visibilitychange", sair);
    return () => { window.removeEventListener("pagehide", sair); document.removeEventListener("visibilitychange", sair); sair(); };
  }, []);
  return estado;
}
