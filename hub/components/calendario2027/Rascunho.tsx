"use client";

import { useState } from "react";
import { avisar, confirmar } from "@/components/Confirmar";
import { liberarRascunho } from "@/lib/calendario2027";
import { useHub } from "@/lib/hub";

/** A equipe abre no rascunho e pode espiar o que está no ar. Em "ver como a loja", sempre o que está no ar. */
export function useVerRascunho() {
  const hub = useHub();
  const [noAr, setNoAr] = useState(() => typeof window !== "undefined" && sessionStorage.getItem("cal_ver_no_ar") === "1");
  return { rascunho: !noAr && !hub.comoLoja, trocar: () => { sessionStorage.setItem("cal_ver_no_ar", noAr ? "0" : "1"); setNoAr(!noAr); } };
}

/** Só a equipe vê: qual versão está na tela, trocar de versão e, para quem aprova, liberar. */
export function BarraDoRascunho({ ver, modulos, recarregar }: { ver: ReturnType<typeof useVerRascunho>; modulos: number[]; recarregar: () => void }) {
  const hub = useHub();
  const [liberando, setLiberando] = useState(false);
  if (!hub.equipe || hub.comoLoja) return null;
  const todos = modulos.length > 1;
  return (
    <div className="c27-equipe">
      <p><b>{ver.rascunho ? "Você está vendo o rascunho." : "Você está vendo o que está no ar."}</b> {ver.rascunho ? "As lojas continuam com a versão anterior até a Camilla liberar." : "É o que as lojas veem hoje."}</p>
      <button type="button" className="c27-btn fino" onClick={ver.trocar}>{ver.rascunho ? "Ver o que está no ar" : "Ver o rascunho"}</button>
      {hub.aprova && ver.rascunho && <button type="button" className="c27-btn" disabled={liberando} onClick={async () => {
        if (!(await confirmar(todos ? "Liberar o rascunho inteiro? Ele entra no lugar da versão que as lojas veem hoje. O Calendário de datas e o Kit abrem junto para as mentoradas; os meses com cadeado continuam com cadeado." : `Liberar este rascunho? Ele entra no lugar da versão de hoje. ${modulos[0] > 12 ? "Se estiver com cadeado, abre para as mentoradas." : "O cadeado não muda."}`))) return;
        setLiberando(true);
        try { await liberarRascunho(modulos); recarregar(); } catch (e) { avisar(e instanceof Error ? e.message : String(e)); }
        setLiberando(false);
      }}>{liberando ? "Liberando…" : todos ? "Liberar o rascunho inteiro" : "Liberar este rascunho"}</button>}
    </div>
  );
}
