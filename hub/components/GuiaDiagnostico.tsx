"use client";

// O guia da reunião de diagnóstico (padrão novo, Parte C): página única de leitura rápida, na ordem em que a Camilla
// conduz a reunião de 1h30, no padrão dos diagnósticos que a Camilla já aprovou.
// modo "trabalho": a versão da reunião (falas, perguntas, "antes de entrar", sugestões marcadas "você decide").
// modo "loja": o diagnóstico liberado no portal da loja (sem falas, perguntas nem notas internas).
import type { Guia, Indicador } from "@/lib/diagnostico-preparo";
import { mesCurto } from "@/lib/diagnostico-base";

const SELO: Record<string, [string, string]> = { forte: ["feito", "Mais forte"], medio: ["alerta", "Médio"], fraco: ["erro", "Mais fraco"] };
const NIVEL: Record<string, string> = { ok: "feito", atencao: "alerta", critico: "erro" };
const reais = (n: number | null) => (n == null ? "—" : `R$ ${Math.round(n).toLocaleString("pt-BR")}`);
const num = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR"));
const mes = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? mesCurto(m) : m);

function Fala({ t }: { t: string }) {
  const limpo = t.trim().replace(/^[“"]|[”"]$/g, "");
  return <div style={{ borderLeft: "3px solid var(--orange)", padding: "4px 0 4px 12px", margin: "8px 0", fontStyle: "italic" }}>“{limpo}”</div>;
}
function Lista({ itens, num: numerada }: { itens: string[]; num?: boolean }) {
  if (!itens?.length) return null;
  const Tag = numerada ? "ol" : "ul";
  return <Tag style={{ margin: "4px 0 8px", paddingLeft: 20 }}>{itens.map((x, i) => <li key={i} style={{ marginBottom: 4 }}>{x}</li>)}</Tag>;
}
function Kpis({ xs }: { xs: Indicador[] }) {
  if (!xs?.length) return null;
  return (
    <div className="grade g4 mb" style={{ gap: 10 }}>
      {xs.map((k, i) => (
        <div key={i} className="kpi" style={{ padding: 12 }}>
          <small className="mudo">{k.rotulo}</small>
          <b >{k.valor}</b>
          {k.detalhe && <span className={`selo ${NIVEL[k.nivel] ?? "espera"}`} style={{ marginTop: 4 }}>{k.detalhe}</span>}
          {k.fonte && <small className="mudo" style={{ display: "block", marginTop: 4 }}>Fonte: {k.fonte}</small>}
        </div>
      ))}
    </div>
  );
}
function Secao({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
  return <section id={id} style={{ margin: "0 0 32px", scrollMarginTop: 70 }}><h2 style={{ marginBottom: 10 }}>{titulo}</h2>{children}</section>;
}

export function GuiaDiagnostico({ g, modo, escolhido }: { g: Guia; modo: "trabalho" | "loja"; escolhido?: { gargalo: string; alavanca: string } | null }) {
  const trabalho = modo === "trabalho";
  const v = g.numeros?.vendas;
  const maior = Math.max(1, ...(v?.meses ?? []).map((m) => m.liquido ?? 0));
  const SECOES: [string, string, boolean][] = [
    ["resumo", "Resumo", true], ["raiox", "Raio-X", true], ["numeros", "Números", true], ["roteiro", "Roteiro 1h30", trabalho],
    ["mapa", "Mapa de Ouro", true], ["missoes", "Missões", true], ["instagram", "Instagram", true], ["perguntas", "Perguntas", trabalho],
    ["depois", "Depois", true], ["falta", "O que falta", true],
  ];
  const sugestao = trabalho && !escolhido;
  return (
    <div style={{ maxWidth: 880 }}>
      <header style={{ padding: "8px 0" }}>
        <small className="mudo" style={{ letterSpacing: ".08em", textTransform: "uppercase" }}>{trabalho ? "Diagnóstico · guia da reunião" : "Seu diagnóstico"}</small>
        <h1 style={{ margin: "4px 0" }}>{g.cabecalho?.loja}{g.cabecalho?.dona ? ` · ${g.cabecalho.dona}` : ""}</h1>
        {g.cabecalho?.descricao && <p className="mudo" style={{ marginTop: 4 }}>{g.cabecalho.descricao}</p>}
      </header>
      <nav aria-label="Seções" className="chips" style={{ position: "sticky", top: 0, zIndex: 5, background: "var(--bg)", padding: "8px 0", marginBottom: 16, overflowX: "auto", flexWrap: "nowrap" }}>
        {SECOES.filter((s) => s[2]).map(([id, rot]) => <a key={id} className="chip" href={`#${id}`}>{rot}</a>)}
      </nav>

      <Secao id="resumo" titulo={trabalho ? "1 · Resumo para entrar na sala" : "Resumo"}>
        <div className="card mb" style={{ background: "var(--soft)" }}><p style={{ fontSize: "var(--fs-secao)", lineHeight: 1.3, margin: 0, fontWeight: 600 }}>“{g.resumo?.frase?.replace(/^[“"]|[”"]$/g, "")}”</p></div>
        <div className="card mb">
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {g.resumo?.alivio?.texto && <li><b>Alívio:</b> {g.resumo.alivio.texto}{(g.resumo.alivio.declarado || g.resumo.alivio.real) && <small className="mudo"> (declarado: {g.resumo.alivio.declarado || "—"} · real: {g.resumo.alivio.real || "—"})</small>}</li>}
            {g.resumo?.trava && <li><b>O que trava:</b> {g.resumo.trava}</li>}
            {g.resumo?.ativo && <li><b>O ativo mais forte:</b> {g.resumo.ativo}</li>}
            {!!g.resumo?.atencao?.length && <li><b>Pontos de atenção:</b> {g.resumo.atencao.join(" · ")}</li>}
            {!!g.resumo?.palavras?.length && <li><b>{trabalho ? "Palavras dela" : "Suas palavras"}:</b> {g.resumo.palavras.map((p, i) => <span key={i}>“{p.citacao.replace(/^[“"]|[”"]$/g, "")}”{p.fonte && <small className="mudo"> ({p.fonte})</small>}{i < g.resumo.palavras.length - 1 ? ", " : ""}</span>)}</li>}
            <li>
              <b>Gargalo{sugestao ? " sugerido" : ""}:</b> {escolhido?.gargalo || `${g.resumo?.gargalo?.pilar}: ${g.resumo?.gargalo?.tema}`}{" "}
              · <b>Alavanca:</b> {escolhido?.alavanca || g.resumo?.alavanca?.tipo}
              {trabalho && g.resumo?.alternativa?.tema && <> · <b>Alternativa de gargalo:</b> {g.resumo.alternativa.tema}</>}
              {sugestao && <span className="selo espera" style={{ marginLeft: 6 }}>sugestão · você decide</span>}
            </li>
          </ul>
        </div>
        {trabalho && !!g.resumo?.antes_de_entrar?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>Antes de entrar</h3><Lista itens={g.resumo.antes_de_entrar} /></div>}
      </Secao>

      <Secao id="raiox" titulo={trabalho ? "2 · Raio-X: as 4 notas" : "Raio-X: as 4 notas"}>
        <div className="grade g4 mb" style={{ gap: 10 }}>
          {(g.raiox?.pilares ?? []).map((p) => (
            <div key={p.pilar} className="card" style={{ margin: 0 }}>
              <span className={`selo ${SELO[p.selo]?.[0] ?? "espera"}`}>{SELO[p.selo]?.[1] ?? p.selo}</span>
              <div style={{ fontSize: "var(--fs-numero)", fontWeight: 600, lineHeight: 1.1, margin: "6px 0" }}>{String(p.nota).replace(".", ",")}</div>
              <h3 style={{ margin: "0 0 6px" }}>{p.pilar}</h3>
              <p style={{ margin: "0 0 6px" }}><small><b>Faz bem:</b> {p.bem}</small></p>
              <p style={{ margin: 0 }}><small><b>Fraco:</b> {p.fraco}</small></p>
            </div>
          ))}
        </div>
        {!!g.raiox?.faz_bem?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>{trabalho ? "O que ela faz bem (diga primeiro)" : "O que você já faz bem"}</h3><Lista itens={g.raiox.faz_bem} /></div>}
        {g.raiox?.ponto_fraco && <div className="card mb"><h3 style={{ marginTop: 0 }}>Ponto fraco principal</h3><p style={{ margin: 0 }}>{g.raiox.ponto_fraco}</p></div>}
      </Secao>

      <Secao id="numeros" titulo={trabalho ? "3 · Números que provam" : "Números que provam"}>
        {v && !!v.meses?.length && (
          <div className="card mb">
            <h3 style={{ marginTop: 0 }}>{v.titulo || "Vendas mês a mês"}</h3>
            <div role="img" aria-label="Vendas líquidas por mês" style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 170, padding: "8px 4px 0" }}>
              {v.meses.map((m) => (
                <div key={m.mes} style={{ flex: 1, minWidth: 0, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", fontSize: "var(--fs-legenda)" }}>
                  <b style={{ fontSize: "var(--fs-legenda)", marginBottom: 3 }}>{m.liquido == null ? "—" : (m.liquido / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</b>
                  <i style={{ display: "block", width: "100%", minHeight: 2, borderRadius: "4px 4px 0 0", height: `${Math.round(((m.liquido ?? 0) / maior) * 100)}%`, background: m.liquido == null ? "var(--line)" : "var(--grad, var(--orange))" }} />
                  <span className="mudo">{mes(m.mes)}</span>
                </div>
              ))}
            </div>
            <small className="mudo">Em R$ mil.{v.resumo ? ` ${v.resumo}` : ""}</small>
            {v.fonte && <p className="mudo" style={{ margin: "4px 0 0" }}><small>Fonte: {v.fonte}</small></p>}
          </div>
        )}
        {v && !!v.meses?.length && (
          <div className="tabela-wrap mb"><table className="tabela">
            <thead><tr><th>Mês</th><th>Líquido</th><th>Peças</th><th>Vendas</th><th>Preço médio</th><th>Observação</th></tr></thead>
            <tbody>{v.meses.map((m) => <tr key={m.mes}><td>{mes(m.mes)}</td><td>{reais(m.liquido)}</td><td>{num(m.pecas)}</td><td>{num(m.vendas)}</td><td>{reais(m.preco_medio)}</td><td>{m.obs}</td></tr>)}</tbody>
          </table></div>
        )}
        {v && <Kpis xs={v.indicadores} />}
        {!!v?.leitura?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>O que as vendas mostram</h3><Lista itens={v.leitura} /></div>}
        {g.numeros?.estoque && (g.numeros.estoque.indicadores?.length > 0 || g.numeros.estoque.leitura?.length > 0) && <>
          <h3>Estoque</h3>
          <Kpis xs={g.numeros.estoque.indicadores} />
          {!!g.numeros.estoque.leitura?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>O que o estoque mostra</h3><Lista itens={g.numeros.estoque.leitura} /></div>}
          {g.numeros.estoque.compra_saude && <div className="card mb"><h3 style={{ marginTop: 0 }}>Compra × saúde do estoque</h3><p style={{ margin: 0 }}>{g.numeros.estoque.compra_saude}</p>{trabalho && g.numeros.estoque.frase && <Fala t={g.numeros.estoque.frase} />}</div>}
          {g.numeros.estoque.fonte && <p className="mudo"><small>Fonte: {g.numeros.estoque.fonte}</small></p>}
        </>}
        {g.numeros?.crediario?.central && <>
          <h3>Crediário em números</h3>
          <div className="tabela-wrap mb"><table className="tabela"><thead><tr><th>Item</th><th>Dado</th><th>Fonte</th></tr></thead>
            <tbody>{g.numeros.crediario.linhas.map((l, i) => <tr key={i}><td>{l.item}</td><td><b>{l.dado}</b></td><td><small className="mudo">{l.fonte}</small></td></tr>)}</tbody></table></div>
          {g.numeros.crediario.leitura && <p>{g.numeros.crediario.leitura}</p>}
        </>}
      </Secao>

      {trabalho && (
        <Secao id="roteiro" titulo="4 · Roteiro da reunião (1h30)">
          {(g.roteiro ?? []).map((b, i) => (
            <div key={i} className="card mb" style={{ display: "grid", gridTemplateColumns: "minmax(70px, 90px) 1fr", gap: 14 }}>
              <div><b style={{ color: "var(--orange)" }}>{b.tempo}</b><br /><small className="mudo">{b.bloco}</small></div>
              <div>{(b.falas ?? []).map((f, j) => <Fala key={j} t={f} />)}{b.nota && <p className="mudo" style={{ margin: "6px 0 0" }}><small>{b.nota}</small></p>}</div>
            </div>
          ))}
        </Secao>
      )}

      <Secao id="mapa" titulo={trabalho ? "5 · Mapa de Ouro" : "Mapa de Ouro"}>
        <div className="card mb" style={{ background: "var(--soft)" }}>{/* A frase é uma só: a do resumo (o Mapa não guarda cópia). */}<h3 style={{ marginTop: 0 }}>Frase do diagnóstico</h3><p style={{ margin: 0, fontWeight: 600 }}>“{(g.resumo?.frase ?? "").replace(/^[“"]|[”"]$/g, "")}”</p></div>
        <div className="card mb">
          <h3 style={{ marginTop: 0 }}>Resultado Nº 1</h3>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li><b>Pilar:</b> {g.mapa?.resultado?.pilar}</li>
            <li><b>Números que provam:</b> {g.mapa?.resultado?.numeros}</li>
            <li><b>Hoje:</b> {g.mapa?.resultado?.hoje}</li>
            <li><b>Meta em 90 dias:</b> {g.mapa?.resultado?.meta}{trabalho && !/calibrar/i.test(g.mapa?.resultado?.meta ?? "") && <i> (a calibrar pela Camilla)</i>}</li>
          </ul>
        </div>
        <div className="card mb"><h3 style={{ marginTop: 0 }}>{g.mapa?.solucao?.titulo || "Rascunho da solução"}{trabalho && <span className="selo espera" style={{ marginLeft: 6 }}>sugestão do agente · você decide</span>}</h3><Lista itens={g.mapa?.solucao?.passos ?? []} num />
          {trabalho && !!g.mapa?.decisoes?.length && <><b>Decidir ao vivo com ela:</b><Lista itens={g.mapa.decisoes} /></>}
        </div>
        {g.mapa?.rapido && <div className="card mb"><h3 style={{ marginTop: 0 }}>Resultado rápido{trabalho && <span className="selo espera" style={{ marginLeft: 6 }}>sugestão do agente · você decide</span>}</h3><p style={{ margin: 0 }}>{g.mapa.rapido}</p>{trabalho && g.mapa.alternativa && <p className="mudo" style={{ margin: "6px 0 0" }}><small><b>Alternativa de gargalo:</b> {g.mapa.alternativa}</small></p>}</div>}
      </Secao>

      <Secao id="missoes" titulo={trabalho ? "6 · As 2 missões da primeira semana" : "As 2 missões da primeira semana"}>
        {trabalho && <p className="ajuda" style={{ marginTop: 0 }}><span className="selo espera">sugestão do agente · você decide</span> Missões, responsáveis e prazos saem da reunião com ela.</p>}
        <div className="grade g2 mb" style={{ gap: 10 }}>
          {(g.missoes?.itens ?? []).map((m, i) => (
            <div key={i} className="card" style={{ margin: 0 }}>
              <span className={`selo ${m.tipo === "correcao" ? "alerta" : "feito"}`}>{m.tipo === "correcao" ? "Correção · gargalo" : "Aceleração · alavanca"}</span>
              <p style={{ margin: "6px 0" }}><b>{m.titulo}</b></p>
              <Lista itens={m.passos} num />
              <small className="mudo">{m.responsavel}{m.prazo ? ` · ${m.prazo}` : ""}</small>
            </div>
          ))}
        </div>
        {trabalho && !!g.missoes?.filtro?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>Filtro anti-excesso</h3><Lista itens={g.missoes.filtro} /></div>}
      </Secao>

      <Secao id="instagram" titulo={trabalho ? "7 · Instagram e referências" : "Instagram e referências"}>
        <div className="card mb">
          {g.instagram?.perfil && <p><b>{g.instagram.perfil}</b>{g.instagram.numeros ? ` · ${g.instagram.numeros}` : ""}</p>}
          {g.instagram?.reagiu && <p><b>O que mais reagiu:</b> {g.instagram.reagiu}</p>}
          {g.instagram?.padroes && <p><b>Padrões:</b> {g.instagram.padroes}</p>}
          {g.instagram?.referencias && <p><b>Referências e concorrentes:</b> {g.instagram.referencias}</p>}
          {g.instagram?.visao && <p style={{ marginBottom: 0 }}><b>{trabalho ? "A visão dela" : "A sua visão"}:</b> {g.instagram.visao}</p>}
          {g.instagram?.fonte && <p className="mudo" style={{ margin: "6px 0 0" }}><small>Fonte: {g.instagram.fonte}</small></p>}
        </div>
      </Secao>

      {trabalho && (
        <Secao id="perguntas" titulo="8 · Perguntas para fazer ao vivo">
          {!!g.perguntas?.gargalo?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>Do gargalo</h3><Lista itens={g.perguntas.gargalo} num /></div>}
          {!!g.perguntas?.alternativo?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>Do tema alternativo (para decidir se vira gargalo)</h3><Lista itens={g.perguntas.alternativo} num /></div>}
          {!!g.perguntas?.dados?.length && <div className="card mb"><h3 style={{ marginTop: 0 }}>Para esclarecer os dados</h3><Lista itens={g.perguntas.dados} num /></div>}
        </Secao>
      )}

      <Secao id="depois" titulo={trabalho ? "9 · Estacionamento: o que fica para depois" : "O que fica para depois"}>
        {trabalho && <p className="ajuda" style={{ marginTop: 0 }}><span className="selo espera">sugestão do agente · você decide</span></p>}
        <div className="tabela-wrap mb"><table className="tabela"><thead><tr><th>Tema</th><th>Quando</th><th>Por que vem depois</th></tr></thead>
          <tbody>{(g.estacionamento ?? []).map((x, i) => <tr key={i}><td>{x.tema}</td><td>{x.quando}</td><td>{x.porque}</td></tr>)}</tbody></table></div>
      </Secao>

      <Secao id="falta" titulo={trabalho ? "10 · O que falta (e para que serve)" : "O que ainda falta (e para que serve)"}>
        {trabalho && !!g.falta?.nao_lidos?.length && <div className="card mb"><b>Arquivos que não foram lidos:</b><Lista itens={g.falta.nao_lidos} /></div>}
        <div className="tabela-wrap mb"><table className="tabela"><thead><tr><th>O que falta</th><th>Para que serve</th></tr></thead>
          <tbody>{(g.falta?.itens ?? []).map((x, i) => <tr key={i}><td>{x.item}</td><td>{x.para_que}</td></tr>)}</tbody></table></div>
      </Secao>
      {g.rodape && <p className="mudo"><small>{g.rodape}</small></p>}
    </div>
  );
}
