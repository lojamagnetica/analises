"use client";

// A fonte única da marca da loja (ver MinhaMarca).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { KitMarcaCompleto } from "@/components/KitMarcaCompleto";
import { Carregando, useDados } from "@/lib/hub";
import { buscarKitMarca, subirArquivoMarca, abrirArquivoMarca } from "@/lib/marca-kit";
import { FUNDO_PRODUTO } from "@/lib/foto-peca";
import { buscarKit, coresDaLogo, logoEmPng, PALETAS, salvarKit } from "@/lib/kit";
import { carregarFontes, desenhar, lerImagem, LETRAS_APOIO, type Dados, type Formato, type Identidade, type LetraApoio } from "@/lib/montador";

type Cores = Required<NonNullable<Identidade["cores"]>>;
const ROTULOS: [keyof Cores, string][] = [["fundo", "Fundo"], ["apoio", "Apoio"], ["destaque", "Destaque"], ["texto", "Texto"]];

/** Três artes de exemplo, desenhadas com o kit, para a loja ver como fica antes de salvar. */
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
    <div className="grade g3" style={{ gap: 10 }}>
      {refs.map((r, i) => <canvas key={i} ref={r} aria-label={`Arte de exemplo ${i + 1}`} style={{ width: "100%", borderRadius: 10, border: "1px solid var(--line)" }} />)}
    </div>
  );
}

/** Minha marca: a fonte única da identidade da loja (logo, cores, letra, foto da loja e o kit completo de arquivos).
 *  A mesma tela aparece na página Marca (Minha loja), no painel "Minha marca" do Montador e no Comece aqui: salvar em
 *  qualquer uma vale para o Hub inteiro. Nunca tem cadeado. compacto: só o essencial (painel e entrada). */
export function MinhaMarca({ portalId, loja, compacto = false, aoSalvar }: { portalId: string; loja: string; compacto?: boolean; aoSalvar?: (id: Identidade) => void }) {
  const { dados } = useDados(() => buscarKit(portalId), [portalId]);
  const { dados: arquivos, recarregar: recarregarArquivos } = useDados(() => buscarKitMarca(portalId), [portalId]);
  const [id, setId] = useState<Identidade | null>(null);
  const [foto, setFoto] = useState<HTMLImageElement | null>(null);
  const [sugeridas, setSugeridas] = useState<string[]>([]);
  const [aviso, setAviso] = useState("");
  const [subindoFoto, setSubindoFoto] = useState(false);
  useEffect(() => {
    if (dados === undefined) return;
    setId(dados?.identidade ?? { cores: PALETAS[1].cores, perfil: { nome: loja, arroba: "" } });
  }, [dados, loja]);
  const fotoLoja = arquivos?.arquivos.find((a) => a.tipo === "foto") ?? null;
  if (!id) return <Carregando />;
  const cores = { ...PALETAS[1].cores, ...(id.cores ?? {}) } as Cores;
  const mudar = (novo: Partial<Identidade>) => { setId({ ...id, ...novo }); setAviso(""); };

  return (
    <>

      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>1. A sua logo</h3>
        <p className="mudo" style={{ marginTop: 0 }}>De preferência em PNG com fundo transparente. Se a logo vier num fundo liso (ex.: um quadrado preto), o Hub tira o fundo sozinho.</p>
        <div className="linha" style={{ gap: 14 }}>
          {id.logo_img && <img src={id.logo_img} alt="Logo da loja" style={{ height: 70, background: cores.fundo, padding: 8, borderRadius: 10 }} />}
          <label className="btn s peq" style={{ cursor: "pointer" }}>
            {id.logo_img ? "Trocar a logo" : "Subir a logo"}
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Arquivo da logo" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              const png = await logoEmPng(f); mudar({ logo_img: png }); setSugeridas(await coresDaLogo(png));
            }} />
          </label>
          {id.logo_img && <button type="button" className="btn s peq" onClick={() => mudar({ logo_img: undefined })}>Remover</button>}
        </div>
      </div>

      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>2. As cores da marca</h3>
        <p className="mudo" style={{ marginTop: 0 }}>Escolha uma paleta pronta ou ajuste cor por cor.</p>
        <div className="chips mb">
          {PALETAS.map((p) => (
            <button key={p.nome} type="button" className="chip" onClick={() => mudar({ cores: p.cores })}>
              <span aria-hidden style={{ display: "inline-flex", marginRight: 6 }}>{Object.values(p.cores).map((c) => <i key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c, border: "1px solid #0002", marginLeft: -3 }} />)}</span>{p.nome}
            </button>
          ))}
        </div>
        {sugeridas.length > 0 && (
          <p className="ajuda" style={{ marginTop: 0 }}>Cores da sua logo: {sugeridas.map((c) => (
            <button key={c} type="button" title={`Usar ${c} como destaque`} onClick={() => mudar({ cores: { ...cores, destaque: c } })}
              style={{ width: 22, height: 22, borderRadius: 11, background: c, border: "1px solid #0003", marginRight: 6, verticalAlign: "middle", cursor: "pointer" }} />
          ))} toque para usar como destaque.</p>
        )}
        <div className="grade g4" style={{ gap: 10 }}>
          {ROTULOS.map(([k, r]) => (
            <label key={k} className="linha" style={{ gap: 8 }}>
              <input type="color" value={cores[k]} aria-label={`Cor de ${r.toLowerCase()}`} onChange={(e) => mudar({ cores: { ...cores, [k]: e.target.value } })} style={{ width: 44, height: 36, padding: 0, border: 0 }} />
              <span>{r}</span>
            </label>
          ))}
        </div>
        <label className="linha" style={{ gap: 8, marginTop: 12 }}>
          <input type="color" value={id.fundo_produto ?? FUNDO_PRODUTO} aria-label="Cor de fundo das fotos de produto" onChange={(e) => mudar({ fundo_produto: e.target.value.toUpperCase() })} style={{ width: 44, height: 36, padding: 0, border: 0 }} />
          <span>Fundo das fotos de produto <small className="mudo">(o Hub usa nas fotos das peças que trata)</small></span>
        </label>
      </div>

      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>3. Nome, @ do Instagram e a letra</h3>
        <div className="grade g3" style={{ gap: 10 }}>
          <div><label className="rotulo">Nome da loja</label><input type="text" value={id.perfil?.nome ?? ""} onChange={(e) => mudar({ perfil: { ...id.perfil, nome: e.target.value } })} /></div>
          <div><label className="rotulo">@ do Instagram</label><input type="text" value={id.perfil?.arroba ?? ""} placeholder="@sualoja" onChange={(e) => mudar({ perfil: { ...id.perfil, arroba: e.target.value } })} /></div>
          {/* Letra dos textos de apoio (os títulos seguem em Cormorant). */}
          <div><label className="rotulo">Letra dos textos</label>
            <select value={id.letra_apoio ?? "montserrat"} onChange={(e) => mudar({ letra_apoio: e.target.value as LetraApoio })}>
              {(Object.keys(LETRAS_APOIO) as LetraApoio[]).map((k) => <option key={k} value={k} style={{ fontFamily: LETRAS_APOIO[k].familia }}>{LETRAS_APOIO[k].nome}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>4. A foto da loja</h3>
        <p className="mudo" style={{ marginTop: 0 }}>Uma foto da fachada ou do salão. Fica na sua marca para a equipe usar nas peças, e aparece na prévia abaixo.</p>
        <div className="linha" style={{ gap: 12, flexWrap: "wrap" }}>
          {fotoLoja && <button type="button" className="btn s peq" onClick={() => abrirArquivoMarca(fotoLoja)}>Ver a foto salva</button>}
          <label className="btn s peq" style={{ cursor: "pointer" }}>
            {subindoFoto ? "Subindo…" : fotoLoja ? "Trocar a foto" : "Subir a foto da loja"}
            <input type="file" accept="image/*" hidden aria-label="Foto da loja" disabled={subindoFoto} onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              setSubindoFoto(true); setFoto(await lerImagem(f));
              try { await subirArquivoMarca(portalId, "foto", f, 0); recarregarArquivos(); } catch (er) { setAviso((er as Error).message); }
              setSubindoFoto(false);
            }} />
          </label>
        </div>
      </div>

      {!compacto && <><div className="secao">Como os seus carrosséis vão ficar</div>
      <Previa id={id} foto={foto} /></>}

      <div className="linha mt mb" style={{ gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn p" onClick={async () => {
          try { await salvarKit(portalId, null, id); setAviso("Marca salva. Vale para o Hub inteiro: Montador, campanhas e peças."); aoSalvar?.(id); }
          catch (e) { setAviso((e as Error).message); }
        }}>Salvar a marca</button>
        {!compacto && <Link className="btn s" href="/conteudo/montador">Ir para o Montador</Link>}
        {!id.logo_img && <span className="mudo">Sem logo, as peças saem com o nome da loja escrito.</span>}
        {aviso && <span className="aviso ok" role="status">{aviso}</span>}
      </div>

      {!compacto && <>
        <div className="secao">Kit de marca completo</div>
        <p className="mudo" style={{ marginTop: -4 }}>Todas as versões da logo, o manual, a paleta, as fontes e as fotos. Para você, a equipe e quem cria para a loja acharem na hora.</p>
        <KitMarcaCompleto portalId={portalId} />
      </>}
    </>
  );
}
