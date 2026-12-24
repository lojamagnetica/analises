"use client";

// Fotos automáticas do mês (manequim invisível): quanto já foi usado, o gasto estimado e a cota de cada loja.
import { useState } from "react";
import { useDados } from "@/lib/hub";
import { buscarFotosAutomaticas, DOLAR_POR_FOTO, salvarCota, type Cota } from "@/lib/fotos-automaticas";

const dolar = (n: number) => `US$ ${(n * DOLAR_POR_FOTO).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const inteiro = (t: string) => (/^\d{1,5}$/.test(t.trim()) ? Number(t) : null);

export function FotosAutomaticas() {
  const { dados, recarregar } = useDados(buscarFotosAutomaticas, []);
  const [edita, setEdita] = useState<{ por: string; teto: string; lojas: Record<string, string> } | null>(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  if (!dados) return null;
  const { cota, usos, total, lojas } = dados;
  const abrir = () => { setErro(""); setEdita({ por: String(cota.por_loja), teto: String(cota.teto), lojas: Object.fromEntries(Object.entries(cota.lojas).map(([k, v]) => [k, String(v)])) }); };
  const salvar = async () => {
    if (!edita) return;
    const por = inteiro(edita.por), teto = inteiro(edita.teto), nova: Cota["lojas"] = {};
    let certo = por !== null && teto !== null;
    for (const [id, t] of Object.entries(edita.lojas)) {
      if (!t.trim()) continue; // vazio: segue a cota geral
      const n = inteiro(t); if (n === null) certo = false; else nova[id] = n;
    }
    if (!certo) return setErro("Use só números inteiros.");
    setSalvando(true); setErro("");
    try { await salvarCota({ por_loja: por!, teto: teto!, lojas: nova }); setEdita(null); recarregar(); }
    catch (e) { setErro((e as Error).message); }
    setSalvando(false);
  };
  return (
    <details className="card mb" aria-label="Fotos automáticas do mês">
      <summary style={{ cursor: "pointer" }}><b>Fotos automáticas do mês</b> · {total} de {cota.teto} · cerca de {dolar(total)}</summary>
      <p className="mudo">Cada loja tem {cota.por_loja} fotos por mês. O Hub inteiro para em {cota.teto} fotos, no máximo cerca de {dolar(cota.teto)} no mês. Depois disso, a loja continua pelo ChatGPT dela.</p>
      {edita && (
        <div className="grade g3 mb">
          <label><span className="rotulo">Fotos por loja no mês</span><input inputMode="numeric" value={edita.por} onChange={(e) => setEdita({ ...edita, por: e.target.value })} /></label>
          <label><span className="rotulo">Limite do Hub inteiro no mês</span><input inputMode="numeric" value={edita.teto} onChange={(e) => setEdita({ ...edita, teto: e.target.value })} /></label>
        </div>
      )}
      {lojas.filter((l) => edita || usos[l.id] || cota.lojas[l.id] !== undefined).map((l) => (
        <div key={l.id} className="linha entre" style={{ gap: 8, padding: "6px 0" }}>
          <span>{l.loja}</span>
          <span className="linha" style={{ gap: 8 }}>{usos[l.id] ?? 0} de {edita
            ? <input inputMode="numeric" aria-label={`Fotos por mês de ${l.loja}`} style={{ width: 80 }} placeholder={edita.por} value={edita.lojas[l.id] ?? ""} onChange={(e) => setEdita({ ...edita, lojas: { ...edita.lojas, [l.id]: e.target.value } })} />
            : cota.lojas[l.id] ?? cota.por_loja}</span>
        </div>
      ))}
      {!edita && !total && <p className="mudo">Nenhuma foto automática usada este mês.</p>}
      {erro && <div className="aviso mt" role="alert">{erro}</div>}
      <div className="linha mt" style={{ gap: 8 }}>
        {edita ? (<>
          <button type="button" className="btn p peq" disabled={salvando} onClick={salvar}>Salvar</button>
          <button type="button" className="btn s peq" disabled={salvando} onClick={() => setEdita(null)}>Cancelar</button>
        </>) : <button type="button" className="btn s peq" onClick={abrir}>Mudar os limites</button>}
      </div>
    </details>
  );
}
