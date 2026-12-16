/** Sello dorado del Premi Jo Innovo 2026 (nombre oficial, en catalán). */
export default function GoldSeal({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label="Premi Jo Innovo 2026 - Atenció centrada en la persona i orientada a valor"
      className={className}
    >
      <defs>
        <linearGradient id="seal-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE27A" />
          <stop offset="45%" stopColor="#F7C93A" />
          <stop offset="100%" stopColor="#D99A06" />
        </linearGradient>
        <path id="seal-top" d="M30 100 A70 70 0 0 1 170 100" />
        <path id="seal-bottom" d="M24 100 A76 76 0 0 0 176 100" />
      </defs>
      {/* Cintas colgantes */}
      <path d="M68 150 L52 196 L70 186 L80 200 L92 158Z" fill="#E3A90B" />
      <path d="M132 150 L148 196 L130 186 L120 200 L108 158Z" fill="#C88B04" />
      {/* Borde ondulado */}
      <g fill="url(#seal-gold)">
        {Array.from({ length: 24 }).map((_, i) => {
          const a = (i * Math.PI * 2) / 24;
          return <circle key={i} cx={(100 + 86 * Math.cos(a)).toFixed(1)} cy={(100 + 86 * Math.sin(a)).toFixed(1)} r="12" />;
        })}
        <circle cx="100" cy="100" r="86" />
      </g>
      <circle cx="100" cy="100" r="80" fill="none" stroke="#FFF3B8" strokeWidth="2" />
      <circle cx="100" cy="100" r="54" fill="none" stroke="#B57F03" strokeWidth="1.5" strokeDasharray="3 3" />
      <text fontSize="15" fontWeight="800" fill="#0B1F73" letterSpacing="1.5" fontFamily="var(--font-nunito), sans-serif">
        <textPath href="#seal-top" startOffset="50%" textAnchor="middle">PREMI JO INNOVO</textPath>
      </text>
      <text fontSize="16" fontWeight="800" fill="#0B1F73" letterSpacing="3" fontFamily="var(--font-nunito), sans-serif">
        <textPath href="#seal-bottom" startOffset="50%" textAnchor="middle" dominantBaseline="hanging">★ 2026 ★</textPath>
      </text>
      {/* Trofeo */}
      <path
        transform="translate(88 58) scale(1)"
        fill="#0B1F73"
        d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v2H8v-2h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3Zm0 4H6v1a2 2 0 0 0 1.2 1.8A5 5 0 0 1 7 8V7Zm10 0v1c0 .6-.1 1.2-.2 1.8A2 2 0 0 0 18 8V7h-1ZM6 20h12v2H6v-2Z"
      />
      <g fontSize="10" fontWeight="700" fill="#0B1F73" textAnchor="middle" fontFamily="var(--font-nunito), sans-serif">
        <text x="100" y="100">Atenció centrada</text>
        <text x="100" y="113">en la persona i</text>
        <text x="100" y="126">orientada a valor</text>
      </g>
    </svg>
  );
}
