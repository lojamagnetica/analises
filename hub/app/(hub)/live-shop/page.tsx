"use client";

import { Titulo } from "@/components/Titulo";

// Live Shop: página-base. Só aparece (e só abre) na loja em que a equipe ativou (Equipe › portal › Páginas ativadas).
export default function LiveShop() {
  return (
    <>
      <Titulo titulo="Live Shop" sub="As suas vendas ao vivo: o que mostrar, quando entrar e o que vendeu." />
      <div className="card" style={{ textAlign: "center", padding: 32 }}>
        <p style={{ margin: 0 }}>A Camilla está preparando esta área para a sua loja. Assim que estiver pronta, ela aparece aqui.</p>
      </div>
    </>
  );
}
