"use client";

// As mensagens prontas que as vendedoras mandam (pós-venda, resgate, aniversário, missão da semana).
// O modelo do método é o ponto de partida; a loja ajusta a voz dela e salva. A vendedora usa sempre a versão atual.
// Cada mudança fica no registro (Quem mexeu nos acessos e nas mensagens).
import { useState } from "react";
import { useDados } from "@/lib/hub";
import { dataHora } from "@/lib/formato";
import { MENSAGENS_PRONTAS, buscarMensagens, exemplo, salvarMensagem, type TipoPronta } from "@/lib/area-equipe";

export function MensagensProntas({ portalId, loja }: { portalId: string; loja: string }) {
  const { dados, recarregar } = useDados(() => buscarMensagens(portalId), [portalId]);
  const [aberta, setAberta] = useState<TipoPronta | null>(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [salvando, setSalvando] = useState(false);
  if (!dados) return <p className="mudo">Carregando as mensagens…</p>;

  const salvar = async (tipo: TipoPronta, t: string, nota: string) => {
    setErro(""); setOk(""); setSalvando(true);
    try { await salvarMensagem(portalId, tipo, t); setOk(nota); setAberta(null); recarregar(); }
    catch (e) { setErro((e as Error).message); }
    finally { setSalvando(false); }
  };

  return (
    <div>
      <b className="titulo-serif" style={{ fontSize: "var(--fs-secao)" }}>Mensagens prontas do time</b>
      <p className="ajuda" style={{ margin: "4px 0 8px" }}>
        É o texto que aparece pronto no celular da vendedora. Escreva na voz da sua loja. {"{nome}"} vira o nome da cliente, {"{consultora}"} o nome de quem manda e {"{loja}"} o nome da loja.
      </p>
      {erro && <div className="aviso mb" role="alert" style={{ color: "var(--red)" }}>{erro}</div>}
      {ok && <div className="aviso ok mb" role="status">{ok}</div>}
      {MENSAGENS_PRONTAS.map((m) => {
        const daLoja = dados.find((x) => x.tipo === m.tipo);
        const atual = daLoja?.texto ?? m.padrao;
        const editando = aberta === m.tipo;
        return (
          <div key={m.tipo} style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}>
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              <span><b>{m.nome}</b> <span className={`selo ${daLoja ? "feito" : "andamento"}`}>{daLoja ? "da loja" : "modelo do método"}</span></span>
              {!editando && <button type="button" className="btn s peq" onClick={() => { setAberta(m.tipo); setTexto(atual); setErro(""); setOk(""); }}>Editar</button>}
            </div>
            <small className="mudo">{m.quando}{daLoja ? ` · ajustada por ${daLoja.atualizado_por ?? "alguém da loja"} em ${dataHora(daLoja.atualizado_em)}` : ""}</small>
            {editando ? (
              <form className="mt" onSubmit={(e) => { e.preventDefault(); salvar(m.tipo, texto, `Mensagem de ${m.nome.toLowerCase()} salva. A vendedora já vê a nova.`); }}>
                <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={4} style={{ width: "100%" }} maxLength={1200} aria-label={`Mensagem de ${m.nome}`} />
                <p className="ajuda" style={{ margin: "4px 0" }}>Como a vendedora vai ver: <i>{exemplo(texto, loja)}</i></p>
                <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
                  <button type="submit" className="btn p peq" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
                  <button type="button" className="btn s peq" onClick={() => setAberta(null)}>Cancelar</button>
                  {daLoja && <button type="button" className="link-loja" disabled={salvando} onClick={() => salvar(m.tipo, "", `Mensagem de ${m.nome.toLowerCase()} voltou ao modelo do método.`)}>Voltar ao modelo do método</button>}
                </div>
              </form>
            ) : <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{exemplo(atual, loja)}</p>}
          </div>
        );
      })}
    </div>
  );
}
