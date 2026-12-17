"use client";

// Designs do Canva: os kits de loja da Camilla recriados fiéis ao Canva, com as fotos de exemplo.
// Por nicho. Liberado, aparece em "Designs prontos" no Montador de carrossel das lojas. Só a Camilla libera.
import { confirmar } from "@/components/Confirmar";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { ModeloEditor } from "@/components/ModeloEditor";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { comoModelo, excluirDesign, liberarColecao, liberarDesign, listarDesigns, mudarNicho, subirDesigns, TODOS_NICHOS, type Design } from "@/lib/modelos-design";

export default function DesignsDoCanva() {
  const { aprova } = useEquipe();
  const { dados, recarregar } = useDados(() => listarDesigns(), []);
  const [aberto, setAberto] = useState<Design | null>(null);
  const [msg, setMsg] = useState("");
  if (!dados) return <Carregando />;
  const colecoes = [...new Set(dados.map((d) => d.colecao))];
  const nichos = [...new Set([...dados.map((d) => d.segmento), TODOS_NICHOS])].sort();
  const tentar = async (f: () => Promise<unknown>, ok = "") => { setMsg(""); try { await f(); setMsg(ok); recarregar(); } catch (x) { setMsg((x as Error).message); } };
  const subir = (lista: FileList | null) => {
    const arquivos = Array.from(lista ?? []).filter((f) => /\.html?$/i.test(f.name));
    if (!arquivos.length) return;
    tentar(async () => { const n = await subirDesigns(arquivos, { segmento: "", colecao: "" }, setMsg); setMsg(`${n} designs salvos como rascunho.`); });
  };

  return (
    <>
      <Titulo titulo="Designs do Canva" sub="Os kits de loja do Canva recriados do jeito que estão lá, com as fotos de exemplo. A loja troca os textos e as fotos e baixa. Rascunho só a equipe vê; liberado, aparece no Montador de carrossel das lojas do nicho." />
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <label className="btn p peq" style={{ cursor: "pointer" }}>
          Subir designs (.html, pode ser vários)
          <input type="file" accept=".html,text/html" multiple hidden onChange={(e) => { subir(e.target.files); e.target.value = ""; }} />
        </label>
        {msg && <small className="mudo">{msg}</small>}
      </div>
      {!colecoes.length && <div className="card mudo">Nenhum design ainda. Suba os arquivos .html dos kits.</div>}
      {colecoes.map((c) => {
        const lista = dados.filter((d) => d.colecao === c);
        const todos = lista.every((d) => d.liberado);
        const nicho = lista[0].segmento;
        return (
          <div key={c} className="card mb">
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0 }}>{c} <small className="mudo">· {lista.length} designs</small></h2>
              <span className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
                <select value={nicho} onChange={(e) => tentar(() => mudarNicho(c, e.target.value), `${c}: nicho trocado.`)} aria-label="Nicho">
                  {nichos.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <span className={`selo ${todos ? "feito" : "espera"}`}>{todos ? "Liberado para as lojas" : lista.some((d) => d.liberado) ? "Parte liberada" : "Rascunho"}</span>
                {aprova && <button type="button" className="btn s peq" onClick={() => tentar(() => liberarColecao(c, !todos), todos ? `${c}: voltou para rascunho.` : `${c}: liberado para as lojas.`)}>{todos ? "Voltar para rascunho" : "Liberar todos"}</button>}
              </span>
            </div>
            <div className="chips mt">
              {lista.map((d) => (
                <span key={d.id} className="linha" style={{ gap: 4 }}>
                  <button type="button" className={`chip${aberto?.id === d.id ? " escolhido" : ""}`} onClick={() => setAberto(aberto?.id === d.id ? null : d)}>
                    {d.ordem}. {d.nome}{d.liberado ? "" : " · rascunho"}
                  </button>
                </span>
              ))}
            </div>
            {aberto && aberto.colecao === c && (
              <div className="mt">
                <div className="linha" style={{ gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
                  {aprova && <button type="button" className="link-loja" onClick={() => tentar(() => liberarDesign(aberto.id, !aberto.liberado)).then(() => setAberto({ ...aberto, liberado: !aberto.liberado }))}>{aberto.liberado ? "Voltar este para rascunho" : "Liberar este"}</button>}
                  <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={async () => { if ((await confirmar(`Excluir o design "${aberto.nome}"? As lojas deixam de ver.`))) tentar(() => excluirDesign(aberto.id), "Design excluído.").then(() => setAberto(null)); }}>Excluir</button>
                </div>
                <ModeloEditor key={aberto.id} modelo={comoModelo(aberto)} aoFechar={() => setAberto(null)} />
              </div>
            )}
          </div>
        );
      })}
      <p className="ajuda">Para trocar um design, suba de novo o .html com o mesmo nome: ele é atualizado no lugar. A foto de exemplo vem dentro do arquivo.</p>
    </>
  );
}
