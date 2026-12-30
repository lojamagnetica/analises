"use client";

// EDITOR ÚNICO DA MARCA (aprovado pela Camilla em 22/12/2026): o kit completo da loja numa tela só.
// A mesma tela abre no cabeçalho do Montador ("Editar minha marca"), na página /marca e na entrada em 4 passos
// (Comece aqui): mesmos campos, mesmos dados. Nada de editor enxuto e outro completo.
// - Logos e símbolos sem limite, cada um com nome; um deles é a principal. Subir logo sempre ACRESCENTA, nunca troca.
// - A paleta do kit é a ÚNICA cor editável. Os papéis das peças (fundo, apoio, destaque, texto) apontam para cores
//   da paleta (lib/marca-paleta); identidade.cores é só o resultado, gravado junto.
// - Fontes (nome, uso e arquivos) e a letra das peças no Montador; manual, fotos e outros arquivos.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { Arquivo } from "@/components/ArquivoDaMarca";
import { Carregando, useDados, useEscondida } from "@/lib/hub";
import { arquivoDaLogo, buscarKitMarca, ehImagem, salvarMarca, subirArquivoMarca, TIPOS, type ArquivoMarca, type FonteMarca, type TipoArquivo } from "@/lib/marca-kit";
import { FUNDO_PRODUTO } from "@/lib/foto-peca";
import { buscarKit, coresDaLogo, logoEmPng, PALETAS, salvarKit } from "@/lib/kit";
import { comPapeis, coresDosPapeis, hexValido, paletaDasCoresAntigas, PAPEIS, type CorDaPaleta, type Papel } from "@/lib/marca-paleta";
import { carregarFontes, desenhar, LETRAS_APOIO, type Dados, type Formato, type Identidade, type LetraApoio } from "@/lib/montador";

/** Três artes de exemplo, desenhadas com a marca, para a loja ver como fica antes de salvar. */
function Previa({ id, foto }: { id: Identidade; foto: HTMLImageElement | null }) {
  const refs = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)];
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((t) => t + 1); window.addEventListener("montador-imagem", f); carregarFontes().then(f); return () => window.removeEventListener("montador-imagem", f); }, []);
  useEffect(() => {
    const f = { img: foto, zoom: 100, altura: 30 };
    const pecas: [Formato, Dados][] = [
      ["look", { kic: "01 · Para a ceia", tit: "Vestido longo e leve", pre: "Confortável a noite toda", cta: "", f1: f, f2: f }],
      ["tweet", { kic: `${id.perfil?.nome ?? ""} · ${id.perfil?.arroba ?? ""}`, tit: "*Vista-se como a rainha que é.* O seu momento de reinar chegou.", pre: "", cta: "", f1: f, f2: f }],
      ["preco", { kic: "Novidade da semana", tit: "Vestido midi", pre: "R$ 189,90", cta: "Chama no WhatsApp", f1: f, f2: f }],
    ];
    pecas.forEach(([fmt, d], i) => { const c = refs[i].current; if (c) desenhar(c, fmt, d, id); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, foto, tick]);
  return (
    <div className="grade g3 previa-da-marca" style={{ gap: 10 }}>
      {refs.map((r, i) => <canvas key={i} ref={r} aria-label={`Arte de exemplo ${i + 1}`} style={{ width: "100%", borderRadius: 10, border: "1px solid var(--line)" }} />)}
    </div>
  );
}

/** Data URL (logo antiga guardada só como imagem) → arquivo, para entrar na lista de logos do kit sem se perder. */
async function arquivoDaImagem(src: string, nome: string) {
  const b = await (await fetch(src)).blob();
  return new File([b], nome, { type: b.type || "image/png" });
}

export function MinhaMarca({ portalId, loja, aoSalvar }: { portalId: string; loja: string; compacto?: boolean; aoSalvar?: (id: Identidade) => void }) {
  const semMontador = useEscondida()("/conteudo/montador");
  const { dados: kitMontador, recarregar: recarregarId } = useDados(() => buscarKit(portalId), [portalId]);
  const { dados, recarregar } = useDados(() => buscarKitMarca(portalId), [portalId]);
  const [id, setId] = useState<Identidade | null>(null);
  const [paleta, setPaleta] = useState<CorDaPaleta[]>([]);
  const [fontes, setFontes] = useState<FonteMarca[]>([]);
  const [obs, setObs] = useState("");
  const [sugeridas, setSugeridas] = useState<string[]>([]);
  const [aviso, setAviso] = useState("");
  const [subindo, setSubindo] = useState<TipoArquivo | null>(null);
  const [foto, setFoto] = useState<HTMLImageElement | null>(null);
  // Carrega uma vez: a identidade (logo, perfil, letra) e o kit (paleta, fontes, observações).
  useEffect(() => {
    if (kitMontador === undefined || !dados || id) return;
    const ident = kitMontador?.identidade ?? { perfil: { nome: loja, arroba: "" } };
    setId(ident);
    // Paleta única: a do kit. Loja sem paleta, mas com as 4 cores antigas: elas viram a paleta, cada uma no seu papel.
    const doKit = (dados.kit.cores ?? []) as CorDaPaleta[];
    setPaleta(comPapeis(doKit.length ? doKit : paletaDasCoresAntigas(ident.cores)));
    setFontes(dados.kit.fontes ?? []);
    setObs(dados.kit.observacoes ?? "");
  }, [kitMontador, dados, loja, id]);
  // A foto da loja aparece na prévia das peças.
  const fotoLoja = dados?.arquivos.find((a) => a.tipo === "foto") ?? null;
  useEffect(() => {
    const link = fotoLoja ? dados?.links[fotoLoja.arquivo] : null;
    if (!link) return;
    const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => setFoto(im); im.src = link;
  }, [fotoLoja?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!id || !dados) return <Carregando />;

  const papeis = coresDosPapeis(paleta);
  const comCores: Identidade = { ...id, ...(papeis ? { cores: papeis } : {}) };
  const mudar = (novo: Partial<Identidade>) => { setId({ ...id, ...novo }); setAviso(""); };
  const mudarPaleta = (p: CorDaPaleta[]) => { setPaleta(comPapeis(p)); setAviso(""); };

  const salvarTudo = async () => {
    try {
      const final = comPapeis(paleta);
      const ident: Identidade = { ...id, ...(coresDosPapeis(final) ? { cores: coresDosPapeis(final)! } : {}) };
      await salvarMarca(portalId, ident, { cores: final, fontes: fontes.filter((f) => f.nome.trim()), observacoes: obs.trim() || null });
      setAviso("Marca salva. Vale para o Hub inteiro: Montador, entrada, campanhas e peças.");
      aoSalvar?.(ident); recarregarId();
    } catch (e) { setAviso((e as Error).message); }
  };

  // ── Logos e símbolos: subir sempre acrescenta; a primeira vira a principal. ──
  const logos = dados.arquivos.filter((a) => a.tipo === "logo");
  const usarComoPrincipal = async (a: ArquivoMarca) => {
    try {
      // A principal antiga que existia só como imagem entra na lista antes, para não se perder.
      if (id.logo_img && !id.logo_arquivo) await subirArquivoMarca(portalId, "logo", await arquivoDaImagem(id.logo_img, "Logo principal anterior.png"), logos.length);
      const png = await logoEmPng(await arquivoDaLogo(a));
      const novo = { ...id, logo_img: png, logo_arquivo: a.id };
      await salvarKit(portalId, null, { ...(kitMontador?.identidade ?? {}), logo_img: png, logo_arquivo: a.id });
      setId(novo); setSugeridas(await coresDaLogo(png));
      setAviso(`"${a.nome}" agora é a logo principal.`); recarregar(); recarregarId();
    } catch (e) { setAviso((e as Error).message); }
  };
  const subir = async (tipo: TipoArquivo, lista: FileList | null) => {
    if (!lista?.length) return;
    setSubindo(tipo); setAviso("");
    try {
      let ordem = dados.arquivos.filter((a) => a.tipo === tipo).length;
      const novos: ArquivoMarca[] = [];
      for (const f of Array.from(lista)) novos.push(await subirArquivoMarca(portalId, tipo, f, ordem++));
      // Sem logo principal ainda: a primeira logo que subiu vira a principal.
      const primeira = novos.find((a) => ehImagem(a.arquivo) && !a.arquivo.endsWith(".svg"));
      if (tipo === "logo" && !id.logo_img && primeira) await usarComoPrincipal(primeira);
    } catch (e) { setAviso((e as Error).message); }
    setSubindo(null); recarregar();
  };
  const caixa = (tipo: TipoArquivo, titulo: string, ajuda: string, aceita: string, extra?: (a: ArquivoMarca) => React.ReactNode) => {
    const lista = dados.arquivos.filter((a) => a.tipo === tipo);
    return (
      <div className="card mb" key={tipo} data-caixa={tipo}>
        <div className="linha entre" style={{ gap: 10, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>{titulo} {lista.length > 0 && <span className="mudo" style={{ fontWeight: 400, fontSize: "var(--fs-texto-p)" }}>· {lista.length}</span>}</h3>
          <label className="btn s peq" style={{ cursor: "pointer" }}>
            {subindo === tipo ? "Subindo…" : lista.length ? "Adicionar mais" : "Subir arquivos"}
            <input type="file" multiple accept={aceita} hidden aria-label={`Subir ${titulo.toLowerCase()}`} disabled={subindo !== null}
              onChange={(e) => { const f = e.target.files; subir(tipo, f).finally(() => { e.target.value = ""; }); }} />
          </label>
        </div>
        <p className="mudo" style={{ marginTop: 6 }}>{ajuda}</p>
        {lista.length === 0 ? <p className="ajuda" style={{ margin: 0 }}>Nada aqui ainda. Pode subir vários de uma vez.</p> : (
          <div className="grade g4" style={{ gap: 10 }}>
            {lista.map((a) => <Arquivo key={a.id} a={a} link={dados.links[a.arquivo]} recarregar={recarregar} extra={extra?.(a)} />)}
          </div>
        )}
      </div>
    );
  };
  const tipo = (t: TipoArquivo) => TIPOS.find((x) => x.tipo === t)!;

  return (
    <div className="editor-da-marca">
      {/* 1. Logos e símbolos */}
      <div className="card mb" data-caixa="logo-principal">
        <h3 style={{ marginTop: 0 }}>1. Logos e símbolos</h3>
        <p className="mudo" style={{ marginTop: 0 }}>Suba todas as versões: a principal, o símbolo, a horizontal, a clara e a escura. Cada uma com o nome dela. Subir uma logo nova nunca apaga as outras. A principal vai nas peças; no Montador você escolhe qual vai em cada peça.</p>
        <div className="linha" style={{ gap: 14, flexWrap: "wrap", alignItems: "center" }}>
          {id.logo_img
            ? <span className="linha" style={{ gap: 10 }}><img src={id.logo_img} alt="Logo principal" style={{ height: 70, background: papeis?.fundo ?? "#F7F2EA", padding: 8, borderRadius: 10 }} /><span><b>Logo principal</b><br /><small className="mudo">{logos.find((a) => a.id === id.logo_arquivo)?.nome ?? "Guardada só como imagem"}</small></span></span>
            : <span className="mudo">Sem logo principal ainda: as peças saem com o nome da loja escrito.</span>}
        </div>
      </div>
      {caixa("logo", "Logos e símbolos da marca", "De preferência em PNG com fundo transparente. Se a logo vier num fundo liso, o Hub tira o fundo sozinho.", tipo("logo").aceita,
        (a) => ehImagem(a.arquivo) && !a.arquivo.endsWith(".svg")
          ? (a.id === id.logo_arquivo ? <span className="selo feito">Logo principal</span> : <button type="button" className="btn s peq" onClick={() => usarComoPrincipal(a)}>Usar como principal</button>)
          : undefined)}

      {/* 2. Paleta de cores: a ÚNICA cor da marca */}
      <div className="card mb" data-caixa="paleta">
        <h3 style={{ marginTop: 0 }}>2. Paleta de cores</h3>
        <p className="mudo" style={{ marginTop: 0 }}>As cores oficiais da marca, com o nome e o código. É a única cor do Hub: a entrada da loja, o Montador, as capas, o Link da Bio e as peças saem daqui. Em cada cor, diga qual papel ela faz nas peças.</p>
        {paleta.length === 0 && <p className="ajuda">Nenhuma cor ainda. Adicione as cores do manual, use as cores da sua logo ou comece por uma paleta pronta.</p>}
        <div className="grade g4" style={{ gap: 10 }}>
          {paleta.map((c, i) => (
            <div key={i} className="cor-da-paleta" style={{ border: "1px solid var(--line)", borderRadius: 10, overflow: "hidden", background: "var(--card)" }}>
              <label style={{ display: "block", height: 64, background: hexValido(c.hex) ? c.hex : "#ccc", cursor: "pointer" }} title="Trocar a cor">
                <input type="color" value={hexValido(c.hex) ? c.hex : "#cccccc"} hidden aria-label={`Cor ${c.nome || i + 1}`} onChange={(e) => mudarPaleta(paleta.map((x, j) => (j === i ? { ...x, hex: e.target.value.toUpperCase() } : x)))} />
              </label>
              <div style={{ padding: 8, display: "grid", gap: 4 }}>
                <input type="text" value={c.nome} placeholder="Nome da cor" aria-label="Nome da cor" onChange={(e) => setPaleta(paleta.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
                <input type="text" value={c.hex} aria-label="Código da cor" style={{ fontFamily: "monospace" }} onChange={(e) => setPaleta(paleta.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} onBlur={() => mudarPaleta(paleta)} />
                <select value={c.papel ?? ""} aria-label="Papel nas peças" onChange={(e) => {
                  const p = (e.target.value || null) as Papel | null;
                  // Cada papel é de uma cor só: quem tinha esse papel fica sem.
                  mudarPaleta(paleta.map((x, j) => (j === i ? { ...x, papel: p } : p && x.papel === p ? { ...x, papel: null } : x)));
                }}>
                  <option value="">Sem papel nas peças</option>
                  {PAPEIS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
                <button type="button" className="link-loja" style={{ color: "var(--red)", fontSize: "var(--fs-apoio)", justifySelf: "start" }} onClick={async () => { if ((await confirmar("Tirar esta cor da paleta?"))) mudarPaleta(paleta.filter((_, j) => j !== i).map((x) => ({ ...x, papel: x.papel === c.papel ? null : x.papel }))); }}>Remover</button>
              </div>
            </div>
          ))}
        </div>
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn s peq" onClick={() => mudarPaleta([...paleta, { nome: "", hex: "#8C8A84", papel: null }])}>+ Adicionar cor</button>
          {id.logo_img && sugeridas.length === 0 && <button type="button" className="btn s peq" onClick={async () => setSugeridas(await coresDaLogo(id.logo_img!))}>Ver as cores da minha logo</button>}
        </div>
        {sugeridas.length > 0 && (
          <p className="ajuda">Cores da sua logo: {sugeridas.map((c) => (
            <button key={c} type="button" title={`Acrescentar ${c} à paleta`} onClick={() => mudarPaleta([...paleta, { nome: "", hex: c, papel: null }])}
              style={{ width: 22, height: 22, borderRadius: 11, background: c, border: "1px solid #0003", marginRight: 6, verticalAlign: "middle", cursor: "pointer" }} />
          ))} toque para acrescentar à paleta.</p>
        )}
        <details className="mt">
          <summary style={{ cursor: "pointer" }}>Ainda não sabe as cores? Comece por uma paleta pronta</summary>
          <div className="chips mt">
            {PALETAS.map((p) => (
              <button key={p.nome} type="button" className="chip" onClick={async () => { if (!paleta.length || (await confirmar(`Trocar a paleta inteira pela "${p.nome}"?`))) mudarPaleta(paletaDasCoresAntigas(p.cores)); }}>
                <span aria-hidden style={{ display: "inline-flex", marginRight: 6 }}>{Object.values(p.cores).map((c) => <i key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c, border: "1px solid #0002", marginLeft: -3 }} />)}</span>{p.nome}
              </button>
            ))}
          </div>
        </details>
        <label className="mt" style={{ display: "block" }}><span className="rotulo">Fundo das fotos de produto</span>
          {/* Aponta para uma cor da paleta (a paleta é a única cor editável); sem escolha, o creme padrão. */}
          <select value={(id.fundo_produto ?? FUNDO_PRODUTO).toUpperCase()} onChange={(e) => mudar({ fundo_produto: e.target.value })}>
            <option value={FUNDO_PRODUTO}>Creme padrão ({FUNDO_PRODUTO})</option>
            {[...new Set([...paleta.map((c) => c.hex.toUpperCase()).filter(hexValido), ...(id.fundo_produto ? [id.fundo_produto.toUpperCase()] : [])])].filter((h) => h !== FUNDO_PRODUTO)
              .map((h) => <option key={h} value={h}>{paleta.find((c) => c.hex.toUpperCase() === h)?.nome || "Cor da paleta"} ({h})</option>)}
          </select>
          <small className="mudo">O Hub usa nas fotos das peças que trata.</small>
        </label>
      </div>

      {/* 3. Nome, @, fontes e a letra das peças */}
      <div className="card mb" data-caixa="fontes">
        <h3 style={{ marginTop: 0 }}>3. Nome, @ e fontes</h3>
        <div className="grade g2" style={{ gap: 10 }}>
          <div><label className="rotulo">Nome da loja</label><input type="text" value={id.perfil?.nome ?? ""} onChange={(e) => mudar({ perfil: { ...id.perfil, nome: e.target.value } })} /></div>
          <div><label className="rotulo">@ do Instagram</label><input type="text" value={id.perfil?.arroba ?? ""} placeholder="@sualoja" onChange={(e) => mudar({ perfil: { ...id.perfil, arroba: e.target.value } })} /></div>
        </div>
        <label className="rotulo mt" style={{ display: "block" }}>As fontes da marca (nome e onde usa)</label>
        {fontes.map((f, i) => (
          <div key={i} className="linha" style={{ gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
            <input type="text" value={f.nome} placeholder="Nome da fonte (ex.: Outfit)" aria-label="Nome da fonte" style={{ flex: "1 1 180px", fontFamily: f.nome ? `"${f.nome}", inherit` : undefined }}
              onChange={(e) => setFontes(fontes.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
            <input type="text" value={f.uso} placeholder="Onde usa (ex.: títulos)" aria-label="Onde usa a fonte" style={{ flex: "1 1 180px" }}
              onChange={(e) => setFontes(fontes.map((x, j) => (j === i ? { ...x, uso: e.target.value } : x)))} />
            <button type="button" className="link-loja" style={{ color: "var(--red)", fontSize: "var(--fs-apoio)" }} onClick={async () => { if ((await confirmar("Tirar esta fonte do kit?"))) setFontes(fontes.filter((_, j) => j !== i)); }}>Remover</button>
          </div>
        ))}
        <button type="button" className="btn s peq" onClick={() => setFontes([...fontes, { nome: "", uso: "" }])}>+ Adicionar fonte</button>
        {/* A letra das peças: a fonte da marca quando o arquivo dela pode ser usado em tela; sem isso, a mais parecida da lista. */}
        <label className="rotulo mt" style={{ display: "block" }}>Letra das peças no Montador (a mais parecida com a fonte da marca)</label>
        <select value={id.letra_apoio ?? "montserrat"} onChange={(e) => mudar({ letra_apoio: e.target.value as LetraApoio })}>
          {(Object.keys(LETRAS_APOIO) as LetraApoio[]).map((k) => <option key={k} value={k} style={{ fontFamily: LETRAS_APOIO[k].familia }}>{LETRAS_APOIO[k].nome}</option>)}
        </select>
      </div>
      {caixa("fonte", "Arquivos das fontes", tipo("fonte").ajuda, tipo("fonte").aceita)}

      {/* 4. Manual, fotos e outros arquivos */}
      {caixa("manual", "Manual da marca", tipo("manual").ajuda, tipo("manual").aceita)}
      {caixa("foto", "Fotos da marca e da loja", "A fachada, o salão, a equipe e os produtos. A primeira aparece na prévia das peças.", tipo("foto").aceita)}
      {caixa("outro", "Outros arquivos", tipo("outro").ajuda, tipo("outro").aceita)}

      <div className="card mb">
        <label className="rotulo" style={{ display: "block" }}>Observações do kit</label>
        <textarea rows={3} value={obs} placeholder="Ex.: a logo nunca vai sobre foto escura; o dourado só aparece em detalhes." onChange={(e) => setObs(e.target.value)} style={{ width: "100%" }} />
      </div>

      <div className="secao">Como as suas peças vão ficar</div>
      <Previa id={comCores} foto={foto} />

      <div className="linha mt mb" style={{ gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn p" onClick={salvarTudo}>Salvar a marca</button>
        {!semMontador && <Link className="btn s" href="/conteudo/montador">Ir para o Montador</Link>}
        {aviso && <span className="aviso ok" role="status">{aviso}</span>}
      </div>
    </div>
  );
}
