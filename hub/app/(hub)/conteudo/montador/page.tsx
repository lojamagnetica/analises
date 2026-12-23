"use client";

import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copiar } from "@/components/Copiar";
import { ModeloEditor } from "@/components/ModeloEditor";
import { CamadasCanvas } from "@/components/CamadasCanvas";
import type { Edicao, ElementoCanvas } from "@/lib/camadas-canvas";
import { MinhaMarca } from "@/components/MinhaMarca";
import { PreviaModelo } from "@/components/PreviaModelo";
import { Icone } from "@/components/Icone";
import { vestirHtml } from "@/lib/avisos";
import { buscarKit } from "@/lib/kit";
import { segmentosDaLoja } from "@/lib/capa";
import { daPasta, nomeObjetivo, nomePasta, OBJETIVOS, pastasDaLoja, pastasDe, PASTAS, TODOS } from "@/lib/biblioteca";
import { apagarModelo, guardarHtml, htmlDoModelo, listarModelos, subirModelo, type Modelo } from "@/lib/modelos";
import { comoModelo, listarDesigns, type Design } from "@/lib/modelos-design";
import { Titulo } from "@/components/Titulo";
import { ehPack, PACK } from "@/lib/montador-pack";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { agendarPeca, postDoMontador } from "@/lib/montador-post";
import { MODELOS_DO_POST, diaCurto, modeloServeAoPost, postDoModelo } from "@/lib/montador-post-calculo";
import { OBJETIVOS as OBJETIVOS_POST, type Objetivo as ObjetivoPost } from "@/lib/instagram";
import { dia } from "@/lib/formato";
import {
  baixarCanvas, buscarDatas, buscarModelos, coresDaMarca, fotoDeExemplo, ordenarDatas, type ModeloData, papelNoPonto, PAPEIS, type Cores, type Papel, buscarMontador, listarNichos, carregarFontes, compartilharCanvas, desenhar, lerImagem,
  type Dados, type Formato, type Foto, type Identidade, type ModeloMes, type SlideModelo,
} from "@/lib/montador";

const FORMATOS: { id: Formato; rotulo: string }[] = [
  { id: "dupla", rotulo: "Separei pra você" },
  { id: "look", rotulo: "Look do encontro" },
  { id: "capa", rotulo: "Capa de carrossel" },
  { id: "story", rotulo: "Stories" },
  { id: "tweet", rotulo: "Frase da semana" },
  // O fundo de frase da Oliva para todas: logo no alto, frase grande em serifa e a logo bem clara ao fundo.
  { id: "citacao", rotulo: "Frase com a marca" },
  { id: "live", rotulo: "Live · convite" },
  { id: "celular", rotulo: "Moldura de celular" },
  { id: "ficha", rotulo: "Ficha do look" },
];
const fotoVazia = (altura = 10): Foto => ({ img: null, zoom: 100, altura });
// ex / ex2: a foto que está no slide ainda é a de exemplo do modelo (a loja precisa trocar pela dela).
type Slide = SlideModelo & { foto: Foto; foto2: Foto; n?: number; cores?: Cores; ex?: boolean; ex2?: boolean; letra?: number; edicao?: Edicao };
/** Põe as fotos de exemplo do modelo nos slides que ainda estão sem foto. */
async function comExemplos<T extends Slide>(lista: T[]): Promise<T[]> {
  const fotos = await Promise.all(lista.map((s) => Promise.all([fotoDeExemplo(s.exemplo), fotoDeExemplo(s.exemplo2)])));
  return lista.map((s, i) => {
    const [a, b] = fotos[i];
    return { ...s, ...(a && !s.foto.img ? { foto: { ...s.foto, img: a }, ex: true } : {}), ...(b && !s.foto2.img ? { foto2: { ...s.foto2, img: b }, ex2: true } : {}) };
  });
}
// Formatos em que o campo de baixo guarda itens separados por "|".
const COM_ITENS: Formato[] = ["quiz", "manchete", "comparar", "roteiro", "passos", "motivo"];
const DUAS_FOTOS: Formato[] = ["comparar", "tendencia", "ficha"];

function Ajuste({ foto, mudar }: { foto: Foto; mudar: (f: Foto) => void }) {
  return (
    <div style={{ display: "grid", gap: 4, margin: "6px 0 2px" }}>
      <label className="linha" style={{ gap: 8, fontSize: "var(--fs-apoio)", flexWrap: "nowrap" }}><span className="mudo" style={{ width: 46 }}>Zoom</span>
        <input type="range" min={100} max={220} value={foto.zoom} onChange={(e) => mudar({ ...foto, zoom: Number(e.target.value) })} style={{ flex: 1 }} /></label>
      <label className="linha" style={{ gap: 8, fontSize: "var(--fs-apoio)", flexWrap: "nowrap" }}><span className="mudo" style={{ width: 46 }}>Altura</span>
        <input type="range" min={0} max={100} value={foto.altura} onChange={(e) => mudar({ ...foto, altura: Number(e.target.value) })} style={{ flex: 1 }} /></label>
    </div>
  );
}

function Subir({ rotulo, foto, mudar, exemplo, dica }: { rotulo: string; foto: Foto; mudar: (f: Foto) => void; exemplo?: boolean; dica?: string }) {
  return (
    <>
      {dica && <p style={{ margin: "0 0 6px", fontSize: "var(--fs-apoio)" }}><b>Foto que combina:</b> {dica}</p>}
      <label className="card" style={{ display: "block", cursor: "pointer", textAlign: "center", padding: 12, borderStyle: foto.img ? "solid" : "dashed", background: foto.img ? "var(--accent-soft)" : "var(--soft)" }}>
        <input type="file" accept="image/*" style={{ display: "none" }} onChange={async (e) => { const f = e.target.files?.[0]; if (f) mudar({ ...foto, img: await lerImagem(f) }); e.target.value = ""; }} />
        {foto.img && exemplo ? `${rotulo} · está com a foto de exemplo, toque para subir a sua` : foto.img ? `✓ ${rotulo} · trocar` : `${rotulo} · toque para subir`}
      </label>
      {foto.img && <Ajuste foto={foto} mudar={mudar} />}
    </>
  );
}

// Miniatura de um slide do modelo, para ver o carrossel inteiro de uma vez.
function Miniatura({ slide, id, cta, fontes, tick, largura = 84 }: { slide: Slide; id: Identidade; cta: string; fontes: boolean; tick: number; largura?: number | string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) desenhar(ref.current, slide.tipo, { kic: slide.kic, tit: slide.tit, pre: slide.pre, cta, f1: slide.foto, f2: slide.foto2, n: slide.n, cores: slide.cores, letra: slide.letra, edicao: slide.edicao }, id);
  }, [slide, id, cta, fontes, tick]);
  return <canvas ref={ref} style={{ width: largura, height: "auto", display: "block", borderRadius: 4, boxShadow: "0 2px 6px rgba(20,18,16,.15)" }} />;
}

/** Miniatura de uma sugestão de frase, já desenhada com a marca da loja. */
function FraseSugerida({ id, frase, fontes }: { id: Identidade; frase: string; fontes: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (cv.current) desenhar(cv.current, "tweet", { kic: "", tit: frase, pre: id.perfil?.assinatura ?? "", cta: "", f1: fotoVazia(10), f2: fotoVazia(10) }, id); }, [id, frase, fontes]);
  return <canvas ref={cv} aria-label={`Sugestão: ${frase.replace(/[*|]/g, "")}`} style={{ width: "100%", height: "auto", borderRadius: 8, border: "1px solid var(--borda, #e5e0d8)" }} />;
}

/** O carrossel de uma data em miniatura, já com as fotos de exemplo e a marca da loja. */
function PreviaData({ m, id, fontes, tick }: { m: ModeloData; id: Identidade; fontes: boolean; tick: number }) {
  const [lista, setLista] = useState<Slide[]>(() => (m.slides ?? []).map((s) => ({ ...s, foto: fotoVazia(10), foto2: fotoVazia(10) })));
  useEffect(() => { let vivo = true; comExemplos(lista).then((l) => { if (vivo) setLista(l); }); return () => { vivo = false; }; }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ display: "flex", gap: 6, overflowX: "auto", padding: "2px 2px 6px" }}>
      {lista.map((s, i) => <Miniatura key={i} slide={s} id={id} cta={id.chamada ?? ""} fontes={fontes} tick={tick} largura={lista.length === 1 ? "100%" : 84} />)}
    </div>
  );
}

/** Datas comemorativas: modelos prontos por data (pelo menos 5 por data), com fotos de exemplo para a loja ver como fica. */
function DatasComemorativas({ datas, id, fontes, tick, usar, escolhido }: { datas: ModeloData[]; id: Identidade; fontes: boolean; tick: number; usar: (m: ModeloData) => void; escolhido?: string }) {
  const nomes = ordenarDatas([...new Set(datas.map((m) => m.data_comemorativa))]);
  const [data, setData] = useState(nomes[0] ?? "");
  if (!nomes.length) return null;
  const atual = nomes.includes(data) ? data : nomes[0];
  const lista = datas.filter((m) => m.data_comemorativa === atual);
  return (
    <div className="card mb">
      <div className="linha entre"><b>Datas comemorativas</b>{lista.some((m) => !m.liberado) && <span className="selo espera">Rascunho: só a equipe vê</span>}</div>
      <p className="mudo" style={{ margin: "4px 0 12px" }}>Escolha a data e o modelo que combina com a sua loja. As fotos são só de exemplo, para você ver como fica: no montador, troque cada uma pela foto da sua loja.</p>
      {nomes.length > 1 && <div className="chips mb">{nomes.map((n) => <button key={n} type="button" className={`chip${n === atual ? " escolhido" : ""}`} onClick={() => setData(n)}>{n}</button>)}</div>}
      <div className="grade g3">
        {lista.map((m) => (
          <div key={m.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 6, borderColor: escolhido === m.id ? "var(--accent)" : undefined }}>
            <small style={{ color: "var(--accent)", fontWeight: 700, letterSpacing: ".06em" }}>MODELO {m.ordem}{m.liberado ? "" : " · RASCUNHO"}</small>
            <b>{m.nome}</b>
            <PreviaData m={m} id={id} fontes={fontes} tick={tick} />
            {m.descricao && <p style={{ margin: 0, fontSize: "var(--fs-texto-p)" }}>{m.descricao}</p>}
            {m.referencia_url && (
              <small className="mudo">Referência: <a href={m.referencia_url} target="_blank" rel="noopener noreferrer">{m.referencia_perfil ?? "post"}</a>
                {m.curtidas ? ` · ${m.curtidas.toLocaleString("pt-BR")} curtidas` : ""}{m.comentarios ? ` · ${m.comentarios.toLocaleString("pt-BR")} comentários` : ""}</small>
            )}
            <button type="button" className="btn p peq" style={{ marginTop: "auto" }} onClick={() => usar(m)}>Usar no montador</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Montar({ id, modelos, datas }: { id: Identidade; modelos: ModeloMes[]; datas: ModeloData[] }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [fontes, setFontes] = useState(false);
  // a imagem do canto (símbolo da campanha) chega depois: desenha de novo quando carregar
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((t) => t + 1); window.addEventListener("montador-imagem", f); return () => window.removeEventListener("montador-imagem", f); }, []);
  const [formato, setFormato] = useState<Formato>("dupla");
  const [modelo, setModelo] = useState<ModeloMes | null>(null);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [atual, setAtual] = useState(0);
  const [f1, setF1] = useState<Foto>(fotoVazia(10));
  const [f2, setF2] = useState<Foto>(fotoVazia(50));
  const semanas = id.semanas ?? [];
  const [tit, setTit] = useState(semanas[0]?.titulo ?? id.frase ?? "");
  const [kic, setKic] = useState(id.linha_de_cima?.dupla ?? "");
  const [pre, setPre] = useState(id.precos_exemplo ?? "");
  const [cta, setCta] = useState(id.chamada ?? "");
  // Cor trocada pela loja numa área do slide (toque na imagem): fundo, quadros, detalhes ou texto, só com as cores da marca.
  const [coresLivre, setCoresLivre] = useState<Cores>({});
  const [letraLivre, setLetraLivre] = useState(1);
  // Elementos mexidos pela loja (mover, tamanho, camada, fora do card): só neste slide.
  const [edicaoLivre, setEdicaoLivre] = useState<Edicao>({});
  const elementos = useRef<ElementoCanvas[]>([]);
  const [papel, setPapel] = useState<Papel | null>(null);
  const paleta = coresDaMarca(id);

  useEffect(() => { carregarFontes().then(() => setFontes(true)); }, []);

  const slide = modelo ? slides[atual] : null;
  const formatoAtual: Formato = slide ? slide.tipo : formato;
  const dados: Dados = slide
    ? { kic: slide.kic, tit: slide.tit, pre: slide.pre, cta, f1: slide.foto, f2: slide.foto2, n: slide.n, cores: slide.cores, letra: slide.letra, edicao: slide.edicao }
    : { kic, tit, pre, cta, f1, f2, cores: coresLivre, letra: letraLivre, edicao: edicaoLivre };
  // Letra maior ou menor no slide aberto (texto longo cabe sem travar).
  const letra = dados.letra ?? 1;
  const mudarLetra = (n: number) => { const l = Math.min(1.8, Math.max(0.5, +n.toFixed(2))); if (slide) setSlides(slides.map((s, i) => (i === atual ? { ...s, letra: l } : s))); else setLetraLivre(l); };
  const tocar = (x: number, y: number) => { if (cv.current) setPapel(papelNoPonto(cv.current, x, y, id, dados.cores)); };
  const mudarEdicao = (e: Edicao) => { if (slide) setSlides((l) => l.map((s, i) => (i === atual ? { ...s, edicao: e } : s))); else setEdicaoLivre(e); };
  const mudarCor = (cor: string | null, todos = false) => {
    if (!papel) return;
    const troca = (c?: Cores) => { const n = { ...(c ?? {}) }; if (cor) n[papel] = cor; else delete n[papel]; return n; };
    if (modelo) setSlides(slides.map((s, i) => (todos || i === atual ? { ...s, cores: troca(todos ? slide?.cores : s.cores) } : s)));
    else setCoresLivre(troca(coresLivre));
  };

  useEffect(() => { if (cv.current) elementos.current = desenhar(cv.current, formatoAtual, dados, id); });

  // o modelo aberto por último: as fotos de exemplo que chegam depois só entram se ele ainda estiver aberto
  const aberto = useRef("");
  const usarModelo = (m: ModeloMes) => {
    // fichas do look numeradas na ordem; a enquete mostra um número para cada ficha
    const fichas = (m.slides ?? []).filter((s) => s.tipo === "ficha").length;
    let k = 0;
    const lista: Slide[] = (m.slides ?? []).map((s) => ({ ...s, foto: fotoVazia(10), foto2: fotoVazia(10), n: s.tipo === "ficha" ? ++k : s.tipo === "enquete" ? fichas || 3 : undefined }));
    setModelo(m); setSlides(lista); aberto.current = m.id;
    setAtual(Math.max(0, lista.findIndex((s) => s.tipo !== "capa")));
    document.getElementById("montar")?.scrollIntoView({ behavior: "smooth" });
    if (lista.some((s) => s.exemplo || s.exemplo2)) comExemplos(lista).then((l) => {
      if (aberto.current !== m.id) return;
      // mantém o que a loja já mudou; só põe o exemplo onde ainda não tem foto
      setSlides((agora) => agora.map((s, i) => {
        const e = l[i];
        if (!e || e.exemplo !== s.exemplo) return s;
        return { ...s, ...(e.ex && !s.foto.img ? { foto: { ...s.foto, img: e.foto.img }, ex: true } : {}), ...(e.ex2 && !s.foto2.img ? { foto2: { ...s.foto2, img: e.foto2.img }, ex2: true } : {}) };
      }));
    });
  };
  const usarData = (d: ModeloData) => usarModelo({
    id: d.id, mes: "", segmento: d.data_comemorativa, ordem: d.ordem, nome: `${d.data_comemorativa} · ${d.nome}`, descricao: d.descricao,
    referencia_url: d.referencia_url, referencia_perfil: d.referencia_perfil, referencia_data: null, curtidas: d.curtidas, comentarios: d.comentarios, slides: d.slides, liberado: d.liberado,
  });
  const temExemplo = !!modelo && slides.some((s) => s.ex || s.ex2);
  // Carrossel montado pela loja: a partir de qualquer formato, "Próximo slide" acrescenta uma página
  // (mesmo formato, textos copiados, fotos em branco). As fichas do look seguem numeradas 1, 2, 3…
  const numerar = (l: Slide[]) => { let k = 0; return l.map((s) => ({ ...s, n: s.tipo === "ficha" ? ++k : s.n })); };
  const proximoSlide = () => {
    const base: Slide = slide ?? { tipo: formato, kic, tit, pre, foto: f1, foto2: f2, cores: coresLivre, edicao: edicaoLivre };
    const novo: Slide = { ...base, foto: fotoVazia(10), foto2: fotoVazia(10), ex: false, ex2: false, edicao: undefined };
    const lista = numerar(modelo ? [...slides.slice(0, atual + 1), novo, ...slides.slice(atual + 1)] : [base, novo]);
    if (!modelo) setModelo({ id: "livre", mes: "", segmento: "", ordem: 0, nome: "Seu carrossel", descricao: null, referencia_url: null, referencia_perfil: null, referencia_data: null, curtidas: null, comentarios: null, slides: [], liberado: true });
    setSlides(lista); setAtual(modelo ? atual + 1 : 1); setPapel(null);
  };
  const tirarSlide = async () => {
    if (slides.length < 2 || !(await confirmar(`Tirar o slide ${atual + 1} do carrossel?`))) return;
    setSlides(numerar(slides.filter((_, i) => i !== atual))); setAtual(Math.max(0, atual - 1));
  };
  const mudarSlide = (n: Partial<Slide>) => setSlides(slides.map((s, i) => (i === atual ? { ...s, ...n } : s)));
  const escolherFormato = (f: Formato) => {
    setModelo(null); setFormato(f); setEdicaoLivre({});
    setKic(f === "dupla" ? id.linha_de_cima?.dupla ?? "" : f === "capa" ? id.linha_de_cima?.capa ?? id.linha_de_cima?.outros ?? "" : id.linha_de_cima?.outros ?? "");
    if (f === "citacao") { setKic(""); setTit(id.frases_sugeridas?.[0] ?? "Que a fé seja | *sempre maior* | que o medo."); setPre(""); return; }
    if (f === "tweet") { setKic(""); setTit(id.frase_estilo === "citacao" ? "Que a fé seja | *sempre maior* | que o medo." : "*Comece com a parte forte.* E termine a frase aqui."); setPre(id.perfil?.assinatura ?? ""); return; }
    if (f === "live") { setKic("Live · quarta · à noite"); setTit("O tema da live de hoje"); setPre("O que você vai mostrar, ao vivo."); return; }
    if (f === "ficha") { setKic("Nome da loja · marca da peça"); setTit("Detalhe 1 | Detalhe 2"); setPre("Conte o que a peça tem de especial. | Diga como ela valoriza quem veste."); return; }
    if (f === "celular") { setKic("Uma das peças da live"); setTit("Preço só na live"); setPre("Peça única. Quem pedir primeiro na live, leva."); return; }
    if (f === "capa") { setTit(id.frase ?? tit); setPre(id.rodape ?? ""); } else if (pre === id.rodape) setPre(id.precos_exemplo ?? "");
  };
  const nome = () => `montador-${modelo ? `slide-${atual + 1}` : formato}.png`;
  const baixarTodos = async () => {
    if (!cv.current || !modelo) return;
    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      desenhar(cv.current, s.tipo, { kic: s.kic, tit: s.tit, pre: s.pre, cta, f1: s.foto, f2: s.foto2, n: s.n, cores: s.cores, letra: s.letra, edicao: s.edicao }, id);
      await baixarCanvas(cv.current, `montador-slide-${i + 1}.png`);
      await new Promise((r) => setTimeout(r, 400));
    }
    desenhar(cv.current, formatoAtual, dados, id);
  };

  const usarFrase = (f: string) => {
    setModelo(null); setFormato("tweet"); setEdicaoLivre({}); setKic(""); setTit(f); setPre(id.perfil?.assinatura ?? "");
    document.getElementById("montar")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      {(id.frases_sugeridas ?? []).length > 0 && (
        <div className="card mb">
          <b>Sugestões de frase</b>
          <p className="mudo" style={{ margin: "4px 0 12px" }}>Frases prontas com a sua marca. Toque em &quot;Usar esta frase&quot; para abrir no montador, trocar o que quiser e baixar.</p>
          <div className="grade g3">
            {(id.frases_sugeridas ?? []).map((f) => (
              <div key={f} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <FraseSugerida id={id} frase={f} fontes={fontes} />
                <button type="button" className="btn s peq" onClick={() => usarFrase(f)}>Usar esta frase</button>
              </div>
            ))}
          </div>
        </div>
      )}
      {modelos.length > 0 && (
        <div className="card mb">
          <div className="linha entre"><b>Modelos do mês · {[...new Set(modelos.map((m) => m.segmento))].join(" · ")}</b>{modelos.some((m) => !m.liberado) && <span className="selo espera">Rascunho: só a equipe vê</span>}</div>
          <p className="mudo" style={{ margin: "4px 0 12px" }}>Os formatos de carrossel que mais performaram nos últimos 30 dias. Toque em &quot;Usar no montador&quot; para abrir já no formato.</p>
          <div className="grade g3">
            {modelos.map((m) => (
              <div key={m.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 6, borderColor: modelo?.id === m.id ? "var(--accent)" : undefined }}>
                <small style={{ color: "var(--accent)", fontWeight: 700, letterSpacing: ".06em" }}>MODELO {m.ordem}</small>
                <b>{m.nome}</b>
                {m.descricao && <p style={{ margin: 0, fontSize: "var(--fs-texto-p)" }}>{m.descricao}</p>}
                {m.referencia_url && (
                  <small className="mudo">Referência: <a href={m.referencia_url} target="_blank" rel="noopener noreferrer">{m.referencia_perfil ?? "post"}{m.referencia_data ? ` · ${dia(m.referencia_data)}` : ""}</a>
                    {m.curtidas ? ` · ${m.curtidas.toLocaleString("pt-BR")} curtidas` : ""}{m.comentarios ? ` · ${m.comentarios} comentários` : ""}</small>
                )}
                <ol style={{ margin: "2px 0 6px", paddingLeft: 18, fontSize: "var(--fs-apoio)" }}>{(m.slides ?? []).map((s, i) => <li key={i}>{s.dica ?? s.tit}</li>)}</ol>
                <button type="button" className="btn p peq" style={{ marginTop: "auto" }} onClick={() => usarModelo(m)}>Usar no montador</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <DatasComemorativas datas={datas} id={id} fontes={fontes} tick={tick} usar={usarData} escolhido={modelo?.id} />

      <div id="montar" className="card mb">
        <div className="linha entre"><b>Montar</b><span className="selo andamento">{modelo ? `Carrossel · ${modelo.nome}` : FORMATOS.find((f) => f.id === formato)?.rotulo}</span></div>
        <div className="grade g2 mt montar-grade" style={{ alignItems: "start" }}>
          <div>
            <small className="mudo">Formato</small>
            <div className="chips" style={{ margin: "6px 0 12px" }}>
              {FORMATOS.map((f) => (
                <button key={f.id} type="button" className={`chip ${!modelo && formato === f.id ? "escolhido" : ""}`} onClick={() => escolherFormato(f.id)}>{f.rotulo}</button>
              ))}
            </div>

            <small className="mudo">Fotos</small>
            <div style={{ margin: "6px 0 12px" }}>
              {slide && ehPack(slide.tipo) ? (
                PACK[slide.tipo].fotos === 0 ? <small className="mudo">Este slide não usa foto.</small> : <>
                  <Subir rotulo={PACK[slide.tipo].fotos === 2 ? "Foto 1" : `Foto do slide ${atual + 1}`} foto={slide.foto} exemplo={slide.ex} mudar={(f) => mudarSlide({ foto: f, ex: f.img === slide.foto.img ? slide.ex : false })} />
                  {PACK[slide.tipo].fotos === 2 && <div style={{ marginTop: 8 }}><Subir rotulo="Foto 2" foto={slide.foto2} exemplo={slide.ex2} mudar={(f) => mudarSlide({ foto2: f, ex2: f.img === slide.foto2.img ? slide.ex2 : false })} /></div>}
                </>
              ) : slide ? (
                <>
                  <Subir rotulo={slide.tipo === "ficha" ? `Foto do look no corpo · slide ${atual + 1} (os 3 detalhes saem dela)` : DUAS_FOTOS.includes(slide.tipo) ? "Foto da esquerda" : slide.tipo === "celular" ? `Foto da peça · slide ${atual + 1} (vai na tela do celular)` : slide.tipo === "live" || slide.tipo === "motivo" ? `Slide ${atual + 1} não usa foto` : `Foto do slide ${atual + 1}`} dica={slide.dica} foto={slide.foto} exemplo={slide.ex} mudar={(f) => mudarSlide({ foto: f, ex: f.img === slide.foto.img ? slide.ex : false })} />
                  {DUAS_FOTOS.includes(slide.tipo) && <div style={{ marginTop: 8 }}><Subir rotulo={slide.tipo === "ficha" ? "Foto da peça sozinha (de preferência em fundo branco)" : "Foto da direita"} foto={slide.foto2} exemplo={slide.ex2} mudar={(f) => mudarSlide({ foto2: f, ex2: f.img === slide.foto2.img ? slide.ex2 : false })} /></div>}
                </>
              ) : (
                <>
                  <Subir rotulo={formato === "capa" ? "Foto da capa" : formato === "celular" ? "Foto da peça (vai na tela do celular)" : formato === "live" ? "Este formato não usa foto" : "Foto 1 · o look no corpo"} foto={f1} mudar={setF1} />
                  {(formato === "dupla" || formato === "ficha") && <div style={{ marginTop: 8 }}><Subir rotulo={formato === "ficha" ? "Foto 2 · a peça sozinha (de preferência em fundo branco)" : "Foto 2 · a peça"} foto={f2} mudar={setF2} /></div>}
                </>
              )}
            </div>

            <small className="mudo">Textos</small>
            {semanas.length > 0 && (
              <select className="mt" style={{ width: "100%" }} defaultValue="" onChange={(e) => { if (!e.target.value) return; if (slide) mudarSlide({ tit: e.target.value }); else setTit(e.target.value); }}>
                <option value="">Escolher a semana…</option>
                {semanas.map((s) => <option key={s.rotulo} value={s.titulo}>{s.rotulo}</option>)}
                {id.frase && <option value={id.frase}>Frase da campanha</option>}
              </select>
            )}
            {slide && ehPack(slide.tipo) ? (
              <>
                <label className="rotulo">{PACK[slide.tipo].tit}</label><input type="text" value={slide.tit} onChange={(e) => mudarSlide({ tit: e.target.value })} />
                {PACK[slide.tipo].kic && <><label className="rotulo">{PACK[slide.tipo].kic}</label><input type="text" value={slide.kic} onChange={(e) => mudarSlide({ kic: e.target.value })} /></>}
                {PACK[slide.tipo].pre && <><label className="rotulo">{PACK[slide.tipo].pre}</label><input type="text" value={slide.pre} onChange={(e) => mudarSlide({ pre: e.target.value })} /></>}
              </>
            ) : (<>
            <label className="rotulo">{formatoAtual === "ficha" ? "Nomes dos detalhes (até 2, separe com | )" : formatoAtual === "enquete" ? "Pergunta grande" : formatoAtual === "tweet" || formatoAtual === "citacao" ? (id.frase_estilo === "citacao" || formatoAtual === "citacao" ? "Frase (o que estiver entre *asteriscos* sai em itálico; | quebra a linha)" : "Frase (o que estiver entre *asteriscos* sai em negrito)") : formatoAtual === "celular" ? "Etiqueta na tela do celular" : "Título"}</label><input type="text" value={slide ? slide.tit : tit} onChange={(e) => (slide ? mudarSlide({ tit: e.target.value }) : setTit(e.target.value))} />
            <label className="rotulo">{formatoAtual === "tweet" ? "Nome · @perfil (em branco usa o da loja)" : formatoAtual === "celular" ? "Frase em cima do celular" : formatoAtual === "live" || formatoAtual === "motivo" ? "Linha ao vivo (dia e horário)" : "Linha de cima"}</label><input type="text" value={slide ? slide.kic : kic} onChange={(e) => (slide ? mudarSlide({ kic: e.target.value }) : setKic(e.target.value))} />
            <label className="rotulo">{formatoAtual === "ficha" ? "Texto da peça (2 parágrafos, separe com | )" : formatoAtual === "abertura" ? "Frase embaixo" : formatoAtual === "enquete" ? "Pergunta de apoio (o que estiver entre *asteriscos* sai em negrito)" : formatoAtual === "capa" ? "Rodapé" : formatoAtual === "motivo" ? "Itens (separe com | ; a chamada final começa com →)" : COM_ITENS.includes(formatoAtual) ? "Itens (separe com | )" : formatoAtual === "celular" ? "Recado embaixo do celular" : formatoAtual === "live" ? "Texto de apoio" : "Peças e preços"}</label><input type="text" value={slide ? slide.pre : pre} onChange={(e) => (slide ? mudarSlide({ pre: e.target.value }) : setPre(e.target.value))} />
            </>)}
            {formatoAtual === "story" && <><label className="rotulo">Chamada</label><input type="text" value={cta} onChange={(e) => setCta(e.target.value)} /></>}
            {id.aviso && <div className="ajuda mt">{id.aviso}</div>}
          </div>

          <div style={{ background: "var(--soft)", borderRadius: 14, padding: 16, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            {modelo && (
              <div style={{ width: "100%" }}>
                <small className="mudo">Os slides do carrossel · toque em um para montar</small>
                <div style={{ display: "flex", gap: 8, overflowX: "auto", padding: "6px 2px 4px" }}>
                  {slides.map((s, i) => (
                    <button key={i} type="button" aria-label={`Slide ${i + 1}`} onClick={() => setAtual(i)}
                      style={{ flex: "0 0 auto", padding: 0, border: `2px solid ${i === atual ? "var(--accent)" : "transparent"}`, borderRadius: 6, background: "none", cursor: "pointer", position: "relative" }}>
                      <Miniatura slide={s} id={id} cta={cta} fontes={fontes} tick={tick} />
                      <span style={{ position: "absolute", top: 3, left: 5, fontSize: "var(--fs-legenda)", fontWeight: 700, color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,.6)" }}>{i + 1}{s.foto.img && !s.ex ? " ✓" : ""}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {!fontes && <small className="mudo">Carregando as letras…</small>}
            {temExemplo && <div className="aviso" style={{ width: "100%", maxWidth: 420, margin: 0 }}>Este modelo veio com fotos de exemplo, só para você ver como fica. Troque cada uma pela foto da sua loja antes de postar.</div>}
            <CamadasCanvas canvas={cv} els={elementos} edicao={dados.edicao} mudar={mudarEdicao} aoTocar={paleta.length ? tocar : undefined}>
              <canvas ref={cv} aria-label="Imagem montada" width={1080} height={1350} style={{ width: "100%", height: "auto", display: "block", boxShadow: "0 10px 28px rgba(20,18,16,.16)", borderRadius: 2 }} />
            </CamadasCanvas>
            {paleta.length > 0 && (papel ? (
              <div className="card" style={{ width: "100%", maxWidth: 420, padding: 12 }}>
                <div className="linha entre"><b style={{ fontSize: "var(--fs-texto-p)" }}>Cor {PAPEIS[papel]}</b><button type="button" className="link-loja" onClick={() => setPapel(null)}>fechar</button></div>
                <div className="linha" style={{ gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
                  {paleta.map((cor) => (
                    <button key={cor} type="button" aria-label={`Usar a cor ${cor}`} onClick={() => mudarCor(cor)}
                      style={{ width: 34, height: 34, borderRadius: "50%", background: cor, cursor: "pointer", border: (dados.cores?.[papel] ?? id.cores?.[papel])?.toUpperCase() === cor ? "3px solid var(--accent)" : "1px solid #d9d2c7" }} />
                  ))}
                </div>
                <div className="linha" style={{ gap: 12, flexWrap: "wrap" }}>
                  {dados.cores?.[papel] && <button type="button" className="link-loja" onClick={() => mudarCor(null)}>Voltar à cor do kit</button>}
                  {modelo && dados.cores?.[papel] && <button type="button" className="link-loja" onClick={() => mudarCor(dados.cores?.[papel] ?? null, true)}>Usar esta cor em todos os slides</button>}
                </div>
              </div>
            ) : <small className="mudo">Toque numa área da imagem (fundo, texto ou detalhe) para trocar por outra cor da sua marca.</small>)}
            <div className="livres" style={{ justifyContent: "center" }}>
              <span className="livre-par"><small>Letra do slide</small>
                <button type="button" aria-label="Letra menor" onClick={() => mudarLetra(letra - 0.06)}>A−</button>
                <button type="button" aria-label="Letra maior" onClick={() => mudarLetra(letra + 0.06)}>A+</button></span>
              {letra !== 1 && <button type="button" className="livre-volta" onClick={() => mudarLetra(1)}>Letra do modelo</button>}
            </div>
            <div className="linha" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
              <button type="button" className="btn p" onClick={() => cv.current && baixarCanvas(cv.current, nome())}>Baixar imagem</button>
              {modelo && <button type="button" className="btn s" onClick={baixarTodos}>Baixar todos os slides</button>}
              <button type="button" className="btn s" onClick={proximoSlide}>+ Próximo slide</button>
              {modelo && slides.length > 1 && <button type="button" className="link-loja" onClick={tirarSlide}>Tirar este slide</button>}
              <button type="button" className="btn s" onClick={() => cv.current && compartilharCanvas(cv.current, nome())}>Compartilhar</button>
            </div>
          </div>
        </div>
      </div>

      {(id.fotos?.length || id.prompts?.length) ? (
        <div className="card mb">
          <b>Como fazer</b>
          {id.fotos && id.fotos.length > 0 && (
            <details className="mt" open><summary>As fotos que você tira</summary><ol style={{ paddingLeft: 18 }}>{id.fotos.map((f) => <li key={f}>{f}</li>)}</ol></details>
          )}
          {(id.prompts ?? []).map((p) => (
            <details key={p.nome} className="mt"><summary>{p.nome}</summary>
              <div className="linha entre mt"><small className="mudo">Cole no Gemini junto com as fotos</small><Copiar texto={p.texto} rotulo="Copiar prompt" /></div>
              <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "var(--fs-texto-p)", background: "var(--soft)", padding: 12, borderRadius: 12 }}>{p.texto}</pre>
            </details>
          ))}
          {id.cenarios && <p className="mudo mt" style={{ fontSize: "var(--fs-apoio)" }}><b>Cenários da semana:</b> {id.cenarios}</p>}
        </div>
      ) : null}
    </>
  );
}

/** Modelos da campanha: os cards de série (lives, convites) prontos para trocar o texto e baixar. */
function ModelosDaCampanha({ portalId, equipe }: { portalId: string; equipe: boolean }) {
  const [lista, setLista] = useState<Modelo[] | null>(null);
  const [aberto, setAberto] = useState<Modelo | null>(null);
  const [msg, setMsg] = useState("");
  const carregar = () => listarModelos(portalId).then(setLista).catch((e) => setMsg((e as Error).message));
  useEffect(() => { carregar(); }, [portalId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lista || (!lista.length && !equipe)) return null;
  const grupos = Array.from(new Set(lista.map((m) => m.grupo || "Modelos")));
  const subir = async (f?: File) => {
    if (!f) return; setMsg("Subindo o modelo…");
    try { await subirModelo(portalId, f); setMsg(""); carregar(); } catch (e) { setMsg((e as Error).message); }
  };
  const apagar = async (m: Modelo) => {
    if (!(await confirmar(`Excluir o modelo "${m.nome}"? Os cards que já estão nos posts continuam lá, mas não dá mais para editar.`))) return;
    try { await apagarModelo(m); if (aberto?.id === m.id) setAberto(null); carregar(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="card mb">
      <h2 style={{ margin: 0 }}>Modelos da campanha</h2>
      <p className="mudo" style={{ fontSize: "var(--fs-texto-p)", margin: "4px 0 10px" }}>Os cards da sua série, prontos: escolha um, troque o texto (e a foto, quando tiver) e baixe. As cores, a logo e as letras ficam as da campanha.</p>
      {msg && <div className="aviso">{msg}</div>}
      {grupos.map((g) => (
        <div key={g} className="mt">
          <small className="mudo" style={{ letterSpacing: ".08em", textTransform: "uppercase" }}>{g}</small>
          <div className="chips mt">
            {lista.filter((m) => (m.grupo || "Modelos") === g).map((m) => (
              <span key={m.id} className="linha" style={{ gap: 4 }}>
                <button type="button" className={`chip${aberto?.id === m.id ? " escolhido" : ""}`} onClick={() => setAberto(aberto?.id === m.id ? null : m)}>{m.nome}</button>
                {equipe && <button type="button" className="link-loja" style={{ fontSize: "var(--fs-legenda)" }} onClick={() => apagar(m)} aria-label={`Excluir ${m.nome}`}>excluir</button>}
              </span>
            ))}
          </div>
        </div>
      ))}
      {aberto && <div className="mt"><ModeloEditor key={aberto.id} modelo={aberto} aoFechar={() => setAberto(null)} /></div>}
      {equipe && (
        <label className="btn s peq mt" style={{ display: "inline-block", cursor: "pointer" }}>
          Subir modelo (.html)
          <input type="file" accept=".html,text/html" hidden onChange={(e) => { subir(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}


/** Mostra o filho só quando entra na tela (as capas montadas pesam). */
function QuandoVisivel({ children, altura }: { children: React.ReactNode; altura: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ver, setVer] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ob = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setVer(true); ob.disconnect(); } }, { rootMargin: "200px" });
    ob.observe(el); return () => ob.disconnect();
  }, []);
  return <div ref={ref} style={{ minHeight: ver ? undefined : altura }}>{ver ? children : null}</div>;
}

/** Biblioteca de modelos: pastas por segmento, escolha pelo objetivo e pela capa (o design original montado, já vestido
 *  com a marca da loja). O modelo abre no editor com a logo, as cores e a letra da Marca. */
type PostAberto = NonNullable<Awaited<ReturnType<typeof postDoMontador>>>;

// Loja com mais de um segmento: a biblioteca abre em "Os seus segmentos" (os modelos de todos eles juntos).
const DA_LOJA = "da-loja";
function Biblioteca({ pastasLoja, equipe, kit, portalId, loja, post }: { pastasLoja: string[]; equipe: boolean; kit: Identidade | null; portalId: string; loja: string; post: PostAberto | null }) {
  const [lista, setLista] = useState<Design[] | null>(null);
  const [pasta, setPasta] = useState(pastasLoja.length > 1 ? DA_LOJA : pastasLoja[0]);
  const [objetivo, setObjetivo] = useState("");
  const [aberto, setAberto] = useState<Design | null>(null);
  const [erro, setErro] = useState("");
  // Aberto de um post do Conteúdo da semana: a biblioteca já vem filtrada pelo objetivo do post.
  const [doPost, setDoPost] = useState(!!post);
  // Data = agendamento: com a data, a peça entra no Conteúdo da semana como Programado.
  const [agenda, setAgenda] = useState({ data: post?.data ?? "", hora: post?.hora ?? "", objetivo: (post?.objetivo ?? "") as ObjetivoPost | "" });
  const [feito, setFeito] = useState<{ id: string; data: string } | null>(null);
  useEffect(() => { listarDesigns(!equipe).then((l) => setLista(l.filter((d) => !d.categoria && (d.situacao ?? "aprovado") === "aprovado"))).catch((e) => { setErro((e as Error).message); setLista([]); }); }, [equipe]);
  const chave = kit ? "kit" : "hub";
  const abrir = async (d: Design) => {
    setErro("");
    try {
      const m = comoModelo(d);
      guardarHtml(`bib:${d.id}:${chave}`, vestirHtml(await htmlDoModelo(m), kit));
      setAberto(d);
      setTimeout(() => document.getElementById("biblioteca-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) { setErro((e as Error).message); }
  };
  if (!lista) return <div className="card mb mudo">Carregando a biblioteca de modelos…</div>;
  // As pastas dos segmentos da loja vêm primeiro (mesmo vazias); depois as outras que têm modelos.
  const outras = PASTAS.filter((p) => !pastasLoja.includes(p.id) && lista.some((d) => pastasDe(d).includes(p.id))).map((p) => p.id);
  const pastas = [...(pastasLoja.length > 1 ? [DA_LOJA] : []), ...pastasLoja, ...outras];
  const daMinha = pasta === DA_LOJA ? lista.filter((d) => pastasLoja.some((p) => daPasta([d], p).length)) : daPasta(lista, pasta);
  const filtrada = daMinha.filter((d) => (doPost && post ? modeloServeAoPost(post.objetivo, d.objetivo) : !objetivo || d.objetivo === objetivo));
  const objetivoDaPeca = (agenda.objetivo || postDoModelo(aberto?.objetivo)) as ObjetivoPost;
  const salvarComData = async (png: Blob, valores: Record<string, string>) => {
    if (!aberto) return;
    setFeito(null);
    const id = await agendarPeca({
      portalId, loja, postId: post?.id ?? null, data: agenda.data, hora: agenda.hora, objetivo: post?.objetivo ?? objetivoDaPeca,
      nomeModelo: aberto.nome, modeloId: aberto.id, formato: aberto.altura > aberto.largura * 1.5 ? "Stories" : "Post", png, valores,
    });
    setFeito({ id, data: agenda.data });
  };
  return (
    <section className="card mb biblioteca">
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <div><h2 style={{ margin: 0 }}>Biblioteca de modelos</h2>
          <p className="mudo" style={{ margin: "4px 0 0" }}>Escolha pelo objetivo do post. Cada capa é o design original, já com a sua marca.</p></div>
      </div>
      <div className="pastas mt" role="tablist" aria-label="Pasta do segmento">
        {pastas.map((p) => <button key={p} type="button" role="tab" aria-selected={pasta === p} className={`pasta${pasta === p ? " ativa" : ""}`} onClick={() => { setPasta(p); setAberto(null); }}><Icone nome="folder" /> {p === DA_LOJA ? "Os seus segmentos" : nomePasta(p)}</button>)}
      </div>
      {post && (
        <div className="chips mt">
          <button type="button" className={`chip${doPost ? " escolhido" : ""}`} onClick={() => setDoPost(!doPost)}>
            Do post: {post.objetivo} ({MODELOS_DO_POST[post.objetivo].map(nomeObjetivo).join(" e ")})
          </button>
        </div>
      )}
      {!(doPost && post) && <div className="chips mt">
        <button type="button" className={`chip${!objetivo ? " escolhido" : ""}`} onClick={() => setObjetivo("")}>Todos os objetivos · {daMinha.length}</button>
        {OBJETIVOS.map((o) => { const n = daMinha.filter((d) => d.objetivo === o.id).length; return n ? <button key={o.id} type="button" title={o.ajuda} className={`chip${objetivo === o.id ? " escolhido" : ""}`} onClick={() => setObjetivo(o.id)}>{o.nome} · {n}</button> : null; })}
      </div>}
      {erro && <div className="aviso mt">{erro}</div>}
      {!filtrada.length ? (
        <p className="mudo mt">Ainda não há modelos {objetivo ? `para "${nomeObjetivo(objetivo)}" ` : ""}nesta pasta. Veja a pasta &quot;{nomePasta(TODOS)}&quot; ou outro objetivo; a equipe sobe modelos novos todo mês.</p>
      ) : (
        <div className="capas mt">
          {filtrada.map((d) => (
            <button key={d.id} type="button" className={`capa-modelo${aberto?.id === d.id ? " aberta" : ""}`} onClick={() => abrir(d)} aria-label={`Abrir o modelo ${d.nome}`}>
              <QuandoVisivel altura={Math.round((180 * d.altura) / d.largura)}>
                <PreviaModelo modelo={comoModelo(d)} marca={kit} largura={180} />
              </QuandoVisivel>
              <span className="capa-nome">{d.nome}</span>
              <span className="capa-obj">{nomeObjetivo(d.objetivo)}{!d.liberado ? " · rascunho" : ""}</span>
            </button>
          ))}
        </div>
      )}
      {aberto && (
        <div id="biblioteca-editor" className="mt">
          <div className="secao">{aberto.nome}</div>
          <div className="card mb agenda-peca" style={{ padding: 12 }}>
            <b>Quando vai postar?</b>
            <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "2px 0 8px" }}>Com a data, a peça entra no Conteúdo da semana já como <b>Programado</b>. Sem data, ela fica pronta para baixar e não entra na semana.</p>
            <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
              <label className="campo-mini">Data da postagem<input type="date" value={agenda.data} onChange={(e) => setAgenda({ ...agenda, data: e.target.value })} /></label>
              <label className="campo-mini">Horário (se quiser)<input type="time" value={agenda.hora} onChange={(e) => setAgenda({ ...agenda, hora: e.target.value })} /></label>
              {!post && (
                <label className="campo-mini">Objetivo do post
                  <select value={objetivoDaPeca} onChange={(e) => setAgenda({ ...agenda, objetivo: e.target.value as ObjetivoPost })}>
                    {OBJETIVOS_POST.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              )}
            </div>
            {feito && (
              <div className="aviso ok mt linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                <span>Programado para {diaCurto(feito.data)}: a peça já está no Conteúdo da semana.</span>
                <span className="linha" style={{ gap: 6 }}>
                  <Link className="btn p peq" href={`/conteudo/post?id=${feito.id}`}>Pronto para postar</Link>
                  <Link className="btn s peq" href="/conteudo/semana">Ver a semana</Link>
                </span>
              </div>
            )}
          </div>
          <ModeloEditor key={`${aberto.id}:${chave}`} modelo={{ ...comoModelo(aberto), arquivo: `bib:${aberto.id}:${chave}` }} aoSalvar={salvarComData} rotuloSalvar="Salvar com data" baixarTambem aoFechar={() => setAberto(null)} />
        </div>
      )}
    </section>
  );
}

/** Painel lateral "Minha marca": a Marca da loja (fonte única) sem sair do Montador. Salvar vale para o Hub inteiro. */
function PainelMarca({ portalId, loja, fechar, salvou }: { portalId: string; loja: string; fechar: () => void; salvou: () => void }) {
  return (
    <div className="painel-marca-fundo" onClick={fechar}>
      <aside className="painel-marca" role="dialog" aria-label="Minha marca" onClick={(e) => e.stopPropagation()}>
        <div className="linha entre mb" style={{ gap: 8 }}>
          <h2 style={{ margin: 0 }}>Minha marca</h2>
          <button type="button" className="btn s peq" onClick={fechar}>Fechar</button>
        </div>
        <p className="mudo" style={{ marginTop: 0 }}>O kit completo da sua marca: logos e símbolos, paleta, fontes, manual, fotos e outros arquivos. É o único lugar da marca no Hub: o que você muda aqui vale para a entrada, o Montador, as campanhas e as peças.</p>
        <MinhaMarca portalId={portalId} loja={loja} compacto aoSalvar={salvou} />
      </aside>
    </div>
  );
}

/** Cabeçalho do Montador de conteúdo: a Marca da loja (fonte única, loja_marca_kit) à vista e a porta de edição. */
function CabecalhoMarca({ kit, abrir }: { kit: Identidade | null; abrir: () => void }) {
  const cores = Object.values(kit?.cores ?? {}).filter((c): c is string => !!c);
  return (
    <div className="card mb linha entre cabecalho-marca" style={{ gap: 10, flexWrap: "wrap", padding: "10px 14px" }}>
      <div className="linha" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {kit?.logo_img
          ? <img src={kit.logo_img} alt="Logo da loja" style={{ height: 34, maxWidth: 110, objectFit: "contain" }} />
          : <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Sem logo</span>}
        <span className="linha" style={{ gap: 4 }} aria-label="Cores da marca">
          {cores.length ? cores.map((c) => <span key={c} title={c} style={{ width: 18, height: 18, borderRadius: 99, background: c, border: "1px solid var(--borda)" }} />) : <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Sem cores</span>}
        </span>
        <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Minha marca: os modelos abrem com a logo, as cores e a letra dela.</span>
      </div>
      <button type="button" className="btn s peq" onClick={abrir}><Icone nome="spark" /> Editar minha marca</button>
    </div>
  );
}

export default function MontadorConteudo() {
  return <Suspense fallback={<Carregando />}><MontadorColecao /></Suspense>;
}

function MontadorColecao() {
  const { portal, pers, equipe } = usePortal();
  const [loja] = useLojaFoco();
  const postId = useSearchParams().get("post");
  const doCadastro = (pers.get(1)?.respostas?.segmento as string | undefined) ?? null;
  const [nicho, setNicho] = useState<string | null>(null);
  // Nicho escolhido na tela vale; sem escolha, os segmentos da loja (multimarca: todos eles, o principal primeiro).
  const pastasLoja = pastasDaLoja(segmentosDaLoja(portal), [doCadastro, portal.segmento], !!portal.segmento_capa);
  const segmento = nicho;
  const [painel, setPainel] = useState(false);
  const { dados, recarregar } = useDados(async () => {
    const [mont, modelos, nichos, datas, kit] = await Promise.all([buscarMontador(portal.id, equipe), buscarModelos(segmento, equipe, pastasLoja), listarNichos(equipe), buscarDatas(segmento, equipe, pastasLoja), buscarKit(portal.id)]);
    const post = postId ? await postDoMontador(postId) : null;
    return { mont, modelos, nichos, datas, kit, post };
  }, [portal.id, equipe, segmento, postId, loja, pastasLoja.join(",")]);
  if (!dados) return <Carregando />;
  const { mont, modelos, nichos, datas, kit, post } = dados;
  const ehKit = !mont || mont.colecao === "Kit da marca";
  const escolherNicho = ehKit && nichos.length > 1 && (
    <div className="card mb">
      <b>Escolha o seu nicho</b>
      <p className="mudo" style={{ margin: "4px 0 10px" }}>Os carrosséis prontos mudam conforme o nicho. Escolha o que tem mais a ver com a sua loja.</p>
      <div className="chips">{nichos.map((n) => <button key={n} type="button" className={`chip${(segmento ?? modelos[0]?.segmento ?? "") === n ? " escolhido" : ""}`} onClick={() => setNicho(n)}>{n}</button>)}</div>
    </div>
  );

  return (
    <>
      <Titulo titulo={mont && mont.colecao !== "Kit da marca" ? `Montador de conteúdo · ${mont.colecao}` : "Montador de conteúdo"}
        sub={mont && mont.colecao !== "Kit da marca" ? "Suba a foto que você fez com IA e baixe a imagem pronta, com as letras e as cores da sua campanha." : "Escolha um carrossel pronto, suba as suas fotos e baixe as imagens com as cores e a logo da sua loja."} />
      <CabecalhoMarca kit={kit?.identidade ?? null} abrir={() => setPainel(true)} />
      {postId && !post && <div className="aviso mb">Não encontrei o post que abriu o Montador. Monte a peça e coloque a data: ela entra no Conteúdo da semana.</div>}
      {post && (
        <div className="aviso ok mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <span>Montando o post de <b>{diaCurto(post.data)}</b> · {post.objetivo}{post.gancho || post.tema ? ` · ${post.gancho || post.tema}` : ""}</span>
          <Link className="btn s peq" href={`/conteudo/post?id=${post.id}`}>Voltar ao post</Link>
        </div>
      )}
      <ModelosDaCampanha portalId={portal.id} equipe={equipe} />
      {painel && <PainelMarca portalId={portal.id} loja={portal.loja} fechar={() => setPainel(false)} salvou={() => { recarregar(); }} />}
      {ehKit && !mont ? (
        <div className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
          <h2 style={{ marginTop: 0 }}>Primeiro passo: a sua marca</h2>
          <p className="mudo" style={{ marginTop: 0 }}>Suba a logo e escolha as cores e a letra. Todo modelo do Montador já abre vestido com a sua marca. Leva poucos minutos e fica salvo na página Marca.</p>
          <MinhaMarca portalId={portal.id} loja={portal.loja} compacto aoSalvar={() => recarregar()} />
        </div>      ) : ehKit ? (
        <>
          <Biblioteca pastasLoja={pastasLoja} equipe={equipe} kit={kit?.identidade ?? null} portalId={portal.id} loja={loja} post={post} />
          {escolherNicho}
          <Montar key={segmento ?? ""} id={mont!.identidade} modelos={modelos} datas={datas} />
        </>
      ) : (
        <>
          {equipe && !mont.liberado && <div className="aviso mb">Rascunho: a loja ainda não vê o montador. Libere quando revisar.</div>}
          <Biblioteca pastasLoja={pastasLoja} equipe={equipe} kit={kit?.identidade ?? null} portalId={portal.id} loja={loja} post={post} />
          <Montar id={mont.identidade} modelos={modelos} datas={datas} />
        </>
      )}
    </>
  );
}
