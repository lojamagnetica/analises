"use client";

// A legenda sobe junto com a peça (pedido da Camilla, 27/12/2026): todo modelo do Montador já vem com uma legenda sugerida.
// A loja deixa como está, muda ou escreve a dela; ao salvar com data, o texto vai para a legenda do post.
import { useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { Copiar } from "@/components/Copiar";
import { LIMITE_LEGENDA } from "@/lib/legenda-modelo";

export function LegendaDoPost({ valor, mudar, sugestao, semData, salvarSugestao, noAr }: {
  valor: string; mudar: (t: string) => void; sugestao: string;
  /** Montador da equipe: não há post para onde levar a legenda. */
  semData?: boolean;
  /** Só a equipe: o texto vira a legenda sugerida do modelo. */
  salvarSugestao?: (t: string) => Promise<void>; noAr?: boolean;
}) {
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const mudou = valor.trim() !== sugestao.trim(), sobra = LIMITE_LEGENDA - valor.length;
  const guardar = async () => {
    if (noAr && !(await confirmar("Este modelo já está no ar. A legenda sugerida muda para todas as lojas agora. Continuar?"))) return;
    setOcupado(true); setMsg("");
    try { await salvarSugestao!(valor.trim()); setMsg("Legenda sugerida salva no modelo."); } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  return (
    <div className="legenda-do-post" data-legenda-do-post>
      <label className="texto-do-slide"><b>Legenda do post</b>
        <textarea rows={Math.min(16, Math.max(7, valor.split("\n").length + 2))} value={valor} placeholder="Escreva a legenda do seu jeito." onChange={(e) => { setMsg(""); mudar(e.target.value); }} />
      </label>
      <small className="mudo">{semData ? "É a sugestão que a loja recebe junto com o modelo." : "Vai junto com o post para o Conteúdo da semana. É uma sugestão: mude o que quiser ou escreva a sua."}</small>
      <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
        {valor.trim() && <Copiar leve texto={valor.trim()} rotulo="Copiar legenda" />}
        {mudou && sugestao && <button type="button" className="btn s peq" onClick={() => mudar(sugestao)}>Usar a legenda sugerida</button>}
        {valor && <button type="button" className="btn s peq" onClick={() => mudar("")}>Escrever do zero</button>}
        {salvarSugestao && mudou && valor.trim() && <button type="button" className="btn s peq" disabled={ocupado || sobra < 0} onClick={guardar}>Salvar como sugestão do modelo</button>}
      </div>
      {sobra < 200 && <small className={sobra < 0 ? "aviso" : "mudo"}>{sobra < 0 ? `A legenda passou ${-sobra} letras do limite do Instagram (${LIMITE_LEGENDA}).` : `Restam ${sobra} letras.`}</small>}
      {msg && <div className="aviso" role="status">{msg}</div>}
    </div>
  );
}
