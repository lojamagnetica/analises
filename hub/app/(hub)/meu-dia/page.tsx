"use client";

// Meu dia da vendedora (login pessoal): o mesmo painel do link pessoal (/vez), sem precisar do link.
// Meta e objetivo, Lista da vez e as clientes para chamar com a mensagem pronta.
import { useEffect, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { VezPainel } from "@/components/VezPainel";
import { useHub } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";

type Pessoa = { id: string; nome: string; vez_token: string };

export default function PaginaMeuDia() {
  const hub = useHub();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [escolhida, setEscolhida] = useState("");

  useEffect(() => {
    const sb = supabaseBrowser();
    let vivo = true;
    (async () => {
      if (!hub.equipe) {
        // A chave do painel do próprio login (vale em qualquer loja, com ou sem senha na Lista da vez).
        const { data } = await sb.rpc("meu_vez_chave");
        if (vivo) setToken((data as string | null) ?? null);
        return;
      }
      // A equipe vendo como vendedora: as vendedoras com login da loja escolhida.
      const { data: perfis } = await sb.from("perfis").select("equipe_id").eq("portal_id", hub.portal?.id ?? "").eq("vendedora", true).not("equipe_id", "is", null);
      const ids = (perfis ?? []).map((p) => (p as { equipe_id: string }).equipe_id);
      const { data: time } = ids.length ? await sb.from("loja_equipe").select("id, nome, vez_token, loja").in("id", ids) : { data: [] };
      const lista = ((time ?? []) as (Pessoa & { loja: string | null })[]).filter((p) => p.vez_token && (!hub.lojaTravada || p.loja === hub.lojaTravada));
      if (!vivo) return;
      setPessoas(lista);
      setEscolhida((e) => (lista.some((p) => p.id === e) ? e : lista[0]?.id ?? ""));
    })();
    return () => { vivo = false; };
  }, [hub.equipe, hub.portal?.id, hub.lojaTravada]);

  // A equipe abre o painel real da vendedora escolhida com uma chave própria (vale em loja com ou sem senha no /vez).
  const [chaveEquipe, setChaveEquipe] = useState<string | null>(null);
  useEffect(() => {
    if (!hub.equipe || !escolhida) { setChaveEquipe(null); return; }
    let vivo = true;
    supabaseBrowser().rpc("vez_chave_da_equipe", { p_pessoa: escolhida }).then(({ data }) => {
      if (vivo) setChaveEquipe((data as string | null) ?? pessoas.find((p) => p.id === escolhida)?.vez_token ?? null);
    });
    return () => { vivo = false; };
  }, [hub.equipe, escolhida, pessoas]);
  const tk = hub.equipe ? chaveEquipe : token;
  const carregando = hub.equipe ? false : token === undefined;

  return (
    <div style={{ maxWidth: 520 }}>
      <Titulo titulo="Meu dia" aba="Meu dia" />
      {hub.equipe && (
        <div className="aviso mb">
          {pessoas.length ? <>Vendo o Meu dia de:{" "}
            {pessoas.map((p) => <button key={p.id} type="button" className="chip" aria-pressed={p.id === escolhida} onClick={() => setEscolhida(p.id)} style={{ marginRight: 6 }}>{p.nome}</button>)}
            <br /><small>É o painel real dela: os botões (Entrar na vez, Chamei) gravam de verdade.</small></>
            : <>Nenhuma vendedora desta loja tem login ligado ao time.</>}
        </div>
      )}
      {carregando ? <div className="carregando">Carregando…</div>
        : tk ? <VezPainel key={tk} token={tk} perdeu={() => setToken(null)} />
        : !hub.equipe && <div className="card">Seu login ainda não está ligado ao seu nome no time da loja. Peça para a gestora da loja ligar em Área da equipe › Acessos.</div>}
    </div>
  );
}
