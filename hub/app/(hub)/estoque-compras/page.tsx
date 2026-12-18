"use client";
import { Icone } from "@/components/Icone";

// Estoque e compras: área nova, com cadeado em todas as lojas até ficar pronta.
// A loja vê o aviso de cadeado do layout; a equipe vê esta página.
export default function EstoqueCompras() {
  return (
    <div>
      <h1>Estoque e compras</h1>
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <div><Icone nome="lock" className="tranca-grande" /></div>
        <h2 style={{ margin: "8px 0" }}>Área em construção</h2>
        <p className="mudo" style={{ margin: 0 }}>Está com cadeado em todas as lojas. Abre depois que os portais forem entregues.</p>
      </div>
    </div>
  );
}
