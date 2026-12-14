"use client";

import { useEffect, useState } from "react";
import { useHub } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";

type Opcao = { id: string; loja: string };
// A lista de portais é buscada uma vez por aba: trocar de loja não espera por ela de novo.
let guardada: Promise<Opcao[]> | null = null;
function buscarOpcoes() {
  guardada ??= Promise.resolve(supabaseBrowser().from("portais").select("id, loja").eq("ativo", true).order("loja"))
    .then(({ data }) => (data ?? []) as Opcao[])
    .catch(() => { guardada = null; return []; });
  return guardada;
}

/** Na faixa da equipe dentro de um portal: escolhe outra loja e vai direto para ela, na mesma página e na mesma visão. */
export function TrocarPortal() {
  const hub = useHub();
  const [opcoes, setOpcoes] = useState<Opcao[]>([]);
  useEffect(() => { buscarOpcoes().then(setOpcoes); }, []);
  const atual = hub.portal?.id ?? "";
  // O portal aberto entra na lista mesmo se não estiver ativo.
  const lista = atual && !opcoes.some((o) => o.id === atual) ? [{ id: atual, loja: hub.portal?.loja ?? "" }, ...opcoes] : opcoes;
  return (
    <label className="trocar-portal">
      <select value={atual} onChange={(e) => hub.trocarPortal(e.target.value)} aria-label="Trocar de loja">
        {lista.map((o) => <option key={o.id} value={o.id}>{o.loja}</option>)}
      </select>
    </label>
  );
}
