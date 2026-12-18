// Símbolo da lojas magnéticas: dois ímãs encaixados (um em cima, outro embaixo), numa cor só (herda a cor do texto).
export function Simbolo({ tamanho }: { tamanho?: number }) {
  return (
    <svg viewBox="0 0 44 64" width={tamanho} height={tamanho} aria-hidden="true">
      {/* degradê neon usado pelo símbolo do menu (globals.css: .side .logo) */}
      <defs>
        <linearGradient id="simbolo-neon" x1="0" y1="0" x2="44" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FF7A2A" />
          <stop offset=".45" stopColor="#F0461C" />
          <stop offset=".85" stopColor="#9A1E14" />
          <stop offset="1" stopColor="#5A0F0F" />
        </linearGradient>
      </defs>
      <path d="M5.5 22 A16.5 16.5 0 0 1 38.5 22" fill="none" stroke="currentColor" strokeWidth="11" />
      <rect x="0" y="28" width="11" height="8" fill="currentColor" />
      <rect x="33" y="28" width="11" height="8" fill="currentColor" />
      <path d="M5.5 42 A16.5 16.5 0 0 0 38.5 42" fill="none" stroke="currentColor" strokeWidth="11" />
    </svg>
  );
}
