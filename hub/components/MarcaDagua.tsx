"use client";

// Marca d'água: a logo da loja bem clara por cima da arte. O mesmo controle em todo editor de peça do Hub
// (biblioteca, carrosséis, campanhas, Montar e Avisos).
import { CORES_DA_MARCA, FORCA_DA_MARCA, LUGARES_DA_MARCA } from "@/lib/modelos";

export type ValorDaMarca = { lugar: string; forca: number; cor: string };
export const SEM_MARCA: ValorDaMarca = { lugar: "", forca: FORCA_DA_MARCA, cor: "" };

export function MarcaDagua({ valor, mudar, temLogo }: { valor: ValorDaMarca; mudar: (v: ValorDaMarca) => void; temLogo: boolean }) {
  return (
    <div data-marca-dagua style={{ display: "grid", gap: 4 }}>
      <b style={{ fontSize: "var(--fs-texto-p)" }}>Marca d&apos;água com a sua logo</b>
      <div className="chips" role="group" aria-label="Marca d'água">
        {LUGARES_DA_MARCA.map((o) => <button key={o.id} type="button" className={`chip${valor.lugar === o.id ? " escolhido" : ""}`} aria-pressed={valor.lugar === o.id} onClick={() => mudar({ ...valor, lugar: o.id })}>{o.rotulo}</button>)}
      </div>
      {valor.lugar && !temLogo && <small className="mudo">A sua marca ainda não tem logo. Suba em Editar minha marca, no Montador, e ela aparece aqui.</small>}
      {valor.lugar && temLogo && <>
        <label className="linha" style={{ gap: 8, flexWrap: "nowrap", fontSize: "var(--fs-apoio)" }}><span className="mudo">Mais clara</span>
          <input type="range" aria-label="Força da marca d'água" min={0.05} max={1} step={0.05} value={valor.forca} onChange={(e) => mudar({ ...valor, forca: Number(e.target.value) })} style={{ flex: 1 }} />
          <span className="mudo">Mais forte</span></label>
        <div className="chips" role="group" aria-label="Cor da marca d'água">
          {CORES_DA_MARCA.map((o) => <button key={o.id} type="button" className={`chip${valor.cor === o.id ? " escolhido" : ""}`} aria-pressed={valor.cor === o.id} onClick={() => mudar({ ...valor, cor: o.id })}>{o.rotulo}</button>)}
        </div>
      </>}
    </div>
  );
}
