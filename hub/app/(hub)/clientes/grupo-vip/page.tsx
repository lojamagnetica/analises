"use client";

import { Titulo } from "@/components/Titulo";

// Grupo VIP: página-base. Só aparece (e só abre) na loja em que a equipe ativou (Equipe › portal › Páginas ativadas).
export default function GrupoVip() {
  return (
    <>
      <Titulo titulo="Grupo VIP" sub="O grupo das suas clientes especiais: quem está, o que mandar e quando." />
      <div className="card" style={{ textAlign: "center", padding: 32 }}>
        <p style={{ margin: 0 }}>A Camilla está preparando esta área para a sua loja. Assim que estiver pronta, ela aparece aqui.</p>
      </div>
    </>
  );
}
