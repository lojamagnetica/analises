"use client";

import { confirmar } from "@/components/Confirmar";
import { useEffect, useState } from "react";
import { Excluir } from "@/components/Excluir";
import { Carregando, useDados } from "@/lib/hub";
import { buscarKit, logoEmPng, salvarKit } from "@/lib/kit";
import {
  abrirArquivoMarca, arquivoDaLogo, baixarArquivoMarca, buscarKitMarca, ehImagem, excluirArquivoMarca, extensao,
  renomearArquivoMarca, salvarKitMarca, subirArquivoMarca, tamanhoLegivel, TIPOS,
  type ArquivoMarca, type KitMarca, type TipoArquivo,
} from "@/lib/marca-kit";

/** Um arquivo do kit: miniatura (ou o tipo do arquivo), nome que dá para trocar, baixar e excluir. */
function Arquivo({ a, link, recarregar, extra }: { a: ArquivoMarca; link?: string; recarregar: () => void; extra?: React.ReactNode }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(a.nome);
  // Logo clara some no fundo claro: dá para ver a miniatura no fundo escuro.
  const [escuro, setEscuro] = useState(false);
  const xadrez = escuro ? "#1A1A18" : "repeating-conic-gradient(#e9e6df 0% 25%, #f7f5f0 0% 50%) 50% / 16px 16px";
  const foto = a.tipo === "foto" && !!link;
  return (
    <div className="card" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
      <button type="button" onClick={() => abrirArquivoMarca(a)} aria-label={`Abrir ${a.nome}`}
        style={{ height: 120, borderRadius: 8, border: "1px solid var(--line)", background: link ? xadrez : "var(--soft)", display: "grid", placeItems: "center", cursor: "pointer", padding: foto ? 0 : 8, overflow: "hidden" }}>
        {link ? <img src={link} alt="" style={foto ? { width: "100%", height: "100%", objectFit: "cover" } : { maxWidth: "100%", maxHeight: 104, objectFit: "contain" }} />
          : <span style={{ fontFamily: "var(--font-marca, inherit)", fontWeight: 600, fontSize: "var(--fs-cartao)", letterSpacing: 1, color: "var(--muted, #8C8A84)" }}>{extensao(a.arquivo)}</span>}
      </button>
      {editando ? (
        <div className="linha" style={{ gap: 6 }}>
          <input type="text" value={nome} aria-label="Nome do arquivo" onChange={(e) => setNome(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
          <button type="button" className="btn p peq" onClick={async () => { await renomearArquivoMarca(a.id, nome.trim() || a.nome); setEditando(false); recarregar(); }}>Salvar</button>
        </div>
      ) : (
        <div style={{ fontWeight: 600, fontSize: "var(--fs-texto-p)", lineHeight: 1.3, wordBreak: "break-word" }}>{a.nome}</div>
      )}
      <div className="mudo" style={{ fontSize: "var(--fs-legenda)" }}>{extensao(a.arquivo)} · {tamanhoLegivel(a.tamanho)}</div>
      <div className="linha" style={{ gap: 10, flexWrap: "wrap", fontSize: "var(--fs-apoio)" }}>
        <button type="button" className="link-loja" onClick={() => baixarArquivoMarca(a)}>Baixar</button>
        {!editando && <button type="button" className="link-loja" onClick={() => setEditando(true)}>Editar nome</button>}
        {link && !foto && <button type="button" className="link-loja" onClick={() => setEscuro(!escuro)}>{escuro ? "Fundo claro" : "Fundo escuro"}</button>}
        <Excluir pergunta={`Excluir "${a.nome}" do kit da marca?`} fazer={() => excluirArquivoMarca(a)} aoFim={recarregar} />
      </div>
      {extra}
    </div>
  );
}

/** Kit de marca completo da loja: logos, paleta, fontes, manual, fotos e outros. A loja e a equipe sobem e mantêm. */
export function KitMarcaCompleto({ portalId }: { portalId: string }) {
  const { dados, recarregar } = useDados(() => buscarKitMarca(portalId), [portalId]);
  const [kit, setKit] = useState<KitMarca | null>(null);
  const [subindo, setSubindo] = useState<TipoArquivo | null>(null);
  const [aviso, setAviso] = useState("");
  const [avisoKit, setAvisoKit] = useState("");
  useEffect(() => { if (dados) setKit(dados.kit); }, [dados]);
  if (!dados || !kit) return <Carregando />;
  const mudar = (novo: Partial<KitMarca>) => { setKit({ ...kit, ...novo }); setAvisoKit(""); };

  const subir = async (tipo: TipoArquivo, lista: FileList | null) => {
    if (!lista?.length) return;
    setSubindo(tipo); setAviso("");
    try {
      let ordem = dados.arquivos.filter((a) => a.tipo === tipo).length;
      for (const f of Array.from(lista)) await subirArquivoMarca(portalId, tipo, f, ordem++);
    } catch (e) { setAviso((e as Error).message); }
    setSubindo(null); recarregar();
  };

  // Manda uma das logos para o Kit do Montador (os carrosséis passam a sair com ela).
  const usarNoMontador = async (a: ArquivoMarca) => {
    try {
      const png = await logoEmPng(await arquivoDaLogo(a));
      const atual = await buscarKit(portalId);
      await salvarKit(portalId, atual?.id ?? null, { ...(atual?.identidade ?? {}), logo_img: png });
      setAviso(`"${a.nome}" agora é a logo dos seus carrosséis no Montador.`);
    } catch (e) { setAviso((e as Error).message); }
  };

  const caixa = (t: (typeof TIPOS)[number]) => {
    const lista = dados.arquivos.filter((a) => a.tipo === t.tipo);
    return (
      <div key={t.tipo} className="card mb">
        <div className="linha entre" style={{ gap: 10, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>{t.titulo} {lista.length > 0 && <span className="mudo" style={{ fontWeight: 400, fontSize: "var(--fs-texto-p)" }}>· {lista.length}</span>}</h3>
          <label className="btn s peq" style={{ cursor: "pointer" }}>
            {subindo === t.tipo ? "Subindo…" : lista.length ? "Adicionar mais" : "Subir arquivos"}
            <input type="file" multiple accept={t.aceita} hidden aria-label={`Subir ${t.titulo.toLowerCase()}`} disabled={subindo !== null}
              onChange={(e) => { const f = e.target.files; subir(t.tipo, f).finally(() => { e.target.value = ""; }); }} />
          </label>
        </div>
        <p className="mudo" style={{ marginTop: 6 }}>{t.ajuda}</p>
        {lista.length === 0 ? <p className="ajuda" style={{ margin: 0 }}>Nada aqui ainda. Pode subir vários de uma vez.</p> : (
          <div className="grade g4" style={{ gap: 10 }}>
            {lista.map((a) => (
              <Arquivo key={a.id} a={a} link={dados.links[a.arquivo]} recarregar={recarregar}
                extra={t.tipo === "logo" && ehImagem(a.arquivo) && !a.arquivo.endsWith(".svg")
                  ? <button type="button" className="btn s peq" onClick={() => usarNoMontador(a)}>Usar no Montador</button> : undefined} />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {aviso && <p className="aviso ok mb" role="status">{aviso}</p>}
      {caixa(TIPOS[0])}

      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>Paleta de cores</h3>
        <p className="mudo" style={{ marginTop: 0 }}>O nome e o código de cada cor da marca (está no manual). Assim ninguém erra o tom.</p>
        {kit.cores.length === 0 && <p className="ajuda">Nenhuma cor ainda.</p>}
        <div className="grade g4" style={{ gap: 10 }}>
          {kit.cores.map((c, i) => (
            <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 10, overflow: "hidden", background: "var(--card)" }}>
              <label style={{ display: "block", height: 70, background: c.hex, cursor: "pointer" }} title="Trocar a cor">
                <input type="color" value={c.hex} hidden aria-label={`Cor ${c.nome || i + 1}`} onChange={(e) => mudar({ cores: kit.cores.map((x, j) => j === i ? { ...x, hex: e.target.value.toUpperCase() } : x) })} />
              </label>
              <div style={{ padding: 8, display: "grid", gap: 4 }}>
                <input type="text" value={c.nome} placeholder="Nome da cor" aria-label="Nome da cor" onChange={(e) => mudar({ cores: kit.cores.map((x, j) => j === i ? { ...x, nome: e.target.value } : x) })} />
                <div className="linha entre">
                  <input type="text" value={c.hex} aria-label="Código da cor" style={{ width: 96, fontFamily: "monospace" }}
                    onChange={(e) => mudar({ cores: kit.cores.map((x, j) => j === i ? { ...x, hex: e.target.value } : x) })} />
                  <button type="button" className="link-loja" style={{ color: "var(--red)", fontSize: "var(--fs-apoio)" }} onClick={async () => { if ((await confirmar("Tirar esta cor da paleta?"))) mudar({ cores: kit.cores.filter((_, j) => j !== i) }); }}>Remover</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        <button type="button" className="btn s peq mt" onClick={() => mudar({ cores: [...kit.cores, { nome: "", hex: "#8C8A84" }] })}>+ Adicionar cor</button>
      </div>

      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>Fontes (letras)</h3>
        <p className="mudo" style={{ marginTop: 0 }}>O nome de cada letra e onde ela entra. Os arquivos das fontes vão na caixa logo abaixo.</p>
        {kit.fontes.map((f, i) => (
          <div key={i} className="linha" style={{ gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
            <input type="text" value={f.nome} placeholder="Nome da fonte (ex.: Outfit)" aria-label="Nome da fonte" style={{ flex: "1 1 180px", fontFamily: f.nome ? `"${f.nome}", inherit` : undefined }}
              onChange={(e) => mudar({ fontes: kit.fontes.map((x, j) => j === i ? { ...x, nome: e.target.value } : x) })} />
            <input type="text" value={f.uso} placeholder="Onde usa (ex.: títulos)" aria-label="Onde usa a fonte" style={{ flex: "1 1 180px" }}
              onChange={(e) => mudar({ fontes: kit.fontes.map((x, j) => j === i ? { ...x, uso: e.target.value } : x) })} />
            <button type="button" className="link-loja" style={{ color: "var(--red)", fontSize: "var(--fs-apoio)" }} onClick={async () => { if ((await confirmar("Tirar esta fonte do kit?"))) mudar({ fontes: kit.fontes.filter((_, j) => j !== i) }); }}>Remover</button>
          </div>
        ))}
        <button type="button" className="btn s peq" onClick={() => mudar({ fontes: [...kit.fontes, { nome: "", uso: "" }] })}>+ Adicionar fonte</button>
        <label className="rotulo mt" style={{ display: "block" }}>Observações do kit</label>
        <textarea rows={3} value={kit.observacoes ?? ""} placeholder="Ex.: a logo nunca vai sobre foto escura; o dourado só aparece em detalhes."
          onChange={(e) => mudar({ observacoes: e.target.value })} style={{ width: "100%" }} />
        <div className="linha mt" style={{ gap: 10 }}>
          <button type="button" className="btn p" onClick={async () => {
            try { await salvarKitMarca({ ...kit, cores: kit.cores.filter((c) => c.hex), fontes: kit.fontes.filter((f) => f.nome.trim()) }); setAvisoKit("Paleta e fontes salvas."); recarregar(); }
            catch (e) { setAvisoKit((e as Error).message); }
          }}>Salvar paleta e fontes</button>
          {avisoKit && <span className="aviso ok" role="status">{avisoKit}</span>}
        </div>
      </div>

      {TIPOS.slice(1).map(caixa)}
    </>
  );
}
