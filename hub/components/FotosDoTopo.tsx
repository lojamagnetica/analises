"use client";

import { useEffect, useRef, useState } from "react";
import { SEGMENTOS, fotoDoSegmento, lerFotosSegmento, trocarFotoSegmento, tirarFotoSegmento, estiloCapa, type FotosSegmento, type Segmento } from "@/lib/capa";

/** Empresa › Marca: as fotos oficiais do topo do Início (e do cabeçalho da vendedora), uma por segmento. Só a equipe troca. */
export function FotosDoTopo() {
  const [fotos, setFotos] = useState<FotosSegmento>({});
  const [ocupado, setOcupado] = useState<Segmento | null>(null);
  const [tirar, setTirar] = useState<Segmento | null>(null);
  const [aviso, setAviso] = useState<{ ok?: string; erro?: string }>({});
  const campo = useRef<HTMLInputElement>(null);
  const [alvo, setAlvo] = useState<Segmento | null>(null);
  const recarregar = () => lerFotosSegmento().then(setFotos).catch(() => setFotos({}));
  useEffect(() => { recarregar(); }, []);

  const subir = async (f: File | undefined) => {
    if (!f || !alvo) return;
    setOcupado(alvo); setAviso({});
    try { await trocarFotoSegmento(alvo, f); setAviso({ ok: "Foto trocada. Ela já aparece no topo das lojas desse segmento." }); await recarregar(); }
    catch (e) { setAviso({ erro: (e as Error).message }); }
    finally { setOcupado(null); if (campo.current) campo.current.value = ""; }
  };
  const confirmarTirar = async (seg: Segmento) => {
    setOcupado(seg); setAviso({});
    try { await tirarFotoSegmento(seg); setTirar(null); setAviso({ ok: "Foto tirada. O topo volta para a foto padrão (ou a seda bordô)." }); await recarregar(); }
    catch (e) { setAviso({ erro: (e as Error).message }); }
    finally { setOcupado(null); }
  };

  return (
    <div className="card mb">
      <h2 style={{ marginTop: 0 }}>Fotos do topo das lojas</h2>
      <p className="ajuda" style={{ marginTop: -4 }}>Uma foto oficial por segmento, em alta resolução, de uma loja premium do segmento. Ela aparece no topo do Início de todas as lojas do segmento e no cabeçalho da tela da vendedora. A loja não troca. Use foto horizontal; o Hub põe o tom bordô por cima. O segmento de cada loja fica na página do portal (Painel dos portais).</p>
      <input ref={campo} type="file" accept="image/*" hidden onChange={(e) => subir(e.target.files?.[0])} />
      {aviso.ok && <div className="aviso ok mb">{aviso.ok}</div>}
      {aviso.erro && <div className="aviso mb" style={{ color: "var(--red)" }}>{aviso.erro}</div>}
      <div className="grade g3" style={{ gap: 12 }}>
        {SEGMENTOS.map((s) => (
          <div key={s.id} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="heroi compacto" style={{ ...estiloCapa(fotoDoSegmento(fotos, s.id)), margin: 0, minHeight: 84 }}>
              <div className="heroi-saudacao"><b style={{ fontFamily: "var(--font-marca)", fontSize: 20 }}>{s.nome}</b></div>
            </div>
            {tirar === s.id ? (
              <div className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
                <span className="mudo" style={{ fontSize: 13 }}>Tirar a foto de {s.nome.toLowerCase()}?</span>
                <button type="button" className="btn p peq" disabled={ocupado === s.id} onClick={() => confirmarTirar(s.id)}>Sim, tirar</button>
                <button type="button" className="btn s peq" onClick={() => setTirar(null)}>Cancelar</button>
              </div>
            ) : (
              <div className="linha" style={{ gap: 6 }}>
                <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => { setAlvo(s.id); campo.current?.click(); }}>
                  {ocupado === s.id ? "Subindo…" : fotos[s.id] ? "Trocar a foto" : "Pôr a foto"}
                </button>
                {fotos[s.id] && <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => setTirar(s.id)}>Tirar</button>}
                {!fotos[s.id] && <span className="mudo" style={{ fontSize: 12.5 }}>{["feminino", "masculino", "infantil", "calcados"].includes(s.id) ? "foto padrão do Hub" : "sem foto: seda bordô"}</span>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
