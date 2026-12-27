"use client";

// Modelos do Montador pela equipe: subir o design validado (print, arquivo ou link do Canva), escolher segmento e
// objetivo, e o agente converte em modelo editável SEM redesenhar. Tudo cai aqui em "Modelos para revisar", lado a lado
// (original × modelo montado com uma marca de exemplo). Só entra na biblioteca das lojas depois de aprovado.
import { useEffect, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Icone } from "@/components/Icone";
import { FotosAutomaticas } from "@/components/FotosAutomaticas";
import { AjustesDoModelo } from "@/components/AjustesDoModelo";
import { PreviaModelo, MARCA_EXEMPLO } from "@/components/PreviaModelo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { comoModelo, listarDesigns, voltarARascunho, type Design } from "@/lib/modelos-design";
import { CarrosselRevisao } from "@/components/CarrosselRevisao";
import { listarCarrosseis, type Carrossel } from "@/lib/carrosseis";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { ModeloData } from "@/lib/montador";
import {
  converterCanva, converterPrints, decidirModelo, reconverterModelo, listarParaRevisar, nomeObjetivo, nomePasta, OBJETIVOS, pastaDe, PASTAS, SITUACOES,
  type Conversao, type Objetivo,
} from "@/lib/biblioteca";

const SEGMENTOS = [...PASTAS.map((p) => p.nome), "Todos os nichos"];

function Subir({ feito }: { feito: (aba: "prontos" | "nao") => void }) {
  const [modo, setModo] = useState<"print" | "canva">("print");
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [link, setLink] = useState("");
  const [segmento, setSegmento] = useState("Feminino");
  const [objetivo, setObjetivo] = useState<Objetivo>("vender");
  const [colecao, setColecao] = useState("");
  const [andamento, setAndamento] = useState("");
  const [resultado, setResultado] = useState<Conversao[] | null>(null);
  const [erro, setErro] = useState("");
  const pronto = (modo === "print" ? arquivos.length > 0 : /canva\./i.test(link)) && !andamento;
  const converter = async () => {
    setErro(""); setResultado(null);
    const o = { segmento, objetivo, colecao: colecao.trim() || `Modelos da equipe · ${dataCurta(new Date().toISOString())}` };
    try {
      setAndamento(modo === "canva" ? "Abrindo o link do Canva e convertendo página por página…" : "Subindo…");
      const r = modo === "canva" ? await converterCanva(link, o) : await converterPrints(arquivos, o, setAndamento);
      setResultado(r); setArquivos([]); setLink(""); feito(r.some((x) => x.situacao === "revisar") ? "prontos" : "nao");
    } catch (e) { setErro((e as Error).message); }
    setAndamento("");
  };
  const nao = resultado?.filter((r) => r.situacao === "nao_reproduzivel") ?? [];
  return (
    <div className="card mb">
      <h3 style={{ marginTop: 0 }}>Subir um design validado</h3>
      <p className="mudo" style={{ marginTop: 0 }}>Do Instagram, de um pack de designer ou do Canva. O agente não redesenha: marca sobre o original só o que a loja troca (textos, fotos e o lugar da logo). Cor, letra e logo vêm da Marca de cada loja.</p>
      <div className="chips mb">
        <button type="button" className={`chip${modo === "print" ? " escolhido" : ""}`} onClick={() => setModo("print")}>Print ou arquivo</button>
        <button type="button" className={`chip${modo === "canva" ? " escolhido" : ""}`} onClick={() => setModo("canva")}>Link do Canva</button>
      </div>
      {modo === "print" ? (
        <label className="card" style={{ display: "block", textAlign: "center", padding: 18, borderStyle: "dashed", cursor: "pointer" }}>
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { setArquivos(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          {arquivos.length ? `${arquivos.length} ${arquivos.length === 1 ? "imagem escolhida" : "imagens escolhidas"}: ${arquivos.map((f) => f.name).join(", ")}` : "Toque para escolher o print (PNG ou JPG). Pode ser vários: cada um vira um modelo, na ordem."}
        </label>
      ) : (
        <div><label className="rotulo">Link de visualização do Canva (um design ou um pacote)</label>
          <input type="text" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.canva.com/design/…/view" />
          <small className="mudo">O link precisa estar aberto para qualquer pessoa. Pacote: cada página vira um modelo, na mesma ordem.</small></div>
      )}
      <div className="grade g3 mt" style={{ gap: 10 }}>
        <div><label className="rotulo">Segmento (pasta)</label><select value={segmento} onChange={(e) => setSegmento(e.target.value)}>{SEGMENTOS.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label className="rotulo">Objetivo</label><select value={objetivo} onChange={(e) => setObjetivo(e.target.value as Objetivo)}>{OBJETIVOS.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></div>
        <div><label className="rotulo">Coleção (opcional)</label><input type="text" value={colecao} onChange={(e) => setColecao(e.target.value)} placeholder="Ex.: Pack de Natal" /></div>
      </div>
      <div className="linha mt" style={{ gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn p" disabled={!pronto} onClick={converter}>{andamento ? "Convertendo…" : "Converter em modelo"}</button>
        {andamento && <small className="mudo">{andamento} Pode levar um minuto por design.</small>}
      </div>
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
      {resultado && (
        <div className="aviso ok mt">
          {resultado.length} {resultado.length === 1 ? "design convertido" : "designs convertidos"}: {resultado.length - nao.length} {resultado.length - nao.length === 1 ? "pronto" : "prontos"} para revisar · {nao.length} não reproduzíve{nao.length === 1 ? "l" : "is"} aguardando a sua decisão.
          {nao.map((r) => <div key={r.id ?? r.nome}><b>{r.nome}:</b> {r.motivo}</div>)}
        </div>
      )}
    </div>
  );
}

/** Reconverter: o agente lê de novo o mesmo original e a conversão nova substitui esta (que fica guardada, fora da fila). */
function BotaoReconverter({ d, fazer }: { d: Design; fazer: (fn: () => Promise<void>) => Promise<void> }) {
  const [ocupado, setOcupado] = useState(false);
  return (
    <button type="button" className="btn s peq" disabled={ocupado || !d.original} title={d.original ? undefined : "Este modelo não guardou o original"}
      onClick={async () => { setOcupado(true); await fazer(async () => { await reconverterModelo(d); }); setOcupado(false); }}>
      <Icone nome="refresh" /> {ocupado ? "Reconvertendo… (leva 1 a 2 minutos)" : "Reconverter"}
    </button>
  );
}

function Cartao({ d, mudou }: { d: Design; mudou: () => void }) {
  const { nome, aprova } = useEquipe();
  const [devolver, setDevolver] = useState(false);
  const [nota, setNota] = useState("");
  const [confirma, setConfirma] = useState(false);
  const [erro, setErro] = useState("");
  const fazer = async (fn: () => Promise<void>) => { setErro(""); try { await fn(); mudou(); } catch (e) { setErro((e as Error).message); } };
  const por = nome?.split(" ")[0] ?? "Equipe";
  const nao = d.situacao === "nao_reproduzivel";
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: nao ? "var(--orange)" : d.situacao === "devolvido" ? "var(--muted)" : "var(--red)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span><span className="rotulo-pequeno">{nomePasta(pastaDe(d.segmento))} · {nomeObjetivo(d.objetivo)} · {d.colecao}</span><b style={{ display: "block" }}>{d.nome}</b></span>
        <span className={`selo ${nao ? "alerta" : d.situacao === "devolvido" ? "espera" : "andamento"}`}>{SITUACOES[d.situacao ?? "revisar"]}</span>
      </div>
      {d.motivo && <div className="aviso mt" style={nao ? undefined : { opacity: 0.85 }}><b>{nao ? "Por que não é reproduzível:" : "Nota:"}</b> {d.motivo}</div>}
      <div className="lado-a-lado mt">
        <figure><figcaption>Original enviado</figcaption>{d.capa ? <img src={d.capa} alt={`Original: ${d.nome}`} /> : <div className="mudo">Sem imagem</div>}</figure>
        <figure><figcaption>Com marca de exemplo</figcaption><PreviaModelo modelo={comoModelo(d)} marca={MARCA_EXEMPLO} largura={260} /></figure>
        <figure><figcaption>Com as fotos trocadas pela loja</figcaption><PreviaModelo modelo={comoModelo(d)} marca={MARCA_EXEMPLO} largura={260} fotosDeTeste /></figure>
      </div>
      <small className="mudo">{d.campos.filter((c) => c.tipo !== "foto").length} textos editáveis (já com o texto do design como sugestão) · {d.campos.filter((c) => c.tipo === "foto").length} fotos{(d.zonas ?? []).some((z) => z.tipo === "logo") ? " · lugar da logo (sobre a foto, sai junto com ela quando a loja troca)" : ""}.</small>
      {d.situacao === "revisar" && <AjustesDoModelo d={d} />}
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
      {d.situacao !== "devolvido" && (
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
          <BotaoReconverter d={d} fazer={fazer} />
          {!aprova ? null : confirma ? (
            <><small>Aprovar e liberar na biblioteca das lojas?</small>
              <button type="button" className="btn p peq" onClick={() => fazer(() => decidirModelo(d.id, "aprovado", por))}>Sim, aprovar</button>
              <button type="button" className="btn s peq" onClick={() => setConfirma(false)}>Cancelar</button></>
          ) : <button type="button" className="btn p peq" onClick={() => setConfirma(true)}>{nao ? "Aprovar mesmo assim" : "Aprovar"}</button>}
          {!devolver && <button type="button" className="btn s peq" onClick={() => setDevolver(true)}>Devolver</button>}
        </div>
      )}
      {d.situacao === "devolvido" && <div className="linha mt" style={{ gap: 8 }}><BotaoReconverter d={d} fazer={fazer} /><button type="button" className="btn s peq" onClick={() => fazer(() => voltarARascunho([d.id]))}>Voltar para revisar</button></div>}
      {devolver && (
        <div className="mt">
          <label className="rotulo">O que não ficou fiel? (fica no modelo)</label>
          <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} />
          <div className="linha mt" style={{ gap: 8 }}>
            <button type="button" className="btn p peq" disabled={!nota.trim()} onClick={() => fazer(() => decidirModelo(d.id, "devolvido", por, nota))}>Devolver</button>
            <button type="button" className="btn s peq" onClick={() => setDevolver(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ModelosParaRevisar() {
  const { aprova } = useEquipe();
  useEffect(() => { document.title = "Modelos para revisar · magnética.hub"; }, []);
  const { dados, recarregar } = useDados(listarParaRevisar, []);
  // Carrosséis recompostos (unidade com as telas em ordem): a sequência proposta, para aprovar antes de a loja ver.
  const { dados: car, recarregar: recarregarCar } = useDados(async () => {
    const [lista, designs, { data: datas }] = await Promise.all([listarCarrosseis(true), listarDesigns(false), supabaseBrowser().from("modelos_datas").select("*").order("ordem")]);
    return { lista, designs, datas: (datas ?? []) as ModeloData[] };
  }, []);
  const [ver, setVer] = useState<"prontos" | "nao" | "devolvidos" | "carrosseis">("prontos");
  const [verCar, setVerCar] = useState<"revisar" | "aprovado" | "outros">("revisar");
  // O que a revisão gravou troca na hora (a linha volta do banco); o recarregar completo vem depois.
  const [trocados, setTrocados] = useState<Record<string, Carrossel>>({});
  const [feitoCar, setFeitoCar] = useState("");
  if (!dados || !car) return <Carregando />;
  const listaCar = car.lista.map((c) => trocados[c.id] ?? c);
  const gravouCar = (novo: Carrossel) => {
    const antes = listaCar.find((x) => x.id === novo.id);
    setTrocados((t) => ({ ...t, [novo.id]: novo }));
    if (antes && antes.situacao !== novo.situacao) setFeitoCar(novo.situacao === "aprovado" ? `"${novo.nome}" (${novo.colecao}) aprovado: já aparece para as lojas e saiu da fila.` : novo.situacao === "devolvido" ? `"${novo.nome}" devolvido.` : novo.situacao === "desfeito" ? `"${novo.nome}" desfeito: as telas voltaram a imagem única.` : `"${novo.nome}" voltou para revisar.`);
  };
  // Três grupos, contados à parte para ninguém ler errado: prontos para revisar, não reproduzíveis (decisão da Camilla) e devolvidos.
  const prontos = dados.filter((d) => d.situacao === "revisar");
  const nao = dados.filter((d) => d.situacao === "nao_reproduzivel");
  const devolvidos = dados.filter((d) => d.situacao === "devolvido");
  const lista = ver === "prontos" ? prontos : ver === "nao" ? nao : ver === "devolvidos" ? devolvidos : [];
  return (
    <>
      <Titulo titulo="Fila do Montador" sub="Suba um print ou link do Canva e revise aqui. Designs validados que viraram modelo. Compare o original com o modelo montado: aprovado, entra na biblioteca das lojas na pasta do segmento e com o objetivo escolhido." />
      <Subir feito={(aba) => { recarregar(); setVer(aba); }} />
      <FotosAutomaticas />
      <div className="chips mb">
        <button type="button" className={`chip${ver === "prontos" ? " escolhido" : ""}`} onClick={() => setVer("prontos")}>Prontos para revisar · {prontos.length}</button>
        <button type="button" className={`chip${ver === "nao" ? " escolhido" : ""}`} onClick={() => setVer("nao")}>Não reproduzíveis, aguardando decisão · {nao.length}</button>
        <button type="button" className={`chip${ver === "devolvidos" ? " escolhido" : ""}`} onClick={() => setVer("devolvidos")}>Devolvidos · {devolvidos.length}</button>
        <button type="button" className={`chip${ver === "carrosseis" ? " escolhido" : ""}`} onClick={() => setVer("carrosseis")}>Carrosséis recompostos para revisar · {listaCar.filter((c) => c.situacao === "revisar").length}</button>
      </div>
      {ver === "carrosseis" && (
        <section data-carrosseis-revisar>
          <p className="ajuda">Imagens soltas da mesma coleção agrupadas em carrossel, na ordem capa → desenvolvimento → fechamento. Os kits do Canva não trazem sequência: a ordem é uma proposta para você conferir. Aprovado, o carrossel aparece para as lojas como uma unidade e as telas saem da Imagem única. Nada é publicado sem aprovação.</p>
          <div className="chips mb">
            {([["revisar", "Para revisar"], ["aprovado", "Aprovados"], ["outros", "Devolvidos e desfeitos"]] as const).map(([k, r]) => (
              <button key={k} type="button" className={`chip${verCar === k ? " escolhido" : ""}`} onClick={() => setVerCar(k)}>{r} · {listaCar.filter((c) => (k === "outros" ? c.situacao === "devolvido" || c.situacao === "desfeito" : c.situacao === k)).length}</button>
            ))}
          </div>
          {feitoCar && <div className="aviso ok mb" data-carrossel-feito>{feitoCar}</div>}
          {listaCar.filter((c) => (verCar === "outros" ? c.situacao === "devolvido" || c.situacao === "desfeito" : c.situacao === verCar)).map((c) => (
            <CarrosselRevisao key={c.id} c={c} designs={car.designs} datas={car.datas} mudou={gravouCar} />
          ))}
        </section>
      )}
      {ver !== "carrosseis" && !lista.length && (
        <div className="card mudo" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="quadrado-vazio"><Icone nome="check" /></span>
          {ver === "prontos" ? "Nenhum modelo pronto para revisar. Suba um print ou um link do Canva acima: ele aparece aqui, ao lado do original." : ver === "nao" ? "Nenhum modelo não reproduzível esperando decisão." : "Nenhum modelo devolvido."}
        </div>
      )}
      {ver !== "carrosseis" && !aprova && lista.length > 0 && <p className="ajuda">Quem aprova é a Camilla. Você pode conferir e devolver com a nota.</p>}
      {ver !== "carrosseis" && lista.map((d) => <Cartao key={d.id} d={d} mudou={recarregar} />)}
    </>
  );
}
