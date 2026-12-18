"use client";

// Editor de um modelo de card: os campos à esquerda, a prévia ao vivo à direita.
// A arte (cores, logo, letras) não muda; só os textos e a foto.
import { confirmar } from "@/components/Confirmar";
import { useEffect, useRef, useState } from "react";
import { LIVRE0, chaveLivre, gravarLivre, lerLivre, type Livre, POSICOES_LOGO, SEM, aplicar, coresDoHtml, lerCores, trocarCores, chaveAjuste, logosDoCard, gerarImagem, htmlDoModelo, lerAjuste, lerFoto, montarNoFrame, nomeArquivo, posicaoDoModelo, valoresPadrao, type Modelo, type Valores } from "@/lib/modelos";

type Props = {
  modelo: Modelo;
  inicial?: Valores;
  /** Botão principal. Recebe o PNG e os valores (ex.: salvar no post). Sem ele, o botão é "Baixar". */
  aoSalvar?: (png: Blob, valores: Valores) => Promise<void>;
  rotuloSalvar?: string;
  aoFechar?: () => void;
  /** Rascunho guardado (fotos e textos ainda não salvos) e aviso a cada mudança, para não perder ao trocar de modelo. */
  rascunho?: Valores;
  aoMudar?: (v: Valores) => void;
};

export function ModeloEditor({ modelo, inicial, aoSalvar, rotuloSalvar = "Salvar no post", aoFechar, rascunho, aoMudar }: Props) {
  const [v, setV] = useState<Valores>({ ...valoresPadrao(modelo), ...(inicial ?? {}), ...(rascunho ?? {}) });
  const primeira = useRef(true);
  useEffect(() => { if (primeira.current) { primeira.current = false; return; } aoMudar?.(v); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const [html, setHtml] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.3);
  const montado = useRef(false);
  const [temLogo, setTemLogo] = useState(false);

  useEffect(() => { htmlDoModelo(modelo).then(setHtml).catch((e) => setMsg((e as Error).message)); }, [modelo]);
  useEffect(() => {
    if (!html || !frame.current) return;
    montado.current = false;
    montarNoFrame(frame.current, trocarCores(html, lerCores(v)), modelo, v).then((d) => { montado.current = true; setTemLogo(logosDoCard(d).length > 0); arrastar(d); });
  }, [html, v.__cores]); // eslint-disable-line react-hooks/exhaustive-deps
  const cores = html ? coresDoHtml(html) : [];
  const trocadas = lerCores(v);
  const mudarCor = (orig: string, nova: string) => mudar("__cores", JSON.stringify({ ...trocadas, [orig]: nova }));
  // Atualiza a prévia a cada letra, sem recarregar o modelo.
  useEffect(() => {
    const d = frame.current?.contentDocument;
    if (montado.current && d) aplicar(d, modelo, v);
  }, [v, modelo]);
  useEffect(() => {
    const ajustar = () => { const w = caixa.current?.clientWidth ?? 320; setEscala(Math.min(w, 420) / modelo.largura); };
    ajustar(); window.addEventListener("resize", ajustar); return () => window.removeEventListener("resize", ajustar);
  }, [modelo.largura]);

  const mudar = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }));
  // Liberdade real: letra maior/menor, elemento maior/menor e arrastar na prévia (o arraste vale na imagem baixada).
  const vRef = useRef(v); vRef.current = v;
  const livre = (campo: string, parte: Partial<Livre>) => setV((x) => {
    const l = { ...lerLivre(x, campo), ...parte };
    const y = { ...x };
    if (l.dx === 0 && l.dy === 0 && l.s === 1 && l.fs === 1) delete y[chaveLivre(campo)]; else y[chaveLivre(campo)] = gravarLivre(l);
    return y;
  });
  const arrastar = (d: Document) => {
    if ((d as Document & { _arrasta?: boolean })._arrasta) return;
    (d as Document & { _arrasta?: boolean })._arrasta = true;
    const st = d.createElement("style"); st.textContent = "[data-campo]{cursor:move;touch-action:none}[data-campo].arrastando{outline:3px dashed rgba(110,16,32,.7);outline-offset:4px}"; d.head.appendChild(st);
    let ativo: { el: HTMLElement; campo: string; x: number; y: number; l: Livre } | null = null;
    d.addEventListener("pointerdown", (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-campo]");
      if (!el) return;
      e.preventDefault();
      const campo = el.dataset.campo!;
      ativo = { el, campo, x: e.clientX, y: e.clientY, l: lerLivre(vRef.current, campo) };
      el.classList.add("arrastando");
      el.setPointerCapture?.(e.pointerId);
    });
    d.addEventListener("pointermove", (e) => {
      if (!ativo) return;
      livre(ativo.campo, { dx: ativo.l.dx + (e.clientX - ativo.x), dy: ativo.l.dy + (e.clientY - ativo.y) });
    });
    const soltar = () => { ativo?.el.classList.remove("arrastando"); ativo = null; };
    d.addEventListener("pointerup", soltar); d.addEventListener("pointercancel", soltar);
  };
  const Livres = ({ campo, texto }: { campo: string; texto: boolean }) => {
    const l = lerLivre(v, campo);
    const mexeu = l.dx !== 0 || l.dy !== 0 || l.s !== 1 || l.fs !== 1;
    return (
      <div className="livres">
        {texto && <span className="livre-par"><small>Letra</small><button type="button" aria-label="Letra menor" onClick={() => livre(campo, { fs: Math.max(0.4, l.fs - 0.08) })}>A−</button><button type="button" aria-label="Letra maior" onClick={() => livre(campo, { fs: Math.min(2.5, l.fs + 0.08) })}>A+</button></span>}
        <span className="livre-par"><small>Tamanho</small><button type="button" aria-label="Reduzir o elemento" onClick={() => livre(campo, { s: Math.max(0.4, l.s - 0.08) })}>−</button><button type="button" aria-label="Ampliar o elemento" onClick={() => livre(campo, { s: Math.min(2.5, l.s + 0.08) })}>+</button></span>
        {mexeu && <button type="button" className="livre-volta" onClick={() => livre(campo, LIVRE0)}>Voltar ao lugar</button>}
      </div>
    );
  };
  // Ajustar a foto: mexer para os lados, para cima e para baixo e dar zoom, a partir de onde a arte já deixava.
  const ajuste = (campo: string) => {
    const a = lerAjuste(v, campo);
    if (a) return a;
    const d = frame.current?.contentDocument;
    const p = d ? posicaoDoModelo(d, campo) : { x: 50, y: 50 };
    return { ...p, z: 1 };
  };
  const ajustar = (campo: string, parte: "x" | "y" | "z", n: number) => {
    const a = { ...ajuste(campo), [parte]: n };
    mudar(chaveAjuste(campo), `${a.x},${a.y},${a.z}`);
  };
  const gerar = async () => gerarImagem(modelo, v);
  const salvar = async () => {
    setOcupado(true); setMsg("Gerando a imagem…");
    try {
      const png = await gerar();
      if (aoSalvar) { await aoSalvar(png, v); setMsg("Salvo."); }
      else {
        const a = document.createElement("a"); a.href = URL.createObjectURL(png); a.download = nomeArquivo(modelo); a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000); setMsg("");
      }
    } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  const compartilhar = async () => {
    setOcupado(true);
    try {
      const png = await gerar();
      const f = new File([png], nomeArquivo(modelo), { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [f] })) await nav.share({ files: [f] });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(png); a.download = f.name; a.click(); }
    } catch (e) { if ((e as Error).name !== "AbortError") setMsg((e as Error).message); }
    setOcupado(false);
  };

  return (
    <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, alignItems: "start" }}>
      <div style={{ display: "grid", gap: 12 }}>
        {modelo.campos.map((c) => (
          <div key={c.chave} style={{ display: "grid", gap: 4 }}>
            <b style={{ fontSize: 13.5 }}>{c.rotulo}</b>
            {c.tipo === "foto" ? (
              <>
                {v[c.chave] === SEM ? (
                  <div className="card" style={{ textAlign: "center", padding: 12, borderStyle: "dashed" }}>
                    <span className="mudo">Fora do card</span>{" · "}
                    <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", textDecoration: "underline", font: "inherit" }} onClick={() => mudar(c.chave, "")}>usar de novo</button>
                  </div>
                ) : <>
                <label className="card" style={{ display: "block", cursor: "pointer", textAlign: "center", padding: 12, borderStyle: v[c.chave] ? "solid" : "dashed" }}>
                  <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setV((x) => { const y = { ...x, [c.chave]: "" }; delete y[chaveAjuste(c.chave)]; return y; }); if (f) mudar(c.chave, await lerFoto(f)); e.target.value = ""; }} />
                  {v[c.chave] ? "✓ Foto escolhida · toque para trocar" : "Toque para escolher a foto"}
                </label>
                {!v[c.chave] && <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline", justifySelf: "start" }} onClick={() => mudar(c.chave, SEM)}>Não usar esta foto (sai do card)</button>}
                </>}
                {v[c.chave] && v[c.chave] !== SEM && (
                  <div style={{ display: "grid", gap: 2, fontSize: 13, padding: "2px 4px" }}>
                    <span className="linha entre"><span>Zoom</span>
                      <span className="linha" style={{ gap: 12 }}>
                        <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline" }} onClick={() => setV((x) => { const y = { ...x }; delete y[chaveAjuste(c.chave)]; return y; })}>Voltar ao original</button>
                        <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline", color: "var(--red, #b42318)" }} onClick={async () => { if ((await confirmar("Tirar esta foto do card?"))) setV((x) => { const y = { ...x, [c.chave]: "" }; delete y[chaveAjuste(c.chave)]; return y; }); }}>Tirar a foto</button>
                      </span>
                    </span>
                    <input type="range" min={1} max={3} step={0.02} value={ajuste(c.chave).z} onChange={(e) => ajustar(c.chave, "z", Number(e.target.value))} />
                    <span>Esquerda ↔ direita</span>
                    <input type="range" min={0} max={100} step={1} value={ajuste(c.chave).x} onChange={(e) => ajustar(c.chave, "x", Number(e.target.value))} />
                    <span>Cima ↕ baixo</span>
                    <input type="range" min={0} max={100} step={1} value={ajuste(c.chave).y} onChange={(e) => ajustar(c.chave, "y", Number(e.target.value))} />
                  </div>
                )}
              </>
            ) : (
              <textarea value={v[c.chave] ?? ""} rows={c.tipo === "linhas" ? 4 : Math.min(4, Math.max(1, (v[c.chave] ?? "").split("\n").length))}
                onChange={(e) => mudar(c.chave, e.target.value)} style={{ width: "100%", font: "inherit", fontSize: 15, padding: 10, borderRadius: 10, border: "1px solid var(--linha, #e5e0d8)", resize: "vertical" }} />
            )}
            {v[c.chave] !== SEM && <Livres campo={c.chave} texto={c.tipo !== "foto"} />}
            {c.tipo === "linhas" && <small className="mudo">Um item por linha.</small>}
            {c.tipo === "texto" && !(v[c.chave] ?? "").trim() && <small className="mudo">Vazio: sai do card (com o traço, se tiver).</small>}
          </div>
        ))}
        {temLogo && (
          <div style={{ display: "grid", gap: 4 }}>
            <b style={{ fontSize: 13.5 }}>Logo</b>
            <div className="chips">
              {POSICOES_LOGO.map((o) => <button key={o.id} type="button" className={`chip${(v.__logo ?? "") === o.id ? " escolhido" : ""}`} onClick={() => mudar("__logo", o.id)}>{o.rotulo}</button>)}
            </div>
            <small className="mudo">Se a logo atrapalhar a foto, mude de canto ou tire.</small>
          </div>
        )}
        {cores.length > 0 && (
          <div style={{ display: "grid", gap: 4 }}>
            <span className="linha entre"><b style={{ fontSize: 13.5 }}>Cores</b>
              {Object.keys(trocadas).length > 0 && <button type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, textDecoration: "underline" }} onClick={() => mudar("__cores", "")}>Voltar às cores do modelo</button>}
            </span>
            <div className="linha" style={{ gap: 10, flexWrap: "wrap" }}>
              {cores.map((c) => (
                <label key={c} title="Toque para trocar esta cor" style={{ cursor: "pointer", display: "grid", justifyItems: "center", gap: 2 }}>
                  <input type="color" value={trocadas[c] ?? c} onChange={(e) => mudarCor(c, e.target.value)} style={{ width: 44, height: 44, border: "1px solid var(--linha, #e5e0d8)", borderRadius: 10, padding: 2, background: "#fff", cursor: "pointer" }} />
                </label>
              ))}
            </div>
            <small className="mudo">Toque numa cor e escolha a da sua marca. As fotos não mudam de cor.</small>
          </div>
        )}
        <small className="mudo">Arraste textos e fotos na prévia para mudar de lugar. Para destacar uma palavra em itálico, escreva entre asteriscos: *você*.</small>
      </div>
      <div ref={caixa} style={{ display: "grid", gap: 10, justifyItems: "center" }}>
        <div style={{ width: modelo.largura * escala, height: modelo.altura * escala, overflow: "hidden", borderRadius: 4, boxShadow: "0 10px 28px rgba(20,18,16,.16)", background: "#eee" }}>
          <iframe ref={frame} title={`Prévia: ${modelo.nome}`} style={{ width: modelo.largura, height: modelo.altura, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0" }} />
        </div>
        {msg && <div className="aviso" style={{ width: "100%" }}>{msg}</div>}
        <div className="linha" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn p" disabled={ocupado || !html} onClick={salvar}>{aoSalvar ? rotuloSalvar : "Baixar imagem"}</button>
          {!aoSalvar && <button type="button" className="btn s" disabled={ocupado || !html} onClick={compartilhar}>Salvar no celular</button>}
          <button type="button" className="btn s" disabled={ocupado} onClick={() => setV({ ...valoresPadrao(modelo), ...(inicial ?? {}) })}>{inicial ? "Desfazer as mudanças" : "Voltar ao texto do modelo"}</button>
          {aoFechar && <button type="button" className="btn s" onClick={aoFechar}>Fechar</button>}
        </div>
      </div>
    </div>
  );
}
