"use client";

// Conversas da equipe: o canal interno só da Camilla e da CS, por loja. Cada mensagem vira lembrete, pendência, combinado ou contato.
import { avisar } from "@/components/Confirmar";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { dataCurta, dataHora, hoje } from "@/lib/formato";
import { AcoesDaMensagem } from "@/components/AcoesDaMensagem";
import { ConfirmarReuniao } from "@/components/ConfirmarReuniao";
import { AnexoDaMensagem } from "@/components/AnexoDaMensagem";
import { converterMensagem, donoPadrao, nasceConvertida, palpiteTipo, prazoPadrao } from "@/lib/demandas";
import { agruparLembretes, tituloDoGrupo } from "@/lib/lembretes-grupo";
import { TIPOS_CONVERSA, abertasPorLoja, buscarLembretes, buscarMensagens, buscarPessoas, enviarMensagem, marcarLembrete, type TipoConversa } from "@/lib/conversas";
import { exibirLoja } from "@/lib/nome-loja";

type LojaLista = { id: string; loja: string };

export default function ConversasDaEquipe() {
  const { userId, nome, conversas } = useEquipe();
  const [loja, setLoja] = useState<string>("geral");
  const [texto, setTexto] = useState("");
  const [tipo, setTipo] = useState<TipoConversa>("Alinhamento");
  const [para, setPara] = useState("");
  useEffect(() => { document.title = "Conversas da equipe · magnética.hub"; }, []);
  const { dados: base } = useDados(async () => {
    const [{ data: lojas }, pessoas] = await Promise.all([supabaseBrowser().from("portais").select("id, loja").eq("ativo", true).order("loja"), buscarPessoas()]);
    return { lojas: (lojas ?? []) as LojaLista[], pessoas };
  }, []);
  const { dados: abertas, recarregar: recarregarAbertas } = useDados(() => abertasPorLoja(), []);
  const { dados: msgs, recarregar: recarregarMsgs } = useDados(() => buscarMensagens(loja === "geral" ? null : loja), [loja]);
  const { dados: lembretes, recarregar: recarregarLembretes } = useDados(() => buscarLembretes(null), []);
  if (!conversas) return <div className="card mudo">Este espaço é só da Camilla e da CS.</div>;
  if (!base || !msgs || !lembretes) return <Carregando />;
  const nomeLoja = (id: string | null) => { if (!id) return "Geral"; const n = base.lojas.find((l) => l.id === id)?.loja; return n ? exibirLoja(n) : "Loja"; };
  const pessoa = (id: string | null) => base.pessoas.find((p) => p.id === id)?.nome.split(" ")[0] ?? null;
  const tudo = () => { recarregarMsgs(); recarregarAbertas(); recarregarLembretes(); };
  const enviar = async () => {
    if (!texto.trim()) return;
    try {
      const portal = loja === "geral" ? null : loja;
      const por = { id: userId, nome: nome.split(" ")[0] };
      const id = await enviarMensagem(portal, tipo, texto, por, para || null);
      // Pedido que se repete (acesso, suporte), urgente ou "Pedido" já nasce como solicitação, com dono e prazo.
      if (portal && (tipo === "Pedido" || nasceConvertida(texto, tipo === "Urgente"))) {
        const t = palpiteTipo(texto);
        await converterMensagem({ id, portal_id: portal, texto }, t, donoPadrao(t), prazoPadrao(t, tipo === "Urgente"), por).catch(() => undefined);
      }
      setTexto(""); tudo();
    } catch (e) { avisar((e as Error).message); }
  };
  return (
    <>
      <Titulo titulo="Conversas da equipe" sub="O canal só da Camilla e da CS. Cada conversa fica ligada a uma loja e vira lembrete, pendência, combinado ou contato com 1 toque." />

      <div className="card mb">
        <b>App no celular</b>
        <p className="mudo" style={{ margin: "4px 0 0" }}>Abra <b>/conversas</b> deste Hub no celular e use "Adicionar à tela inicial": vira um app separado, só desta conversa, com o seu próprio ícone. Dá para falar a mensagem pelo microfone e anexar fotos e arquivos pelo clipe.</p>
        <Link className="btn s peq mt" href="/conversas">Abrir o app</Link>
      </div>

      {lembretes.length > 0 && (
        <>
          <div className="secao">Lembretes abertos · {agruparLembretes(lembretes).length}</div>
          <div className="card mb">
            {/* Mesmo assunto, data e responsável viram um item com a contagem (abre a lista). */}
            {agruparLembretes(lembretes).map((x, i) => "grupo" in x ? (
              <details key={x.grupo.chave} data-lembrete-grupo style={{ padding: "6px 0", borderTop: i ? "1px solid var(--line)" : 0 }}>
                <summary><span className={`selo ${x.grupo.quando && x.grupo.quando < hoje() ? "alerta" : "espera"}`}>{x.grupo.quando ? dataCurta(x.grupo.quando) : "sem data"}</span> <b>{tituloDoGrupo(x.grupo)}</b> <span className="mudo">· {pessoa(x.grupo.responsavel) ?? "as duas"} · ver a lista</span></summary>
                {x.grupo.itens.map((l) => (
                  <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "4px 0 4px 12px" }}>
                    <span>{l.texto}</span>
                    <button type="button" className="btn s peq" onClick={async () => { await marcarLembrete(l.id, true); recarregarLembretes(); }}>Feito</button>
                  </div>
                ))}
              </details>
            ) : (
              <div key={x.um.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "6px 0", borderTop: i ? "1px solid var(--line)" : 0 }}>
                <span><span className={`selo ${x.um.quando && x.um.quando < hoje() ? "alerta" : "espera"}`}>{x.um.quando ? dataCurta(x.um.quando) : "sem data"}</span> {x.um.texto} <span className="mudo">· {nomeLoja(x.um.portal_id)} · {pessoa(x.um.responsavel) ?? "as duas"}</span></span>
                <button type="button" className="btn s peq" onClick={async () => { await marcarLembrete(x.um.id, true); recarregarLembretes(); }}>Feito</button>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <div><label className="rotulo">Conversa</label>
          <select value={loja} onChange={(e) => setLoja(e.target.value)}>
            <option value="geral">Geral{abertas?.geral ? ` (${abertas.geral})` : ""}</option>
            {base.lojas.map((l) => <option key={l.id} value={l.id}>{exibirLoja(l.loja)}{abertas?.[l.id] ? ` (${abertas[l.id]})` : ""}</option>)}
          </select>
        </div>
      </div>

      <div className="card mb">
        {msgs.length === 0 && <p className="mudo" style={{ margin: 0 }}>Nenhuma mensagem nesta conversa ainda.</p>}
        {msgs.map((m, i) => (
          <div key={m.id} style={{ padding: "8px 0", borderTop: i ? "1px solid var(--line)" : 0, opacity: m.status === "concluida" ? 0.6 : 1 }}>
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              <span><b>{m.autor_nome ?? "—"}</b> <span className="mudo">· {dataHora(m.created_at)}</span>{m.para ? <span className="mudo"> · para {pessoa(m.para)}</span> : null}</span>
              <span className="linha" style={{ gap: 6 }}><span className={`selo ${m.tipo === "Urgente" ? "erro" : m.tipo === "Pedido" ? "andamento" : "espera"}`}>{m.tipo}</span>{m.status === "concluida" && <span className="selo feito">concluída</span>}</span>
            </div>
            <p style={{ margin: "4px 0", whiteSpace: "pre-wrap" }}>{m.texto}</p>
            {(m.arquivos ?? []).map((x) => <AnexoDaMensagem key={x.caminho} a={x} m={m} aoArquivar={tudo} />)}
            {m.acao?.tipo === "confirmar_reuniao" && <ConfirmarReuniao id={m.id} acao={m.acao} aoFeito={tudo} />}
            <AcoesDaMensagem m={m} pessoas={base.pessoas} por={nome.split(" ")[0]} aoFeito={tudo} />
          </div>
        ))}
      </div>

      <div className="card">
        <label className="rotulo">Nova mensagem{loja === "geral" ? " (geral)" : ` · ${nomeLoja(loja)}`}</label>
        <textarea rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva o alinhamento, o pedido ou o que a loja disse" />
        <div className="linha mt" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <div><label className="rotulo">Tipo</label><select value={tipo} onChange={(e) => setTipo(e.target.value as TipoConversa)}>{TIPOS_CONVERSA.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label className="rotulo">Para</label><select value={para} onChange={(e) => setPara(e.target.value)}><option value="">As duas</option>{base.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></div>
          <button type="button" className="btn p" onClick={enviar}>Enviar</button>
        </div>
      </div>
    </>
  );
}
