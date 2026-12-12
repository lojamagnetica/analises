"use client";

import Link from "next/link";
import { usePortal } from "@/lib/hub";

/** Caixa é um atalho só no Início: aqui a dona alterna entre fechar o caixa e conferir o que foi lançado (MILA, 11/12/2026). */
export function CaixaAbas({ atual }: { atual: "fechar" | "conferir" }) {
  const { portal, soCaixa, vendedora } = usePortal();
  if (portal.sem_equipe || soCaixa || vendedora) return null;
  const aba = (href: string, rotulo: string, ativa: boolean) => (
    <Link className="chip" href={href} aria-current={ativa ? "page" : undefined}
      style={ativa ? { background: "var(--ink)", color: "var(--card)", borderColor: "var(--ink)" } : undefined}>{rotulo}</Link>
  );
  return (
    <div className="chips mb" role="group" aria-label="Caixa">
      {aba(portal.venda_diaria ? "/gestao/vendas" : "/gestao/caixa", portal.venda_diaria ? "Registrar venda" : "Fechar o caixa", atual === "fechar")}
      {aba("/gestao/conferencia", "Conferência do caixa", atual === "conferir")}
    </div>
  );
}
