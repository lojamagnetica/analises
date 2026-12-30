"use client";

// O carrossel inteiro numa tela só (pedido da Mila, 27/12/2026): as fotos de uma vez, todos os textos num lugar e os
// slides lado a lado (no celular, um embaixo do outro), cada um com Editar e Baixar. Serve aos carrosséis da biblioteca
// (CarrosselUnidade) e aos Modelos do mês (Montar): quem chama diz o que cada slide tem e como desenhar a prévia.
import { useRef, useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { useTratarFoto } from "@/components/FotoDaPeca";
import { destinos, repeteACapa, type LugarDeFoto } from "@/lib/carrossel-lote";
import { diaCurto } from "@/lib/montador-post-calculo";

export type TextoDoSlide = { chave: string; rotulo: string; valor: string; linhas?: boolean };
export type SlideDaTela = { id: string; nome: string; previa: React.ReactNode; fotos: LugarDeFoto[]; textos: TextoDoSlide[] };
export type RascunhoDaTela = { estado: "" | "guardado" | "falhou"; retomado: number | null; recomecar: () => void };

/** Textos iguais em todos os slides (o @ da loja) são escritos uma vez só. */
const EM_TODOS = "arroba";

export function TelaDoCarrossel({ slides, porFoto, mudarTexto, rascunho, editando, editar, editor, baixarUm, ocupado, avisarExemplo, tirar, children }: {
  slides: SlideDaTela[];
  /** Põe a foto no lugar. Devolve o motivo quando a foto não serve. */
  porFoto: (slide: number, chave: string, f: File) => Promise<string | null>;
  mudarTexto: (slide: number, chave: string, valor: string) => void;
  rascunho: RascunhoDaTela;
  /** O slide aberto no editor (null = nenhum). */
  editando: number | null; editar: (i: number | null) => void;
  /** O editor completo do slide aberto; sem ele, quem chama mostra o editor fora daqui. */
  editor?: React.ReactNode;
  baixarUm: (i: number) => void; ocupado: boolean;
  avisarExemplo: boolean;
  /** Montador com IA: o slide pode sair do carrossel. */
  tirar?: (i: number) => void;
  /** Baixar tudo, data da postagem. */
  children: React.ReactNode;
}) {
  const tratar = useTratarFoto();
  const [msg, setMsg] = useState("");
  const [subindo, setSubindo] = useState(false);
  const trava = useRef(false);
  const { livres, todos } = destinos(slides);
  const suas = todos.length - livres.length;
  const exemplos = slides.reduce((n, s) => n + s.fotos.filter((f) => f.estado === "exemplo" && (f.peca || todos.some((t) => t.chave === f.chave && s === slides[t.slide]))).length, 0);
  const pecas = slides.some((s) => s.fotos.some((f) => f.peca && f.estado !== "fora"));
  const comum = slides.flatMap((s, i) => s.textos.filter((t) => t.chave === EM_TODOS).map((t) => ({ ...t, i })));
  const juntos = comum.length > 1;

  const uma = async (slide: number, chave: string, rotulo: string, f: File): Promise<string | null | false> => {
    const pronta = await tratar(f, rotulo);
    return pronta ? porFoto(slide, chave, pronta) : false;
  };
  const varias = async (lista: File[]) => {
    if (!lista.length || trava.current) return;
    let vao = livres;
    if (!vao.length) {
      if (!(await confirmar("Todos os slides já estão com fotos suas. Trocar pelas novas, começando do primeiro?", "Sim, trocar"))) return;
      vao = todos;
    }
    trava.current = true; setSubindo(true);
    const erros: string[] = [];
    let entrou = 0;
    try {
      for (const [n, d] of vao.slice(0, lista.length).entries()) {
        setMsg(`Colocando a foto ${n + 1} de ${Math.min(lista.length, vao.length)}…`);
        try { const e = await uma(d.slide, d.chave, d.rotulo, lista[n]); if (e) erros.push(`${lista[n].name}: ${e}`); else if (e === null) entrou++; }
        catch (e) { erros.push(`${lista[n].name}: ${(e as Error).message}`); }
      }
      const sobra = lista.length - vao.length, falta = vao.length - lista.length;
      setMsg([`${entrou} ${entrou === 1 ? "foto colocada" : "fotos colocadas"}, na ordem dos slides.`,
        sobra > 0 ? `${sobra} ${sobra === 1 ? "ficou" : "ficaram"} de fora: não há mais lugar neste carrossel.` : "",
        falta > 0 && vao === livres ? `Ainda ${falta === 1 ? "falta 1 foto" : `faltam ${falta} fotos`}.` : "", ...erros].filter(Boolean).join(" "));
    } finally { trava.current = false; setSubindo(false); }
  };
  const trocar = async (slide: number, l: LugarDeFoto, f?: File) => {
    if (!f) return;
    setMsg("");
    try { const e = await uma(slide, l.chave, l.rotulo, f); if (e) setMsg(e); } catch (e) { setMsg((e as Error).message); }
  };
  const nomeDoSlide = (i: number) => (i === 0 ? "1 · Capa" : `Slide ${i + 1}`);

  return (
    <div className="tela-carrossel" data-tela-carrossel>
      <div className="tela-carrossel-lado">
        <section className="card" data-passo="fotos">
          <b>1. As fotos</b>
          {todos.length > 0 ? <>
            <p className="mudo">Escolha várias de uma vez. Elas entram na ordem dos slides, e depois você troca só a que não combinou.</p>
            <label className="btn p" aria-disabled={subindo} style={{ cursor: "pointer" }}>
              {subindo ? "Colocando…" : "Escolher as fotos"}
              <input type="file" accept="image/*" multiple hidden disabled={subindo} aria-label="Escolher várias fotos" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; varias(l); }} />
            </label>
            <small className="mudo" data-contagem>{suas} de {todos.length} {todos.length === 1 ? "foto é sua" : "fotos são suas"}</small>
          </> : <p className="mudo">{pecas ? "As fotos deste carrossel são das suas peças: escolha cada uma no botão embaixo do slide." : "Este carrossel não precisa de fotos."}</p>}
          {pecas && todos.length > 0 && <small className="mudo">As peças recortadas (bolsa, calçado, joia) você escolhe uma a uma, embaixo do slide.</small>}
          {msg && <div className="aviso" role="status">{msg}</div>}
        </section>
        <details className="card" data-passo="textos" open={typeof window !== "undefined" && window.matchMedia("(min-width: 901px)").matches}>
          <summary><b>2. Os textos</b></summary>
          <p className="mudo">Todos os textos do carrossel. O que você escreve aqui muda na imagem na hora.</p>
          {juntos && (
            <label className="texto-do-slide">O @ da sua loja, em todos os slides
              <input type="text" value={comum[0].valor} onChange={(e) => comum.forEach((t) => mudarTexto(t.i, t.chave, e.target.value))} />
            </label>
          )}
          {slides.map((s, i) => {
            const l = s.textos.filter((t) => !(juntos && t.chave === EM_TODOS));
            return l.length > 0 && (
              <fieldset key={s.id}>
                <legend>{nomeDoSlide(i)}</legend>
                {l.map((t) => (
                  <label key={t.chave} className="texto-do-slide">{t.rotulo}
                    <textarea value={t.valor} rows={t.linhas ? 4 : Math.min(4, Math.max(1, t.valor.split("\n").length, Math.ceil(t.valor.length / 34)))} onChange={(e) => mudarTexto(i, t.chave, e.target.value)} />
                    {t.linhas && <small className="mudo">Um item por linha.</small>}
                  </label>
                ))}
              </fieldset>
            );
          })}
        </details>
      </div>

      <div>
        {rascunho.retomado && (
          <div className="aviso ok mb linha entre" style={{ gap: 8, flexWrap: "wrap" }} data-retomado>
            <span>Você continua de onde parou em {diaCurto(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(rascunho.retomado))}.</span>
            <button type="button" className="btn s peq" onClick={async () => { if (await confirmar("Começar de novo? As fotos e os textos que você colocou neste carrossel saem.", "Sim, começar de novo")) { setMsg(""); rascunho.recomecar(); } }}>Começar de novo</button>
          </div>
        )}
        <div className="deck" data-deck>
          {slides.map((s, i) => {
            const fotos = s.fotos.filter((f) => f.estado !== "fora" && !repeteACapa(f));
            return (
              <div key={s.id} style={{ display: "contents" }}>
                <article className={`deck-slide${editando === i ? " aberto" : ""}`} data-slide={i + 1} aria-label={nomeDoSlide(i)}>
                  <div className="linha entre" style={{ gap: 6, flexWrap: "nowrap" }}>
                    <b>{nomeDoSlide(i)}</b>
                    <span className="linha" style={{ gap: 6, flexWrap: "nowrap" }}>
                      <button type="button" className="btn s peq" aria-expanded={editor !== undefined ? editando === i : undefined} aria-label={`Editar o slide ${i + 1}`} onClick={() => editar(editor !== undefined && editando === i ? null : i)}>Editar</button>
                      <button type="button" className="btn s peq" aria-label={`Baixar o slide ${i + 1}`} disabled={ocupado} onClick={() => baixarUm(i)}>Baixar</button>
                    </span>
                  </div>
                  <button type="button" className="deck-previa" aria-label={`Abrir o slide ${i + 1} no editor`} onClick={() => editar(i)}>{s.previa}</button>
                  {fotos.length > 0 && (
                    <div className="deck-fotos">
                      {fotos.map((f) => (
                        <label key={f.chave} className={`chip${f.estado === "sua" ? " escolhido" : ""}`} title={f.rotulo}>
                          {f.estado === "sua" ? "✓ " : ""}{fotos.length === 1 ? (f.estado === "vazia" ? "Pôr a foto" : "Trocar a foto") : f.rotulo}
                          <input type="file" accept="image/*" hidden aria-label={`Slide ${i + 1}: ${f.rotulo}`} onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; trocar(i, f, x); }} />
                        </label>
                      ))}
                    </div>
                  )}
                  {tirar && slides.length > 1 && <button type="button" className="livre-volta" style={{ justifySelf: "start" }} aria-label={`Tirar o slide ${i + 1}`} disabled={ocupado} onClick={() => tirar(i)}>Tirar este slide</button>}
                </article>
                {editando === i && editor && <div className="deck-editor card" data-editor-do-slide={i + 1}>
                  <div className="linha entre mb" style={{ gap: 8 }}><b>Editando: {nomeDoSlide(i)}</b><button type="button" className="btn s peq" onClick={() => editar(null)}>Pronto</button></div>
                  {editor}
                </div>}
              </div>
            );
          })}
        </div>
        <section className="card mt" data-passo="postar">
          <b>3. Baixar ou programar</b>
          {avisarExemplo && exemplos > 0 && <div className="aviso mt">Ainda {exemplos === 1 ? "há 1 foto de exemplo" : `há ${exemplos} fotos de exemplo`}. Troque pelas da sua loja antes de postar.</div>}
          {children}
          {rascunho.estado === "guardado" && <small className="mudo" data-rascunho>Rascunho guardado neste aparelho. Pode fechar e continuar depois.</small>}
          {rascunho.estado === "falhou" && <div className="aviso mt">Este aparelho não deixou guardar o rascunho. Baixe as imagens antes de sair.</div>}
        </section>
      </div>
    </div>
  );
}

/** Baixa as imagens na ordem. No celular, abre a janela de compartilhar com todas juntas, para ir à galeria. */
export async function baixarImagens(arquivos: File[]) {
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (matchMedia("(pointer: coarse)").matches && nav.canShare?.({ files: arquivos })) {
    try { await nav.share({ files: arquivos }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  for (const f of arquivos) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    if (arquivos.length > 1) await new Promise((r) => setTimeout(r, 400));
  }
}
