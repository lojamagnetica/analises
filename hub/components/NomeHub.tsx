// Nome do Hub: o produto magnética.hub em destaque e a empresa (lojas magnéticas) pequena embaixo.
export function NomeHub({ tamanho }: { tamanho?: number }) {
  return (
    <span className="nome-hub">
      <b className="marca-nome" style={tamanho ? { fontSize: tamanho } : undefined}>magnética<span>.hub</span></b>
      <small>por lojas magnéticas</small>
    </span>
  );
}
