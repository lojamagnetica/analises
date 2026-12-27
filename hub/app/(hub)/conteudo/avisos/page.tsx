"use client";

// Avisos e datas: a gaveta de posts utilitários da loja (horários, contratação, datas comemorativas, avisos).
// Fica fora do Conteúdo da semana, do calendário e das campanhas: não vira tarefa, pendência nem combinado.
// A loja escolhe pela capa, o modelo abre vestido com o Kit da marca (ou na paleta neutra do Hub) e com
// o que o Hub já sabe dela (horários da escala, nome, cidade, WhatsApp, data certa); ela confere e baixa.
import { CamadasCanvas } from "@/components/CamadasCanvas";
import type { Edicao, ElementoCanvas } from "@/lib/camadas-canvas";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Icone } from "@/components/Icone";
import { MarcaDagua, SEM_MARCA } from "@/components/MarcaDagua";
import { ModeloEditor } from "@/components/ModeloEditor";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { buscarKit } from "@/lib/kit";
import { buscarMural } from "@/lib/mural";
import { comoModelo, listarDesigns, type Design } from "@/lib/modelos-design";
import { buscarMesesComCadeado, mesDaData } from "@/lib/carrosseis";
import { mesFechado } from "@/lib/meses-cadeado";
import { hoje } from "@/lib/formato";
import { guardarHtml, htmlDoModelo, montarNoFrame, type Valores } from "@/lib/modelos";
import { baixarCanvas, buscarDatas, carregarFontes, desenhar, fotoDeExemplo, lerImagem, type Foto, type Identidade, type ModeloData } from "@/lib/montador";
import { ehPack, PACK } from "@/lib/montador-pack";
import {
  CATEGORIAS, comDataCerta, escalaMaisRecente, HORARIO_EXEMPLO, horariosDaEscala, identidadeNeutra, valoresIniciais, vestirHtml,
  type Categoria, type DadosLoja,
} from "@/lib/avisos";

const fotoVazia = (altura = 10): Foto => ({ img: null, zoom: 100, altura });
type Aberto = { tipo: "design"; d: Design } | { tipo: "data"; m: ModeloData };

/** A capa do design: o próprio modelo, vestido e preenchido, em miniatura. */
function CapaDesign({ d, html, valores }: { d: Design; html: string; valores: Valores }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.25);
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const medir = () => setK(el.clientWidth / d.largura);
    medir(); const ro = new ResizeObserver(medir); ro.observe(el); return () => ro.disconnect();
  }, [d.largura]);
  useEffect(() => { if (frame.current && html) montarNoFrame(frame.current, html, comoModelo(d), valores).catch(() => undefined); }, [html]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={caixa} className="aviso-capa" style={{ aspectRatio: `${d.largura} / ${d.altura}` }}>
      <iframe ref={frame} title={d.nome} tabIndex={-1} aria-hidden="true" style={{ width: d.largura, height: d.altura, transform: `scale(${k})` }} />
    </div>
  );
}

/** Os textos do modelo de data, já com a data certa da próxima vez que ela acontece. */
const textosDaData = (m: ModeloData) => (m.slides ?? []).map((s) => ({ ...s, kic: comDataCerta(s.kic, m.data_comemorativa), tit: comDataCerta(s.tit, m.data_comemorativa), pre: comDataCerta(s.pre, m.data_comemorativa) }));

/** A capa do modelo de data: o primeiro slide desenhado com a marca da loja e a foto de exemplo. */
function CapaData({ m, id, fontes }: { m: ModeloData; id: Identidade; fontes: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const s = textosDaData(m)[0];
  const [fotos, setFotos] = useState<[HTMLImageElement | null, HTMLImageElement | null]>([null, null]);
  useEffect(() => { if (s) Promise.all([fotoDeExemplo(s.exemplo), fotoDeExemplo(s.exemplo2)]).then(([a, b]) => setFotos([a, b])); }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (cv.current && s) desenhar(cv.current, s.tipo, { kic: s.kic, tit: s.tit, pre: s.pre, cta: "", f1: { ...fotoVazia(10), img: fotos[0] }, f2: { ...fotoVazia(10), img: fotos[1] } }, id);
  }, [fotos, id, fontes]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="aviso-capa"><canvas ref={cv} aria-label={m.nome} /></div>;
}

function SubirFoto({ rotulo, foto, exemplo, mudar }: { rotulo: string; foto: Foto; exemplo: boolean; mudar: (f: Foto, exemplo: boolean) => void }) {
  return (
    <label className="aviso-foto">
      <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) mudar({ ...foto, img: await lerImagem(f) }, false); e.target.value = ""; }} />
      <Icone nome="plus" /> {exemplo ? `${rotulo}: está com a foto de exemplo, toque para pôr a da sua loja` : foto.img ? `${rotulo}: trocar` : `${rotulo}: toque para subir`}
    </label>
  );
}

/** Editor do modelo de data (mesmo desenho do Montador): a loja troca os textos e a foto e baixa a arte. */
function EditorData({ m, id: idDaLoja, fontes, fechar }: { m: ModeloData; id: Identidade; fontes: boolean; fechar: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const s = textosDaData(m)[0];
  const [kic, setKic] = useState(s?.kic ?? "");
  const [tit, setTit] = useState(s?.tit ?? "");
  const [pre, setPre] = useState(s?.pre ?? "");
  const [f1, setF1] = useState<Foto>(fotoVazia(10));
  const [f2, setF2] = useState<Foto>(fotoVazia(10));
  const [ex, setEx] = useState<[boolean, boolean]>([false, false]);
  const [msg, setMsg] = useState("");
  const [marca, setMarca] = useState(SEM_MARCA);
  const id = { ...idDaLoja, marca_dagua: marca };
  // Elementos mexidos pela loja (mover, tamanho, camada, fora): só nesta arte, o modelo não muda.
  const [edicao, setEdicao] = useState<Edicao>({});
  const els = useRef<ElementoCanvas[]>([]);
  useEffect(() => {
    if (!s) return;
    Promise.all([fotoDeExemplo(s.exemplo), fotoDeExemplo(s.exemplo2)]).then(([a, b]) => {
      if (a) { setF1((f) => (f.img ? f : { ...f, img: a })); setEx((x) => [true, x[1]]); }
      if (b) { setF2((f) => (f.img ? f : { ...f, img: b })); setEx((x) => [x[0], true]); }
    });
  }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (cv.current && s) els.current = desenhar(cv.current, s.tipo, { kic, tit, pre, cta: "", f1, f2, edicao }, id); });
  if (!s) return null;
  const info = ehPack(s.tipo) ? PACK[s.tipo] : null;
  const fotos = info?.fotos ?? 1;
  const baixar = async () => {
    if (!cv.current) return;
    setMsg("");
    try { await baixarCanvas(cv.current, `${m.data_comemorativa}-${m.nome}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").toLowerCase() + ".png"); setMsg("Arte baixada."); }
    catch { setMsg("Não consegui baixar. Tente de novo."); }
  };
  return (
    <div className="aviso-editor">
      <div>
        <div className="linha entre" style={{ gap: 8 }}><span className="rotulo-pequeno">{m.data_comemorativa}</span><button type="button" className="btn s peq" onClick={fechar}>Fechar</button></div>
        <h3 className="titulo-serif" style={{ margin: "6px 0 14px" }}>{m.nome}</h3>
        {(info?.kic !== undefined || s.kic) && <label className="campo">Linha de cima<input value={kic} onChange={(e) => setKic(e.target.value)} /></label>}
        <label className="campo">{info?.tit ?? "Texto"}<textarea rows={3} value={tit} onChange={(e) => setTit(e.target.value)} /></label>
        {(info?.pre !== undefined || s.pre) && <label className="campo">{info?.pre ?? "Texto de apoio"}<textarea rows={2} value={pre} onChange={(e) => setPre(e.target.value)} /></label>}
        <div style={{ margin: "6px 0 10px" }}><MarcaDagua valor={marca} mudar={setMarca} temLogo={!!(id.logo_img || id.logo_svg_path)} /></div>
        <p className="ajuda" style={{ margin: "4px 0 10px" }}>Use | para quebrar a linha e *palavra* para o destaque.</p>
        {fotos > 0 && <SubirFoto rotulo={fotos === 2 ? "Foto 1" : "Foto"} foto={f1} exemplo={ex[0]} mudar={(f, e) => { setF1(f); setEx((x) => [e, x[1]]); }} />}
        {fotos === 2 && <SubirFoto rotulo="Foto 2" foto={f2} exemplo={ex[1]} mudar={(f, e) => { setF2(f); setEx((x) => [x[0], e]); }} />}
        <div className="linha mt" style={{ gap: 8 }}>
          <button type="button" className="btn p" onClick={baixar}>Baixar a arte</button>
          {msg && <small className="mudo">{msg}</small>}
        </div>
      </div>
      <div className="aviso-previa"><CamadasCanvas canvas={cv} els={els} edicao={edicao} mudar={setEdicao} largura={460}><canvas ref={cv} style={{ display: "block", width: "100%", height: "auto" }} /></CamadasCanvas></div>
    </div>
  );
}

export default function AvisosEDatas() {
  const { portal, pers, equipe } = usePortal();
  const [cat, setCat] = useState<Categoria>("horarios");
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [fontes, setFontes] = useState(false);
  useEffect(() => { document.title = "Avisos e datas · magnética.hub"; carregarFontes().then(() => setFontes(true)); }, []);

  const { dados } = useDados(async () => {
    const lojaMural = (portal.lojas ?? []).length > 1 ? portal.lojas[0] : "";
    const [kit, designs, todasDatas, mural, cadeados] = await Promise.all([
      buscarKit(portal.id), listarDesigns(!equipe), buscarDatas(null, equipe), buscarMural(portal.id, lojaMural).catch(() => null), buscarMesesComCadeado(),
    ]);
    // Data de mês com cadeado no Montador também não aparece aqui para a loja (é a mesma arte).
    const fechada = (nome: string) => !equipe && mesFechado(cadeados, mesDaData(nome), hoje());
    const datas = todasDatas.filter((m) => !fechada(m.data_comemorativa));
    const deCategoria = designs.filter((d) => d.categoria);
    const util = deCategoria.filter((d) => d.categoria !== "datas" || !fechada(d.nome));
    const comCadeado = datas.length < todasDatas.length || util.length < deCategoria.length;
    const htmls = Object.fromEntries(await Promise.all(util.map(async (d) => [d.id, await htmlDoModelo(comoModelo(d)).catch(() => "")] as const)));
    return { kit, util, datas, mural, htmls, comCadeado };
  }, [portal.id, equipe]);

  const kit = dados?.kit?.identidade && (dados.kit.identidade.cores || dados.kit.identidade.logo_img) ? dados.kit.identidade : null;
  const loja: DadosLoja = useMemo(() => {
    const h = horariosDaEscala(escalaMaisRecente(dados?.mural?.escala));
    const cidade = String((pers.get(2)?.respostas as Record<string, unknown> | undefined)?.cidade ?? "").trim();
    return { loja: portal.loja ?? "", cidade, whatsapp: portal.whatsapp ?? "", horarios: h ?? HORARIO_EXEMPLO, horariosDaEscala: !!h };
  }, [dados?.mural, pers, portal.loja, portal.whatsapp]);
  const id: Identidade = useMemo(() => (kit ? { ...identidadeNeutra(loja), ...kit, assinatura: kit.logo_img ? kit.assinatura : kit.assinatura ?? identidadeNeutra(loja).assinatura } : identidadeNeutra(loja)), [kit, loja]);
  // O HTML de cada design já vestido com o kit (ou com a paleta neutra do Hub).
  const vestidos = useMemo(() => Object.fromEntries(Object.entries(dados?.htmls ?? {}).map(([k, h]) => [k, h ? vestirHtml(h, kit) : ""])), [dados?.htmls, kit]);

  if (!dados) return <Carregando />;
  const designsDa = (c: Categoria) => dados.util.filter((d) => d.categoria === c);
  const total = (c: Categoria) => designsDa(c).length + (c === "datas" ? dados.datas.length : 0);
  const abrirDesign = (d: Design) => {
    // O editor abre o design pelo "arquivo": guarda o HTML vestido com um nome só dele.
    guardarHtml(`aviso:${d.id}:${kit ? "kit" : "hub"}`, vestidos[d.id] ?? "");
    setAberto({ tipo: "design", d });
    setTimeout(() => document.getElementById("aviso-aberto")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const abrirData = (m: ModeloData) => { setAberto({ tipo: "data", m }); setTimeout(() => document.getElementById("aviso-aberto")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); };
  const atual = CATEGORIAS.find((c) => c.id === cat)!;
  const nomesDatas = [...new Set(dados.datas.map((m) => m.data_comemorativa))];

  return (
    <>
      <Titulo titulo="Dados e avisos da loja" sub="Os posts do dia a dia da loja: horário, contratação, datas comemorativas e avisos. Escolha o modelo, confira o que já veio preenchido e baixe a arte pronta." />

      {!kit && (
        <p className="ajuda mb" style={{ marginTop: -6 }}>
          As artes estão nas cores neutras do Hub. <Link className="link-loja" href="/conteudo/montador">Complete a sua Marca (no Montador)</Link> e elas passam a sair com a sua logo e as suas cores.
        </p>
      )}

      <div className="aviso-abas mb" role="tablist">
        {CATEGORIAS.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={`aviso-aba${cat === c.id ? " ativa" : ""}`} onClick={() => { setCat(c.id); setAberto(null); }}>
            <Icone nome={c.icone} /> <span>{c.nome}</span> <small>{total(c.id)}</small>
          </button>
        ))}
      </div>
      <p className="mudo" style={{ margin: "-4px 0 16px" }}>{atual.ajuda}</p>

      {cat === "horarios" && !loja.horariosDaEscala && (
        <div className="aviso mb">Os horários vêm da escala do Mural. Como a escala ainda não está montada, o modelo traz um horário de exemplo: confira antes de baixar, ou <Link className="link-loja" href="/mural#escala">monte a escala</Link> para eles virem sozinhos.</div>
      )}

      {aberto && (
        <div id="aviso-aberto" className="card mb" style={{ scrollMarginTop: 80 }}>
          {aberto.tipo === "design" ? (
            <>
              <div className="linha entre" style={{ gap: 8 }}>
                <span><span className="rotulo-pequeno">{atual.nome}</span><h3 className="titulo-serif" style={{ margin: "4px 0 0" }}>{aberto.d.nome}</h3></span>
                <button type="button" className="btn s peq" onClick={() => setAberto(null)}>Fechar</button>
              </div>
              <p className="ajuda" style={{ margin: "6px 0 12px" }}>O que o Hub já sabe da sua loja veio preenchido. Confira, ajuste o que precisar e baixe.</p>
              <ModeloEditor key={`${aberto.d.id}:${kit ? "kit" : "hub"}`} modelo={{ ...comoModelo(aberto.d), arquivo: `aviso:${aberto.d.id}:${kit ? "kit" : "hub"}` }}
                inicial={valoresIniciais(aberto.d.campos, loja)} aoFechar={() => setAberto(null)} />
            </>
          ) : <EditorData key={aberto.m.id} m={aberto.m} id={id} fontes={fontes} fechar={() => setAberto(null)} />}
        </div>
      )}

      {cat === "datas" && dados.comCadeado && (
        <div className="aviso mb linha" style={{ gap: 8 }} data-datas-fechadas><Icone nome="lock" /> <span>As datas dos próximos meses abrem aqui quando as campanhas de cada mês ficarem prontas.</span></div>
      )}

      {cat === "datas" && nomesDatas.length > 0 && (
        nomesDatas.map((nome) => (
          <section key={nome} className="mb">
            <div className="secao">{nome}</div>
            <div className="aviso-grade">
              {dados.datas.filter((m) => m.data_comemorativa === nome).map((m) => (
                <button key={m.id} type="button" className={`aviso-modelo${aberto?.tipo === "data" && aberto.m.id === m.id ? " escolhido" : ""}`} onClick={() => abrirData(m)}>
                  <CapaData m={m} id={id} fontes={fontes} />
                  <span className="aviso-nome">{m.nome}{!m.liberado ? " · rascunho" : ""}</span>
                </button>
              ))}
            </div>
          </section>
        ))
      )}

      {designsDa(cat).length > 0 && (
        <section className="mb">
          {cat === "datas" && <div className="secao">Outras datas</div>}
          <div className="aviso-grade">
            {designsDa(cat).map((d) => (
              <button key={d.id} type="button" className={`aviso-modelo${aberto?.tipo === "design" && aberto.d.id === d.id ? " escolhido" : ""}`} onClick={() => abrirDesign(d)}>
                <CapaDesign d={d} html={vestidos[d.id] ?? ""} valores={valoresIniciais(d.campos, loja)} />
                <span className="aviso-nome">{d.nome}{!d.liberado ? " · rascunho" : ""}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!total(cat) && !(cat === "datas" && dados.comCadeado) && <div className="card mudo">Ainda não tem modelo nesta categoria. A equipe está preparando.</div>}
    </>
  );
}
