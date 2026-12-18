"use client";

import { useRef, useState } from "react";
import { usePortal } from "@/lib/hub";
import { tirarCapa, trocarCapa } from "@/lib/capa";

/** No canto da foto do Início: a loja (ou a equipe) sobe a foto da loja ou volta para a seda bordô. */
export function TrocarFotoDaLoja() {
  const { portal, recarregar } = usePortal();
  const campo = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState("");
  const subir = async (f: File | undefined) => {
    if (!f) return;
    setOcupado(true); setErro("");
    try { await trocarCapa(portal.id, f, portal.foto_capa); await recarregar(); } catch (e) { setErro((e as Error).message); } finally { setOcupado(false); }
  };
  const tirar = async () => {
    setOcupado(true); setErro("");
    try { await tirarCapa(portal.id, portal.foto_capa); setConfirmar(false); await recarregar(); } catch (e) { setErro((e as Error).message); } finally { setOcupado(false); }
  };
  return (
    <div style={{ position: "absolute", right: 14, bottom: 12, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
      <input ref={campo} type="file" accept="image/*" hidden onChange={(e) => subir(e.target.files?.[0])} />
      {erro && <span className="trocar-foto" style={{ position: "static" }}>{erro}</span>}
      {confirmar ? (
        <>
          <span className="trocar-foto" style={{ position: "static" }}>Tirar a foto da loja?</span>
          <button type="button" className="trocar-foto" style={{ position: "static" }} disabled={ocupado} onClick={tirar}>Sim, tirar</button>
          <button type="button" className="trocar-foto" style={{ position: "static" }} onClick={() => setConfirmar(false)}>Cancelar</button>
        </>
      ) : (
        <>
          <button type="button" className="trocar-foto" style={{ position: "static" }} disabled={ocupado} onClick={() => campo.current?.click()}>
            {ocupado ? "Subindo…" : portal.foto_capa ? "Trocar a foto da loja" : "Pôr a foto da sua loja"}
          </button>
          {portal.foto_capa && <button type="button" className="trocar-foto" style={{ position: "static" }} onClick={() => setConfirmar(true)}>Tirar</button>}
        </>
      )}
    </div>
  );
}
