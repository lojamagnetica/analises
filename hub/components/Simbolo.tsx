// Símbolo da lojas magnéticas: dois ímãs encaixados (um em cima, outro embaixo), numa cor só (herda a cor do texto).
export function Simbolo({ tamanho }: { tamanho?: number }) {
  return (
    <svg viewBox="0 0 44 64" width={tamanho} height={tamanho} aria-hidden="true">
      <path d="M5.5 22 A16.5 16.5 0 0 1 38.5 22" fill="none" stroke="currentColor" strokeWidth="11" />
      <rect x="0" y="28" width="11" height="8" fill="currentColor" />
      <rect x="33" y="28" width="11" height="8" fill="currentColor" />
      <path d="M5.5 42 A16.5 16.5 0 0 0 38.5 42" fill="none" stroke="currentColor" strokeWidth="11" />
    </svg>
  );
}
