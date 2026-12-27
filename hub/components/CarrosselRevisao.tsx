"use client";

// Equipe › Modelos para revisar › Carrosséis recompostos: a sequência proposta à vista (capa → desenvolvimento →
// fechamento), com reordenar, tirar e acrescentar tela da mesma coleção, aprovar, devolver com o motivo e desfazer.
// Nada se apaga: devolvido e desfeito ficam guardados e podem voltar para revisar.
import { useState } from "react";
import { PreviaModelo, MARCA_EXEMPLO } from "@/components/PreviaModelo";
import { useEquipe } from "@/lib/hub";
import { comoModelo, type Design } from "@/lib/modelos-design";
import type { ModeloData } from "@/lib/montador";
import { mudarTelas, mudarTextoDaTela, revisarCarrossel, telasDoCarrossel, type Carrossel } from "@/lib/carrosseis";

const SITUACAO: Record<Carrossel["situacao"], [string, string]> = {
  revisar: ["Para revisar", "andamento"], aprovado: ["Aprovado · a loja vê", "feito"], devolvido: ["Devolvido", "espera"], desfeito: ["Desfeito · voltou a imagem única", "espera"],
};

export function CarrosselRevisao({ c, designs, datas, mudou }: { c: Carrossel; designs: Design[]; datas: ModeloData[]; mudou: (novo: Carrossel) => void }) {
  const { nome, aprova } = useEquipe();
  const por = nome?.split(" ")[0] ?? "Equipe";
  const [erro, setErro] = useState("");
  const [devolver, setDevolver] = useState(false);
  const [nota, setNota] = useState("");
  // Texto de uma tela dentro deste carrossel (storytelling): a peça original continua com o texto dela.
  const [editando, setEditando] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  // A linha gravada volta do banco e troca na tela na hora (aprovado sai da fila "Para revisar" sem esperar recarregar).
  const fazer = async (fn: () => Promise<Carrossel>) => { setErro(""); try { mudou(await fn()); } catch (e) { setErro((e as Error).message); } };
  const daColecao = c.fonte === "design" ? designs.filter((d) => d.colecao === c.colecao) : datas.filter((d) => d.data_comemorativa === c.colecao);
  const telas = telasDoCarrossel(c, daColecao as { id: string; nome: string }[]);
  const fora = daColecao.filter((d) => !c.pecas.includes(d.id));
  const mover = (i: number, para: number) => { const l = [...c.pecas]; const [x] = l.splice(i, 1); l.splice(para, 0, x); return fazer(() => mudarTelas(c.id, l)); };
  const [s, classe] = SITUACAO[c.situacao];
  const editavel = c.situacao === "revisar";
  return (
    <div className="card card-borda mb" data-carrossel={c.id} style={{ ["--c" as string]: c.situacao === "aprovado" ? "var(--green)" : c.situacao === "revisar" ? "var(--red)" : "var(--muted)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span><span className="rotulo-pequeno">{c.colecao} · {telas.length} telas · sequência proposta</span><b style={{ display: "block" }}>{c.nome}</b></span>
        <span className={`selo ${classe}`}>{s}</span>
      </div>
      {c.motivo && <div className="aviso mt"><b>Nota:</b> {c.motivo}</div>}
      <div className="sequencia-carrossel mt" style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
        {telas.map((t, i) => (
          <figure key={t.id} style={{ margin: 0, minWidth: 150 }} data-tela={i + 1}>
            <figcaption style={{ fontSize: "var(--fs-apoio)", fontWeight: 700 }}>{i === 0 ? "1 · Capa" : i === telas.length - 1 ? `${i + 1} · Fechamento` : `${i + 1} · Desenvolvimento`}</figcaption>
            {c.fonte === "design"
              ? <PreviaModelo modelo={comoModelo(t as Design, c.id)} marca={MARCA_EXEMPLO} largura={150} valores={c.textos?.[t.id]} />
              : <div className="card" style={{ width: 150, minHeight: 150, fontSize: "var(--fs-apoio)" }}><b>{(t as ModeloData).nome}</b><p className="mudo" style={{ margin: "4px 0 0" }}>{(t as ModeloData).descricao}</p></div>}
            <small className="mudo" style={{ display: "block", maxWidth: 150 }}>{t.nome}</small>
            {editavel && (
              <span className="linha" style={{ gap: 4, marginTop: 4 }}>
                <button type="button" className="btn s peq" disabled={i === 0} onClick={() => mover(i, i - 1)} aria-label={`Tela ${i + 1} para antes`}>←</button>
                <button type="button" className="btn s peq" disabled={i === telas.length - 1} onClick={() => mover(i, i + 1)} aria-label={`Tela ${i + 1} para depois`}>→</button>
                <button type="button" className="btn s peq" disabled={telas.length <= 2} onClick={() => fazer(() => mudarTelas(c.id, c.pecas.filter((x) => x !== t.id)))} aria-label={`Tirar a tela ${i + 1}`}>Tirar</button>
              </span>
            )}
            {editavel && c.fonte === "design" && <button type="button" className="link-loja" style={{ fontSize: "var(--fs-apoio)" }} onClick={() => { setEditando(t.id); setRascunho({ ...(c.textos?.[t.id] ?? {}) }); }}>{c.textos?.[t.id] ? "Texto reescrito · editar" : "Editar o texto"}</button>}
          </figure>
        ))}
      </div>
      {editando && (() => {
        const t = designs.find((x) => x.id === editando);
        if (!t) return null;
        const campos = t.campos.filter((x) => x.tipo !== "foto");
        return (
          <div className="card mt" data-editar-texto>
            <b>Texto da tela neste carrossel · {t.nome}</b>
            <p className="mudo" style={{ margin: "2px 0 8px", fontSize: "var(--fs-apoio)" }}>Vale só dentro deste carrossel. Campo vazio volta ao texto da peça. *palavra* fica em destaque; quebra de linha vira linha nova no card.</p>
            {campos.map((x) => (
              <label key={x.chave} className="rotulo" style={{ display: "block", marginTop: 6 }}>{x.rotulo}
                <textarea rows={2} value={rascunho[x.chave] ?? ""} placeholder={x.valor ?? ""} onChange={(e) => setRascunho({ ...rascunho, [x.chave]: e.target.value })} />
              </label>
            ))}
            <div className="linha mt" style={{ gap: 8 }}>
              <button type="button" className="btn p peq" onClick={() => fazer(() => mudarTextoDaTela(c, t.id, rascunho)).then(() => setEditando(null))}>Salvar o texto</button>
              <button type="button" className="btn s peq" onClick={() => setEditando(null)}>Cancelar</button>
            </div>
          </div>
        );
      })()}
      {editavel && fora.length > 0 && (
        <label className="campo-mini mt" style={{ display: "block", maxWidth: 420 }}>Acrescentar uma tela da mesma coleção
          <select value="" onChange={(e) => e.target.value && fazer(() => mudarTelas(c.id, [...c.pecas, e.target.value]))}>
            <option value="">Escolha…</option>
            {fora.map((d) => <option key={d.id} value={d.id}>{(d as { nome: string }).nome}</option>)}
          </select>
        </label>
      )}
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {editavel && aprova && <button type="button" className="btn p peq" onClick={() => fazer(() => revisarCarrossel(c.id, "aprovado", por))}>Aprovar o carrossel</button>}
        {editavel && !devolver && <button type="button" className="btn s peq" onClick={() => setDevolver(true)}>Devolver</button>}
        {c.situacao !== "desfeito" && <button type="button" className="btn s peq" onClick={() => fazer(() => revisarCarrossel(c.id, "desfeito", por))}>Desfazer (as telas voltam a imagem única)</button>}
        {c.situacao !== "revisar" && <button type="button" className="btn s peq" onClick={() => fazer(() => revisarCarrossel(c.id, "revisar", por))}>Voltar para revisar</button>}
      </div>
      {!aprova && editavel && <p className="ajuda">Quem aprova é a Camilla. Você pode ajustar a sequência e devolver com a nota.</p>}
      {devolver && (
        <div className="mt">
          <label className="rotulo">O que precisa mudar na sequência?</label>
          <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} />
          <div className="linha mt" style={{ gap: 8 }}>
            <button type="button" className="btn p peq" disabled={!nota.trim()} onClick={() => fazer(() => revisarCarrossel(c.id, "devolvido", por, nota)).then(() => setDevolver(false))}>Devolver</button>
            <button type="button" className="btn s peq" onClick={() => setDevolver(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
