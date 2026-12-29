"use client";

// Aprovar a campanha: a campanha inteira com a visão do livro, o Antes e as Semanas, e a resposta ponto a ponto
// (aprovo, não dá, valor). Vale antes da liberação; aqui não há botão de copiar, porque ainda existe [valor] em aberto.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { LivroDaCampanha } from "@/components/LivroDaCampanha";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { abrirAprovacao, enviarAprovacao, respondidos, responderPonto, temAberto, type Aprovacao, type Ponto, type Resposta } from "@/lib/campanha-aprovacao";
import { semanasDaCampanha, type Campanha } from "@/lib/campanha";

type Aba = "campanha" | "antes" | "semanas" | "aprovar";
const dm = (d: string) => dataCurta(d).slice(0, 5);
const diaDaSemana = (d: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long" }).format(new Date(`${d}T12:00:00Z`));

export default function AprovarCampanha() {
  const { portal, equipe, comoLoja, comoEnvios } = usePortal();
  const [q] = useState(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search));
  const { dados } = useDados(async () => ({ a: await abrirAprovacao(portal.id, q.get("id")) }), [portal.id]);
  const [aba, setAba] = useState<Aba>(() => { const x = q.get("aba"); return x === "antes" || x === "semanas" || x === "aprovar" ? x : "campanha"; });
  const [respostas, setRespostas] = useState<Record<string, Resposta> | null>(null);
  const [enviada, setEnviada] = useState<string | null>(null);
  if (!dados) return <Carregando />;
  if (!dados.a) return <><Titulo titulo="Aprovar a campanha" voltar={{ href: "/inicio", rotulo: "Início" }} /><div className="card"><p className="mudo" style={{ margin: 0 }}>Nenhuma campanha esperando a sua aprovação agora.</p></div></>;
  // Em "ver como link gerencial" a equipe confere a tela de quem só lê.
  const a: Aprovacao = { ...dados.a, respostas: respostas ?? dados.a.respostas, enviada_em: enviada ?? dados.a.enviada_em, pode_responder: dados.a.pode_responder && comoEnvios !== "g" };
  const c = a.campanha;
  const feitos = respondidos(a), total = a.pontos.length;
  const ir = (x: Aba) => { setAba(x); window.scrollTo({ top: 0 }); };
  const quadro = <Pontos a={a} mudou={setRespostas} enviou={setEnviada} />;
  return (
    <div className="ap-pagina">
      <style>{CSS}</style>
      <Titulo titulo={c.nome} aba="Aprovar a campanha" voltar={{ href: "/inicio", rotulo: "Início" }}
        sub={<>{dm(c.inicio)} a {dm(c.fim)} · {c.status === "liberada" ? "campanha liberada" : `${feitos} de ${total} pontos respondidos`}</>} />
      {equipe && !comoLoja && !a.aberta && <div className="aviso mb">Só a equipe vê esta página. A loja ainda não abre.</div>}
      {c.status === "liberada" && <div className="aviso ok mb">A campanha já está liberada. <Link className="link-loja" href={`/campanha?id=${c.id}`}>Abrir a campanha</Link></div>}
      <div className="ap-abas" role="tablist">
        {([["campanha", "Campanha"], ["antes", "Antes"], ["semanas", "Semanas"], ["aprovar", `Aprovar ${feitos}/${total}`]] as [Aba, string][]).map(([id, r]) => (
          <button key={id} type="button" role="tab" aria-selected={aba === id} className={`aba-c${aba === id ? " on" : ""}`} onClick={() => ir(id)}>{r}</button>
        ))}
      </div>
      {aba === "campanha" && <LivroDaCampanha paginas={a.livro} fim={quadro} />}
      {aba === "antes" && <Antes c={c} />}
      {aba === "semanas" && <Semanas c={c} />}
      {aba === "aprovar" && quadro}
      {(aba === "antes" || aba === "semanas") && <button type="button" className="btn p mt" onClick={() => ir("aprovar")}>Responder os {total} pontos</button>}
    </div>
  );
}

/** O texto com os [colchetes] em destaque: é o que ainda depende de decisão. */
function Marcado({ t }: { t: string }) {
  return <>{t.split(/(\*\*[^*]+\*\*|\[[^\]]+\])/g).map((p, i) => p.startsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith("[") ? <mark key={i}>{p}</mark> : p)}</>;
}

function Antes({ c }: { c: Aprovacao["campanha"] }) {
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>O que fica pronto antes de abrir</h3>
      <p className="ajuda">São {c.antes.length} passos. Depois da aprovação, o time marca cada um aqui no Hub.</p>
      {c.antes.map((p, i) => (
        <div key={p.id} className="passo-c">
          <span className="num-c" style={{ cursor: "default" }}>{i + 1}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{p.titulo}</b>
            <div className="mudo" style={{ fontSize: "var(--fs-apoio)", marginTop: 2 }}>{p.ate && <b style={{ color: "var(--red)" }}>Até {p.ate}. </b>}<Marcado t={p.texto ?? ""} /></div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Semanas({ c }: { c: Aprovacao["campanha"] }) {
  const semanas = semanasDaCampanha(c as unknown as Campanha);
  const [n, setN] = useState(1);
  const s = semanas.find((x) => x.n === n) ?? semanas[0];
  const foco = c.dias[`semana-${s.n}`]?.destaque;
  return (
    <>
      <div className="chips mb" role="group" aria-label="Semanas">
        {semanas.map((x) => <button key={x.n} type="button" className={`chip ${x.n === s.n ? "escolhido" : ""}`} aria-pressed={x.n === s.n} onClick={() => setN(x.n)}>Semana {x.n}<small className="mudo" style={{ marginLeft: 6 }}>{dm(x.ini)}</small></button>)}
      </div>
      {foco && <div className="ap-foco"><Marcado t={foco} /></div>}
      {s.dias.map((d) => {
        const dia = c.dias[d];
        if (!dia?.itens?.length && !dia?.destaque) return null;
        return (
          <div key={d} className="card mb">
            <div className="secao" style={{ margin: "0 0 4px", textTransform: "capitalize" }}>{diaDaSemana(d)}, {dm(d)}</div>
            {dia.destaque && <div style={{ fontSize: "var(--fs-texto-p)", marginBottom: 4 }}><Marcado t={dia.destaque} /></div>}
            {(dia.itens ?? []).map((it) => (
              <details key={it.id} className="ap-item">
                <summary><span><Marcado t={it.titulo} /></span><small className={temAberto(`${it.titulo} ${it.texto ?? ""}`) ? "ap-falta" : "mudo"}>{temAberto(`${it.titulo} ${it.texto ?? ""}`) ? "falta decidir" : "texto pronto"}</small></summary>
                <div className="ap-texto"><Marcado t={it.texto ?? ""} /></div>
              </details>
            ))}
          </div>
        );
      })}
    </>
  );
}

function Pontos({ a, mudou, enviou }: { a: Aprovacao; mudou: (r: Record<string, Resposta>) => void; enviou: (em: string) => void }) {
  const grupos = useMemo(() => [...new Set(a.pontos.map((p) => p.grupo))], [a.pontos]);
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);
  const faltam = a.pontos.filter((p) => !a.respostas[p.n]?.r);
  const enviar = async () => {
    setErro(""); setIndo(true);
    try { enviou(await enviarAprovacao(a.campanha.id)); } catch (e) { setErro((e as Error).message); }
    setIndo(false);
  };
  return (
    <section className="ap-quadro" id="aprovacao">
      <p className="ap-olho">Aprovação</p>
      <h2>O que aprova <span>e o que não dá</span></h2>
      <p>{a.pode_responder ? "Tudo aqui é sugestão. Marque o que aprova, sinalize o que a loja não consegue executar e escreva o valor onde precisa. Cada resposta fica salva na hora." : a.campanha.status === "liberada" ? "As respostas desta campanha." : "Quem responde é o responsável pela loja. Aqui você acompanha o que já foi decidido."}</p>
      {grupos.map((g) => (
        <div key={g}>
          <h3 className="ap-grupo">{g}</h3>
          {a.pontos.filter((p) => p.grupo === g).map((p) => <UmPonto key={p.n} id={a.campanha.id} p={p} resp={a.respostas[p.n]} pode={a.pode_responder} mudou={mudou} />)}
        </div>
      ))}
      {erro && <div className="aviso mt">{erro}</div>}
      {a.pode_responder && (
        <div className="mt">
          {a.enviada_em && <div className="aviso ok mb">Respostas enviadas para a Camilla em {dataCurta(a.enviada_em)}. Se mudar alguma, ela também vê.</div>}
          {!a.enviada_em && <button type="button" className="btn p" disabled={indo || faltam.length > 0} onClick={enviar}>{indo ? "Enviando…" : "Enviar para a Camilla"}</button>}
          {!a.enviada_em && faltam.length > 0 && <p className="ajuda">Falta responder: {faltam.map((p) => p.n).join(", ")}.</p>}
        </div>
      )}
    </section>
  );
}

function UmPonto({ id, p, resp, pode, mudou }: { id: string; p: Ponto; resp?: Resposta; pode: boolean; mudou: (r: Record<string, Resposta>) => void }) {
  const [obs, setObs] = useState(resp?.obs ?? "");
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const r = resp?.r ?? "";
  const gravar = async (novo: Resposta["r"], texto: string) => {
    setEstado("salvando");
    try { mudou(await responderPonto(id, p.n, novo, texto)); setEstado("salvo"); } catch { setEstado("erro"); }
  };
  return (
    <div className={`ap-ponto${r ? ` ${r}` : ""}`} data-ponto={p.n}>
      <span className="ap-n">{p.n}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b>{p.titulo}</b>
        <div className="mudo">{p.proposta}</div>
        {pode ? (
          <>
            <div className="ap-botoes">
              {([["aprovo", "Aprovo"], ["nao_da", "Não dá"]] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={r === v} className={r === v ? "on" : ""} disabled={estado === "salvando"} onClick={() => gravar(r === v ? "" : v, obs)}>{t}</button>)}
            </div>
            <label className="ap-obs">{p.pede || (r === "nao_da" ? "O que não dá e o que daria" : "Observação, se quiser")}
              <textarea rows={2} value={obs} onChange={(e) => { setObs(e.target.value); setEstado(""); }} onBlur={() => { if (obs.trim() !== (resp?.obs ?? "")) gravar(r, obs); }} />
            </label>
            <small role="status" className={estado === "erro" ? "ap-falta" : "mudo"}>
              {estado === "salvando" ? "Salvando…" : estado === "erro" ? <>Não salvou. <button type="button" className="link-loja" onClick={() => gravar(r, obs)}>Tentar de novo</button></> : estado === "salvo" ? "Salvo" : r === "aprovo" && p.pede && !obs.trim() ? "Falta preencher o campo acima." : ""}
            </small>
          </>
        ) : (
          <div className="ap-lido">{r === "aprovo" ? "Aprovado" : r === "nao_da" ? "Não dá" : "Sem resposta ainda"}{resp?.obs ? ` · ${resp.obs}` : ""}</div>
        )}
      </div>
    </div>
  );
}

const CSS = `
.ap-abas{display:flex;gap:6px;margin:4px 0 14px;position:sticky;top:0;z-index:5;background:var(--bg);padding:8px 0}
.ap-abas .aba-c{flex:1 1 auto;padding:11px 8px}
.ap-pagina .chip.escolhido small{color:inherit}
.ap-pagina mark{background:#FFE68A;color:#252421;padding:0 3px;border-radius:3px}
.ap-foco{background:var(--soft);border-radius:14px;padding:14px 16px;margin-bottom:12px;line-height:1.5}
.ap-item{border-top:1px solid var(--line);padding:11px 0}
.ap-item summary{display:flex;gap:10px;justify-content:space-between;align-items:baseline;cursor:pointer;font-weight:600;list-style:none}
.ap-item summary::-webkit-details-marker{display:none}
.ap-item summary small{flex:none;font-weight:500}
.ap-item summary small::after{content:" ▸"}.ap-item[open] summary small::after{content:" ▾"}
.ap-texto{white-space:pre-line;overflow-wrap:anywhere;background:var(--soft);border-radius:12px;padding:12px 14px;margin-top:10px;line-height:1.55}
.ap-falta{color:var(--red)}
.ap-quadro{background:#FBFAF7;color:#252421;border:1px solid #E4DDD1;border-radius:18px;padding:26px 20px}
.ap-quadro .mudo{color:#5D5A53}
.ap-olho{margin:0 0 8px;font-weight:600;color:#5D5A53}
.ap-quadro h2{margin:0 0 10px;font-size:26px;line-height:1.15;color:#020A6D}.ap-quadro h2 span{font-weight:300}
.ap-grupo{background:#020A6D;color:#fff;font-size:15px;margin:22px 0 0;padding:9px 14px;border-radius:10px}
.ap-ponto{display:flex;gap:12px;padding:16px 2px;border-bottom:1px solid #DDD6CA;line-height:1.45}
.ap-n{flex:0 0 28px;font-weight:800;font-size:20px;color:#020A6D;line-height:1.15}
.ap-botoes{display:flex;gap:8px;margin:10px 0}
.ap-botoes button{flex:1;max-width:170px;min-height:44px;border:2px solid #020A6D;background:#fff;color:#020A6D;border-radius:12px;font:inherit;font-weight:700;cursor:pointer}
.ap-botoes button.on{background:#020A6D;color:#fff}
.ap-ponto.nao_da .ap-botoes button.on{background:var(--alerta);border-color:var(--alerta)}
.ap-obs{display:block;font-size:14px;font-weight:600}
.ap-obs textarea{display:block;width:100%;margin-top:5px;font:inherit;font-size:16px;font-weight:400;background:#fff;color:#252421;border:1px solid #CFC7B9;border-radius:10px;padding:9px 11px}
.ap-lido{margin-top:8px;font-weight:600;color:#020A6D;overflow-wrap:anywhere}
`;
