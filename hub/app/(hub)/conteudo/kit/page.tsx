"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { KitMarcaCompleto } from "@/components/KitMarcaCompleto";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal } from "@/lib/hub";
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

/** Kit da marca (Nossa marca): a logo do Montador, logo abaixo o kit completo (todas as logos, manual, paleta, fontes, fotos)
 *  e depois as cores, o nome e a letra dos carrosséis. */
export default function KitDaMarca() {
  const { portal } = usePortal();
  const { dados } = useDados(() => buscarKit(portal.id), [portal.id]);
  const [id, setId] = useState<Identidade | null>(null);
  const [foto, setFoto] = useState<HTMLImageElement | null>(null);
  const [sugeridas, setSugeridas] = useState<string[]>([]);
  const [aviso, setAviso] = useState("");
  const [kitId, setKitId] = useState<string | null>(null);
  useEffect(() => {
    if (dados === undefined) return;
    setKitId(dados?.id ?? null);
    setId(dados?.identidade ?? { cores: PALETAS[1].cores, perfil: { nome: portal.loja, arroba: "" } });
  }, [dados, portal.loja]);
  if (!id) return <Carregando />;
  const cores = { ...PALETAS[1].cores, ...(id.cores ?? {}) } as Cores;
  const mudar = (novo: Partial<Identidade>) => { setId({ ...id, ...novo }); setAviso(""); };

  return (
    <>
      <Titulo titulo="Kit da marca" sub="Tudo da sua marca num lugar só: a logo, as outras versões, as cores, as fontes, o manual e as fotos. Os carrosséis do Montador saem com a cara da sua marca." />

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

      <div className="secao">Kit de marca completo</div>
      <p className="mudo" style={{ marginTop: -4 }}>Todas as versões da logo, o manual, a paleta, as fontes e as fotos. Para você, a equipe e quem cria para a loja acharem na hora.</p>
      <KitMarcaCompleto portalId={portal.id} />

      <div className="secao">Cores e letra dos carrosséis</div>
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
        <h3 style={{ marginTop: 0 }}>4. Uma foto da loja para a prévia</h3>
        <p className="mudo" style={{ marginTop: 0 }}>No Montador você sobe as fotos de cada carrossel. Aqui é só para ver como fica.</p>
        <label className="btn s peq" style={{ cursor: "pointer" }}>
          {foto ? "Trocar a foto" : "Subir uma foto"}
          <input type="file" accept="image/*" hidden aria-label="Foto da prévia" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFoto(await lerImagem(f)); }} />
        </label>
      </div>

      <div className="secao">Como os seus carrosséis vão ficar</div>
      <Previa id={id} foto={foto} />

      <div className="linha mt" style={{ gap: 10 }}>
        <button type="button" className="btn p" disabled={!id.logo_img} title={id.logo_img ? undefined : "Suba a logo para salvar"} onClick={async () => {
          try { setKitId(await salvarKit(portal.id, kitId, id)); setAviso("Kit salvo. O Montador já está liberado com as suas cores e a sua logo."); }
          catch (e) { setAviso((e as Error).message); }
        }}>Salvar o kit</button>
        <Link className="btn s" href="/conteudo/montador">Ir para o Montador</Link>
        {!id.logo_img && <span className="mudo">Suba a logo para salvar o kit.</span>}
        {aviso && <span className="aviso ok" role="status">{aviso}</span>}
      </div>
    </>
  );
}
