"use client";

import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { capasDosMeses } from "@/lib/calendario2027";

function CapaDoMes({ url }: { url?: string }) {
  const [falhou, setFalhou] = useState("");
  const estilo = { width: "100%", height: "auto", aspectRatio: "16 / 9", borderRadius: 14 } as const;
  return url && falhou !== url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={url} alt="" width={1600} height={900} style={{ ...estilo, display: "block" }} onError={() => setFalhou(url)} data-capa-calendario />
    : <span className="quadrado-vazio" style={estilo}><Icone nome="folder" /></span>;
}

/** Os meses de "Campanhas por mês" no Montador, com as mesmas capas do Calendário Estratégico (`cal_modulos.capa`). */
export function CartoesDosMeses({ meses, atual, equipe, abrir }: { meses: { mes: string; nome: string; pastas: number; fechado: boolean }[]; atual: string; equipe: boolean; abrir: (mes: string) => void }) {
  const [capas, setCapas] = useState<Record<string, string>>({});
  const chave = meses.map((m) => m.mes).join(",");
  useEffect(() => {
    if (!chave) return;
    let vivo = true;
    // Quem não tem o Calendário (ou se a capa falhar) vê a pasta simples: a capa nunca trava o Montador.
    capasDosMeses(chave.split(",")).then((c) => { if (vivo) setCapas(c); }).catch((e) => console.warn("capas dos meses", e));
    return () => { vivo = false; };
  }, [chave]);
  return (
    <div className="capas" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(260px, 100%), 1fr))" }}>
      {meses.map(({ mes, nome, pastas, fechado }) => (
        <button key={mes} type="button" className={`capa-modelo${fechado ? " com-cadeado" : ""}`} style={{ justifyItems: "stretch", alignContent: "start" }} onClick={() => abrir(mes)} disabled={fechado && !equipe}
          aria-label={fechado && !equipe ? `${nome}, com cadeado` : `Abrir ${nome}`} data-secao={`campanha:${mes}`} data-fechado={fechado || undefined}>
          <span className="capa-do-mes"><CapaDoMes url={capas[mes]} />{fechado && <span className="cadeado-do-mes"><Icone nome="lock" /></span>}</span>
          <span className="capa-nome">{nome}</span><span className="capa-obj">{fechado && !equipe ? "Abre quando as campanhas do mês ficarem prontas" : pastas ? `${pastas} ${pastas === 1 ? "pasta" : "pastas"}` : "Modelos em breve"}</span>
          {fechado && equipe && <span className="selo espera" style={{ justifySelf: "start" }}>Com cadeado para as lojas</span>}
          {mes === atual && !(fechado && !equipe) && <span className="selo andamento" style={{ justifySelf: "start" }}>Este mês</span>}
        </button>
      ))}
    </div>
  );
}
