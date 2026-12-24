"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { MinhaMarca } from "@/components/MinhaMarca";
import { buscarKit } from "@/lib/kit";
import { Carregando, primeiroNome, useDados, usePortal } from "@/lib/hub";
import { BASE } from "@/lib/config";
import { buscarVideo, idYoutube, marcarVideoVisto, salvarVideo, type VideoBoasVindas } from "@/lib/entrada";
import { exibirLoja } from "@/lib/nome-loja";

type YTPlayer = { destroy: () => void };
type YTWindow = Window & {
  YT?: { Player: new (el: string, o: object) => YTPlayer };
  onYouTubeIframeAPIReady?: () => void;
};

const PASSOS = [
  { n: 1, titulo: "Assistir a este vídeo", abre: "Dados da loja e Minha equipe" },
  { n: 2, titulo: "Preencher os Dados da loja", abre: "Diagnóstico da loja, Gestão estratégica e Vendas" },
  { n: 3, titulo: "Cadastrar a sua equipe", abre: "Gestão de pessoas" },
  // A marca não tem cadeado: identidade básica é liberada desde o primeiro dia (vale para o Montador e as peças).
  { n: 4, titulo: "Cadastrar a sua marca", abre: "O Montador de conteúdo já com a sua logo, cores e letra" },
];

/** Vídeo de boas-vindas que vem junto com o Hub. A equipe pode trocar pelo link de outro vídeo. */
const VIDEO_PADRAO: VideoBoasVindas = { url: `${BASE}/video/boas-vindas.mp4`, segundos: 179 };

/** Vídeo do YouTube que avisa quando terminou. Se a API do YouTube não carregar, vale o tempo do vídeo. */
function Video({ v, aoTerminar }: { v: VideoBoasVindas; aoTerminar: () => void }) {
  const yt = idYoutube(v.url);
  const arquivo = !yt && /\.mp4(\?|$)/i.test(v.url);
  const [restam, setRestam] = useState<number | null>(yt || arquivo ? null : v.segundos);
  const fim = useRef(aoTerminar);
  fim.current = aoTerminar;

  useEffect(() => {
    if (!yt) return;
    const w = window as YTWindow;
    let player: YTPlayer | null = null;
    const criar = () => {
      player = new w.YT!.Player("video-boas-vindas", {
        videoId: yt,
        playerVars: { rel: 0, playsinline: 1, modestbranding: 1 },
        events: { onStateChange: (e: { data: number }) => { if (e.data === 0) fim.current(); } },
      });
    };
    if (w.YT?.Player) criar();
    else {
      w.onYouTubeIframeAPIReady = criar;
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(s);
      }
    }
    const reserva = setTimeout(() => { if (!w.YT?.Player) setRestam(v.segundos); }, 10000);
    return () => { clearTimeout(reserva); player?.destroy(); };
  }, [yt, v.segundos]);

  useEffect(() => {
    if (restam === null) return;
    if (restam <= 0) { fim.current(); return; }
    const t = setTimeout(() => setRestam(restam - 1), 1000);
    return () => clearTimeout(t);
  }, [restam]);

  if (arquivo) {
    return (
      <>
        <video src={v.url} poster={`${BASE}/video/boas-vindas.jpg`} controls playsInline preload="none" onEnded={() => fim.current()}
          style={{ display: "block", width: "100%", aspectRatio: "16 / 9", borderRadius: 16, background: "#000" }} />
        <p className="ajuda">No celular, gire a tela e use a tela cheia para ler melhor.</p>
      </>
    );
  }

  return (
    <>
      <div style={{ position: "relative", width: "100%", maxWidth: "100%", aspectRatio: "16 / 9", borderRadius: 16, overflow: "hidden", background: "#000" }}>
        {yt && restam === null
          ? <div id="video-boas-vindas" style={{ width: "100%", height: "100%" }} />
          : <iframe src={yt ? `https://www.youtube.com/embed/${yt}?rel=0&playsinline=1` : v.url} title="Vídeo de boas-vindas" allow="autoplay; encrypted-media; fullscreen" allowFullScreen style={{ border: 0, width: "100%", height: "100%" }} />}
      </div>
      {restam !== null && restam > 0 && <p className="ajuda">O botão para seguir libera em {Math.floor(restam / 60)}:{String(restam % 60).padStart(2, "0")}.</p>}
    </>
  );
}

/** Equipe: o link do vídeo de boas-vindas, que vale para todas as lojas. */
function ConfigVideo({ v, aoSalvar }: { v: VideoBoasVindas | null; aoSalvar: () => void }) {
  const [ok, setOk] = useState("");
  return (
    <form className="card mb" action={async (f) => {
      setOk("");
      try { await salvarVideo(String(f.get("url") ?? ""), Number(f.get("segundos"))); setOk("Vídeo salvo para todas as lojas."); aoSalvar(); } catch (e) { setOk((e as Error).message); }
    }}>
      <h3 style={{ marginTop: 0 }}>Vídeo de boas-vindas (só a equipe vê esta caixa)</h3>
      <div className="grade g2" style={{ gap: 12 }}>
        <div><label className="rotulo" htmlFor="url">Link do vídeo</label><input id="url" name="url" type="url" defaultValue={v?.url ?? ""} placeholder="https://youtu.be/…" /></div>
        <div><label className="rotulo" htmlFor="segundos">Duração (segundos)</label><input id="segundos" name="segundos" type="number" defaultValue={v?.segundos ?? 120} /></div>
      </div>
      <p className="ajuda">Use YouTube (pode ser "não listado"): o Hub sabe quando o vídeo terminou e só então libera o botão. Com outro link, o botão libera depois da duração informada.</p>
      {ok && <div className="aviso ok mt">{ok}</div>}
      <button className="btn p peq mt" type="submit">Salvar vídeo</button>
    </form>
  );
}

export default function Comece() {
  const router = useRouter();
  const hub = usePortal();
  const { portal, entrada, equipe, comoLoja, pers, nome } = hub;
  const [terminou, setTerminou] = useState(false);
  const [indo, setIndo] = useState(false);
  const { dados, recarregar } = useDados(async () => ({ v: await buscarVideo() }), []);
  const { dados: kit, recarregar: recarregarKit } = useDados(() => buscarKit(portal.id), [portal.id]);
  const [marcaAberta, setMarcaAberta] = useState(false);
  if (!dados) return <Carregando />;
  const v = dados.v ?? VIDEO_PADRAO;
  const visto = !!entrada?.video;
  const pode = visto || terminou || !v;
  const quem = (typeof pers.get(2)?.respostas?.seu_nome === "string" && (pers.get(2)?.respostas?.seu_nome as string)) || (comoLoja ? portal.responsavel : null) || primeiroNome(nome);

  const comecar = async () => {
    setIndo(true);
    if (!visto) await marcarVideoVisto(portal.id, comoLoja);
    await hub.recarregar();
    router.push("/personalizacao");
  };

  return (
    <>
      <Titulo titulo="Comece aqui" sub={`O primeiro passo no Hub da ${exibirLoja(portal.loja)}.`} />
      {equipe && <ConfigVideo v={v} aoSalvar={recarregar} />}
      <div className="grade g2" style={{ alignItems: "start" }}>
        <div className="card" style={{ minWidth: 0 }}>
          <h2 style={{ marginTop: 0 }}>Que bom ter você aqui{quem ? `, ${quem}` : ""}!</h2>
          {/* O vídeo é só do primeiro acesso: quem já assistiu (portal_entrada.video_visto_em) não vê de novo.
              A equipe (fora do "ver como a loja") continua vendo, para conferir e trocar o vídeo. */}
          {visto && !(equipe && !comoLoja) ? (
            <p>Você já assistiu ao vídeo de boas-vindas{entrada?.videoEm ? ` em ${new Date(entrada.videoEm).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}` : ""}. Siga pelos passos ao lado.</p>
          ) : v ? <Video v={v} aoTerminar={() => setTerminou(true)} /> : (
            <p>Este é o Hub da sua loja: tudo da sua jornada em um lugar só. Antes de qualquer coisa, entenda a ordem. Cada etapa prepara a próxima, e o Hub só funciona bem quando conhece a sua loja de verdade.</p>
          )}
          <p className="mudo"><b>Não pule etapas.</b> Você já consegue ver tudo o que existe no menu, mas cada área abre quando a etapa anterior estiver feita. É assim que o Plano e os números ficam certos para a sua loja.</p>
          <button className="btn p mt" type="button" disabled={!pode || indo} onClick={comecar}>
            {indo ? "Abrindo…" : visto ? "Ir para os Dados da loja" : pode ? "Assisti, quero começar" : "Assista até o fim para seguir"}
          </button>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>A sua entrada, em 4 passos</h3>
          {PASSOS.map((p) => {
            const feito = p.n === 1 ? visto : p.n === 2 ? !!entrada?.loja : p.n === 3 ? !!entrada?.equipe : !!kit;
            return (
              <div key={p.n} className="marcar" style={{ cursor: "default", alignItems: "flex-start", gap: 12 }}>
                <span className={`selo ${feito ? "feito" : "espera"}`}>{feito ? "✓" : p.n}</span>
                <div><b>{p.titulo}</b><div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Abre: {p.abre}</div></div>
              </div>
            );
          })}
          {/* Passo 4 aqui mesmo, no fluxo da entrada: logo, cores, letra e foto da loja. Sem cadeado. */}
          <div className="mt">
            {!marcaAberta
              ? <button type="button" className={`btn ${kit ? "s" : "p"} peq`} onClick={() => setMarcaAberta(true)}>{kit ? "Ver ou mudar a sua marca" : "Cadastrar a minha marca agora"}</button>
              : <div className="card mt" style={{ background: "var(--bg)" }}><MinhaMarca portalId={portal.id} loja={portal.loja} compacto aoSalvar={() => { recarregarKit(); setMarcaAberta(false); }} /></div>}
          </div>
          <p className="ajuda">Sempre abertos: Início, Como usar o Hub, Reuniões, Cursos, a sua Marca e o Fale com a Camilla.</p>
          <div className="linha">
            {visto && <Link className="btn s peq" href="/inicio">Ir para o Início</Link>}
            <Link className="btn s peq" href="/guia">Como usar o Hub →</Link>
          </div>
        </div>
      </div>
    </>
  );
}
