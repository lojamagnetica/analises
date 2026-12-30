"use client";

// Vitrine da campanha (área Campanhas, piloto): a campanha no formato da apresentação das 15D.
// Mostra o mesmo conteúdo do Hub (dias da campanha e posts do Conteúdo) em blocos: oferta, gatilho,
// as 4 fases do 15D, stories do suspense, a simulação dos posts com a arte pronta do Conteúdo, os Reels e o Grupo VIP.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Copiar } from "@/components/Copiar";
import { useDados, usePortal } from "@/lib/hub";
import { buscarKit } from "@/lib/kit";
import { dataCurta } from "@/lib/formato";
import { coresDeHoje, limparTema, semNotasCampanha, type Campanha } from "@/lib/campanha";
import { supabaseBrowser } from "@/lib/supabase/client";
import { exibirLoja } from "@/lib/nome-loja";

type PostConteudo = { id: string; data: string; tema: string; formato: string | null; imagens?: { path: string }[] | null; roteiro?: string | null };

const DIA = 86_400_000;
const mais = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * DIA).toISOString().slice(0, 10);
const dm = (d: string) => dataCurta(d).slice(0, 5);
const ehData = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k);

/** Os itens dos dias da campanha, em ordem de data. */
function itensDaCampanha(c: Campanha) {
  return Object.keys(c.dias).filter(ehData).sort()
    .flatMap((d) => (c.dias[d]?.itens ?? []).map((it) => ({ d, it })));
}

/** O gatilho de comentário da campanha ("Comente PRESENTE"), tirado dos destaques ou dos posts. */
function gatilhoDa(c: Campanha) {
  const textos = Object.values(c.dias).flatMap((x) => [x?.destaque ?? "", ...(x?.itens ?? []).map((i) => i.texto ?? "")]);
  for (const t of textos) { const m = t.match(/Gatilho[^“"]*[“"]([^”"]+)[”"]/i); if (m) return m[1]; }
  for (const t of textos) { const m = t.match(/Comente ([A-ZÇÃÁÉÊÍÓÕÚ0-9]{1,14})\b/); if (m && m[1] !== "VIP") return `Comente ${m[1]}`; }
  return "";
}

/** A foto que o post pede ("Foto: corações vermelhos na caixa"), quando ainda não há arte pronta. */
const fotoPedida = (t?: string) => (t ?? "").split(/\n\n/).find((b) => /^Foto/i.test(b.trim()))?.replace(/^Foto:\s*/i, "").replace(/\s*\(.*\)\.?$/, "") ?? "";

export function CampanhaVitrine({ c, numero, posts, irPara }: { c: Campanha; numero: number; posts: PostConteudo[]; irPara: (aba: "antes" | "semanas") => void }) {
  const { portal } = usePortal();
  // Visual da campanha só quando a equipe cadastrou (visual preenchido); sem isso, as cores do kit da marca da loja.
  const { dados: kit } = useDados(() => buscarKit(portal.id).catch(() => null), [portal.id]);
  const k = kit?.identidade?.cores;
  const cores = coresDeHoje(c) ?? (k?.fundo && k?.texto && k?.destaque ? { fundo: k.fundo, texto: k.texto, cor: k.destaque } : { fundo: "#FBF8F4", texto: "#3A2A20", cor: "#7A5A43" });
  const itens = itensDaCampanha(c);
  const stories = itens.filter(({ it }) => /^story/i.test(it.titulo));
  const doFeed = itens.filter(({ it }) => /^post \d/i.test(it.titulo));
  const avisos = itens.filter(({ it }) => /^aviso/i.test(it.titulo) && /grupo vip/i.test(it.titulo));
  const reels = posts.filter((p) => /reels/i.test(p.formato ?? ""));
  const gatilho = gatilhoDa(c);
  const feitosAntes = c.antes.filter((p) => c.feitos[p.id]).length;
  const n = String(numero).padStart(2, "0");

  // A arte pronta de cada dia de post: o primeiro post do Conteúdo daquele dia que já tem imagem.
  const arteDoDia = (d: string) => posts.find((p) => p.data === d && (p.imagens?.length ?? 0) > 0);
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const caminhos = doFeed.map(({ d }) => arteDoDia(d)?.imagens?.[0]?.path).filter((x): x is string => !!x);
    if (!caminhos.length) return;
    supabaseBrowser().storage.from("relatorios").createSignedUrls(caminhos, 3600)
      .then(({ data }) => setUrls(Object.fromEntries((data ?? []).filter((u) => u.path && u.signedUrl).map((u) => [u.path!, u.signedUrl as string]))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id, posts]);

  const fases = [
    { t: `${dm(c.inicio)} a ${dm(mais(c.inicio, 2))} · dias 1 a 3`, d: "Suspense só nos stories" },
    { t: `${dm(mais(c.inicio, 3))} · dia 4`, d: "Abertura: post, Reels e mensagem 1 no grupo" },
    { t: `${dm(mais(c.inicio, 4))} a ${dm(mais(c.inicio, 11))} · dias 5 a 12`, d: "Posts e Reels programados + mensagem 2" },
    { t: `${dm(mais(c.inicio, 12))} a ${dm(c.fim)} · últimos dias`, d: "Última chamada + mensagem 3" },
  ];

  return (
    <div className="cv" style={{ ["--cv-fundo" as string]: cores.fundo, ["--cv-texto" as string]: cores.texto, ["--cv-cor" as string]: cores.cor }}>
      <style>{CSS}</style>
      <section className="cv-pg">
        <div className="cv-head">
          <div>
            <p className="cv-rot">Campanha {n} · {dm(c.inicio)} a {dm(c.fim)}</p>
            <h2 className="cv-nome">{c.nome}</h2>
          </div>
          <span className="cv-n">{n}</span>
        </div>

        <div className="cv-g3">
          <div><b>A oferta</b>{c.chamada}</div>
          {gatilho && <div><b>O gatilho</b>“{gatilho}” em todo post: quem comenta recebe o convite do Grupo VIP.</div>}
          <div>
            <b>Antes de começar</b>{feitosAntes} de {c.antes.length} passos prontos.
            <button type="button" className="cv-link" onClick={() => irPara("antes")}>Ver o que falta →</button>
          </div>
        </div>

        {/* Campanha com cenário (janeiro/2027) tem o calendário próprio, dia a dia: o ritmo do 15D contradiria os posts. */}
        {!c.cenario && <>
          <p className="cv-rot">O Método 15D nesta campanha</p>
          <div className="cv-fases">{fases.map((f) => <div key={f.t}><b>{f.t}</b>{f.d}</div>)}</div>
        </>}

        {stories.length > 0 && <>
          <p className="cv-rot">Stories do suspense (deixe prontos de manhã)</p>
          <div className="cv-st">
            {stories.map(({ d, it }) => <div key={`${d}:${it.id}`}><small>{dm(d)} · {it.titulo.replace(/ do suspense/i, "")}</small>{semNotasCampanha(it.texto ?? "")}</div>)}
          </div>
        </>}

        {doFeed.length > 0 && <>
          <p className="cv-rot">Os posts do feed (programe todos de uma vez)</p>
          <div className="cv-feed">
            {doFeed.map(({ d, it }) => {
              const arte = arteDoDia(d);
              const url = arte?.imagens?.[0]?.path ? urls[arte.imagens[0].path] : "";
              const legenda = semNotasCampanha(it.texto ?? "");
              const [rotulo, titulo] = it.titulo.split(/:\s(.+)/);
              return (
                <div key={`${d}:${it.id}`} className="cv-post">
                  <div className="cv-cel">
                    <div className="cv-topo"><span className="cv-av">{(portal.loja || "L").slice(0, 1)}</span><b>{exibirLoja(portal.loja)}</b></div>
                    {url
                      ? <div className="cv-img"><img src={url} alt={`Arte pronta de ${dm(d)}`} />{(arte?.imagens?.length ?? 0) > 1 && <span className="cv-qt">1/{arte!.imagens!.length}</span>}</div>
                      : <div className="cv-img cv-vazio"><span>{fotoPedida(it.texto) ? <>Foto: {fotoPedida(it.texto)}</> : "A arte deste dia entra aqui"}</span></div>}
                    <p className="cv-leg"><b>{exibirLoja(portal.loja)}</b> {legenda}</p>
                  </div>
                  <div className="cv-info">
                    <span className="cv-tag">{dm(d)} · {rotulo}</span>
                    <h3>{titulo || it.titulo}</h3>
                    <p className="cv-mudo">{url ? "A arte pronta deste dia está no Conteúdo: baixe e programe com a legenda." : "A arte deste dia ainda não está pronta no Conteúdo. Use a foto indicada."}</p>
                    <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
                      <Copiar texto={legenda} rotulo="Copiar a legenda" />
                      {arte && <Link className="btn s peq" href={`/conteudo/post?id=${arte.id}&de=campanha`}>Abrir no Conteúdo</Link>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>}

        {reels.length > 0 && <>
          <p className="cv-rot">Os Reels: o roteiro e o vídeo de referência</p>
          <div className="cv-reels">
            {reels.map((p, i) => (
              <Link key={p.id} href={`/conteudo/post?id=${p.id}&de=campanha`} className="cv-reel">
                <span className="cv-tag">Reels {i + 1} · {dm(p.data)}</span>
                <h4>{limparTema(p.tema)}</h4>
                <span className="cv-mudo">Pode ser só a mão e a peça. Abrir o roteiro →</span>
              </Link>
            ))}
          </div>
        </>}

        {avisos.length > 0 && <>
          <p className="cv-rot">Grupo VIP: só {avisos.length} mensagens na campanha</p>
          {avisos.map(({ d, it }) => {
            const texto = semNotasCampanha(it.texto ?? "");
            return (
              <div key={`${d}:${it.id}`} className="cv-aviso">
                <span className="cv-tag">{dm(d)} · {it.titulo.replace(/^Aviso (\d+) do Grupo VIP · /i, "Mensagem $1 · ")}</span>
                <div className="cv-bolha">{texto}</div>
                <Copiar texto={texto} rotulo="Copiar a mensagem" />
              </div>
            );
          })}
          <p className="cv-mudo">Nos outros dias não precisa mandar nada. Se quiser, compartilhe no grupo o post do dia.</p>
        </>}

        <button type="button" className="btn s peq" style={{ marginTop: 18 }} onClick={() => irPara("semanas")}>Ver o passo a passo dia a dia ↓</button>
      </section>
    </div>
  );
}

/** Capa da área Campanhas: o mapa das campanhas no formato da apresentação das 15D. */
export function CampanhasMapa({ lista, hoje }: { lista: Campanha[]; hoje: string }) {
  return (
    <div className="cv" style={{ ["--cv-fundo" as string]: "#FBF8F4", ["--cv-texto" as string]: "#3A2A20", ["--cv-cor" as string]: "#7A5A43" }}>
      <style>{CSS}</style>
      <section className="cv-pg cv-capa">
        <span className="cv-faixa">Método 15D · {lista.length} {lista.length === 1 ? "campanha pronta" : "campanhas prontas"}</span>
        <h1>Uma campanha a cada<em>15 dias</em></h1>
        <p className="cv-frase">Cada campanha já vem com a oferta, os stories do suspense, os posts com legenda, os Reels com roteiro e as mensagens do Grupo VIP. Toque numa campanha para abrir.</p>
        <div className="cv-mapa">
          {lista.map((c, i) => {
            const agora = c.inicio <= hoje && c.fim >= hoje;
            return (
              <Link key={c.id} href={`/campanha?id=${c.id}`} className={agora ? "on" : ""}>
                <small>{String(i + 1).padStart(2, "0")} · {dm(c.inicio)} a {dm(c.fim)}</small>
                <b>{c.nome}</b>
                {agora ? <span className="cv-agora">agora</span> : c.fim < hoje ? <span className="cv-mudo">já aconteceu</span> : null}
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

const CSS = `
.cv{color:var(--cv-texto)}
.cv-pg{background:var(--cv-fundo);border:1px solid rgba(0,0,0,.08);border-radius:6px;padding:26px 22px 28px;margin:0 0 16px}
.cv-rot{font:600 10.5px 'Montserrat',sans-serif;letter-spacing:.26em;text-transform:uppercase;opacity:.7;margin:22px 0 10px}
.cv-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.cv-head .cv-rot{margin-top:0}
.cv-nome{font:700 28px/1.1 'Montserrat',sans-serif;text-transform:uppercase;letter-spacing:.03em;margin:0;color:var(--cv-cor)}
.cv-n{font:300 54px/1 'Montserrat',sans-serif;color:var(--cv-cor);opacity:.35}
.cv-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:18px 0 0}
.cv-g3>div{background:#fff;border:1px solid rgba(0,0,0,.08);padding:12px 14px;font-size: var(--fs-texto-p);color:#3A2A20}
.cv-g3 b,.cv-fases b{display:block;font:700 10px 'Montserrat',sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--cv-cor);margin-bottom:5px}
.cv-link{display:block;background:none;border:0;padding:0;margin-top:6px;color:var(--cv-cor);font:700 13px inherit;cursor:pointer;text-align:left}
.cv-fases{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.cv-fases>div{background:rgba(255,255,255,.6);border-left:3px solid var(--cv-cor);padding:10px 12px;font-size: var(--fs-apoio)}
.cv-st{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.cv-st>div{background:#2b1d17;color:#fff;border-radius:14px;padding:14px;font-size: var(--fs-texto-p);min-height:110px}
.cv-st small{display:block;font:600 9.5px 'Montserrat',sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#E3CAB2;margin-bottom:6px}
.cv-feed{display:grid;gap:14px}
.cv-post{display:grid;grid-template-columns:260px minmax(0,1fr);gap:18px;align-items:start;padding-top:14px;border-top:1px solid rgba(0,0,0,.08)}
.cv-cel{background:#fff;border:1px solid #ddd;border-radius:18px;overflow:hidden;color:#141414;box-shadow:0 6px 18px rgba(0,0,0,.08)}
.cv-topo{display:flex;align-items:center;gap:8px;padding:8px 10px;font-size: var(--fs-apoio)}
.cv-av{width:26px;height:26px;border-radius:50%;background:var(--cv-cor);color:#fff;display:grid;place-items:center;font:700 12px 'Montserrat',sans-serif}
.cv-img{position:relative;aspect-ratio:4/5;background:#f2ede7}
.cv-img img{width:100%;height:100%;object-fit:cover;display:block}
.cv-qt{position:absolute;top:8px;right:8px;background:rgba(0,0,0,.6);color:#fff;font-size: var(--fs-legenda);border-radius:10px;padding:1px 8px}
.cv-vazio{display:grid;place-items:center;text-align:center;padding:18px;border-top:1px dashed #ccc;border-bottom:1px dashed #ccc;font-size: var(--fs-apoio);color:#6b5a4e}
.cv-leg{font-size: var(--fs-apoio);line-height:1.45;padding:8px 10px 12px;margin:0;white-space:pre-line;max-height:150px;overflow:auto}
.cv-info h3{margin:4px 0 6px;font-size: var(--fs-cartao)}
.cv-tag{display:inline-block;font:600 10px 'Montserrat',sans-serif;letter-spacing:.14em;text-transform:uppercase;color:var(--cv-cor)}
.cv-mudo{font-size: var(--fs-apoio);opacity:.75;margin:0 0 10px}
.cv-reels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.cv-reel{display:block;background:#fff;border:1px solid rgba(0,0,0,.08);padding:12px 14px;color:#3A2A20;text-decoration:none}
.cv-reel h4{margin:4px 0 6px;font-size: var(--fs-texto)}
.cv-aviso{padding:12px 0;border-top:1px solid rgba(0,0,0,.08)}
.cv-bolha{background:#e7f6dd;color:#1f2a1a;border-radius:0 12px 12px 12px;padding:10px 14px;font-size: var(--fs-texto-p);margin:6px 0 8px;white-space:pre-line;max-width:520px}
.cv-capa{text-align:center;padding:34px 22px}
.cv-faixa{display:inline-block;font:600 10.5px 'Montserrat',sans-serif;letter-spacing:.3em;text-transform:uppercase;opacity:.7;padding-bottom:12px;border-bottom:1px solid rgba(0,0,0,.12);margin-bottom:22px}
.cv-capa h1{font:300 22px 'Montserrat',sans-serif;letter-spacing:.3em;text-transform:uppercase;margin:0}
.cv-capa h1 em{display:block;font:700 46px 'Montserrat',sans-serif;font-style:normal;letter-spacing:.06em;color:var(--cv-cor);margin-top:4px}
.cv-frase{max-width:520px;margin:16px auto 0;font-size: var(--fs-texto)}
.cv-mapa{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:22px;text-align:left}
.cv-mapa a{display:block;border:1px solid rgba(0,0,0,.1);background:#fff;padding:12px;color:#3A2A20;text-decoration:none;font-size: var(--fs-apoio)}
.cv-mapa a.on{border:2px solid var(--cv-cor)}
.cv-mapa small{font:600 9.5px 'Montserrat',sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--cv-cor)}
.cv-mapa b{display:block;font:700 15px 'Montserrat',sans-serif;margin:4px 0}
.cv-agora{font:700 10px 'Montserrat',sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--cv-cor)}
@media (max-width:760px){.cv-g3,.cv-reels{grid-template-columns:1fr}.cv-fases,.cv-st,.cv-mapa{grid-template-columns:1fr 1fr}.cv-post{grid-template-columns:1fr}.cv-cel{max-width:340px}.cv-nome{font-size: var(--fs-numero-p)}.cv-capa h1 em{font-size: var(--fs-numero-g)}}
`;
