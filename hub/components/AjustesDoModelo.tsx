"use client";

// O que a equipe define na aprovação/liberação de um modelo da biblioteca:
// a logo com que ele abre para a loja (estado inicial; a loja ainda pode mudar no editor) e outros segmentos em que ele aparece.
import { useState } from "react";
import { ajustarModelo, nomePasta, pastaDe, PASTAS } from "@/lib/biblioteca";
import { POSICOES_LOGO } from "@/lib/modelos";
import type { Design } from "@/lib/modelos-design";

export function AjustesDoModelo({ d, mudou }: { d: Design; mudou?: (n: Partial<Design>) => void }) {
  const [logo, setLogo] = useState(d.logo_preset ?? "");
  const [extra, setExtra] = useState<string[]>(d.segmentos_extra ?? []);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const principal = pastaDe(d.segmento);
  const salvar = async (n: { logo_preset?: string; segmentos_extra?: string[] }, msg: string) => {
    setErro(""); setOk("");
    try { await ajustarModelo(d.id, n); setOk(msg); mudou?.(n); } catch (e) { setErro((e as Error).message); }
  };
  return (
    <div className="ajustes-modelo mt">
      <div>
        <span className="rotulo">Logo com que o modelo abre para a loja</span>
        <div className="chips" style={{ marginTop: 6 }}>
          {POSICOES_LOGO.map((o) => (
            <button key={o.id} type="button" className={`chip${logo === o.id ? " escolhido" : ""}`}
              onClick={() => { setLogo(o.id); salvar({ logo_preset: o.id }, "Logo inicial salva."); }}>{o.rotulo}</button>
          ))}
        </div>
        <small className="mudo">É só o começo: a loja ainda pode mudar a logo no editor.</small>
      </div>
      <div className="mt">
        <span className="rotulo">Aparece também nos segmentos</span>
        <div className="chips" style={{ marginTop: 6 }}>
          {PASTAS.filter((p) => p.id !== principal).map((p) => {
            const marcado = extra.some((s) => pastaDe(s) === p.id);
            return (
              <button key={p.id} type="button" className={`chip${marcado ? " escolhido" : ""}`} aria-pressed={marcado}
                onClick={() => {
                  const novo = marcado ? extra.filter((s) => pastaDe(s) !== p.id) : [...extra, p.nome];
                  setExtra(novo); salvar({ segmentos_extra: novo }, marcado ? `Saiu de ${p.nome}.` : `Agora aparece também em ${p.nome}.`);
                }}>{p.nome}</button>
            );
          })}
        </div>
        <small className="mudo">Fica sempre em {nomePasta(principal)}, o segmento dele.</small>
      </div>
      {ok && <div className="aviso ok mt">{ok}</div>}
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
    </div>
  );
}
