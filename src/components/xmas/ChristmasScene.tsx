/**
 * Ilustración navideña del banner: estrella dorada, libro abierto,
 * hospital nevado con ventanas que se encienden y la sierra de Collserola.
 * SVG en línea (sin peticiones extra); las animaciones están en globals.css.
 */

const STAR_CX = 230;
const STAR_CY = 150;

function starPoints(cx: number, cy: number, outer: number, inner: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([+(cx + r * Math.cos(a)).toFixed(1), +(cy + r * Math.sin(a)).toFixed(1)]);
  }
  return pts;
}

function Sparkle({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <path
      className="star-sparkle"
      d={`M${x} ${y - 12 * s} Q${x + 2 * s} ${y - 2 * s} ${x + 12 * s} ${y} Q${x + 2 * s} ${y + 2 * s} ${x} ${y + 12 * s} Q${x - 2 * s} ${y + 2 * s} ${x - 12 * s} ${y} Q${x - 2 * s} ${y - 2 * s} ${x} ${y - 12 * s}Z`}
      fill="#fff"
    />
  );
}

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const tier = (ty: number, w: number, h: number) =>
    `${x},${ty - h} ${x + w / 2},${ty} ${x - w / 2},${ty}`;
  return (
    <g>
      <rect x={x - 2 * s} y={y} width={4 * s} height={8 * s} fill="#5B7FC4" />
      <polygon points={tier(y + 2 * s, 40 * s, 22 * s)} fill="#F3F8FF" />
      <polygon points={tier(y - 12 * s, 32 * s, 20 * s)} fill="#F3F8FF" />
      <polygon points={tier(y - 25 * s, 22 * s, 18 * s)} fill="#F3F8FF" />
      {/* sombra lateral para dar volumen */}
      <polygon points={`${x},${y - 43 * s} ${x + 20 * s},${y + 2 * s} ${x},${y + 2 * s}`} fill="#BFD4F2" opacity={0.55} />
    </g>
  );
}

export default function ChristmasScene({ label }: { label: string }) {
  const star = starPoints(STAR_CX, STAR_CY, 74, 31);

  // Ventanas de la torre: rejilla 5×12. Unas cuantas se encienden poco a poco.
  const cols = 5;
  const rows = 12;
  const windows: { x: number; y: number; lit: boolean; blink: boolean; d: number }[] = [];
  let order = 0;
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const lit = (r * 7 + c * 3) % 5 === 0 || (r * 7 + c * 3) % 5 === 2;
      windows.push({
        x: 452 + c * 27,
        y: 104 + r * 22,
        lit,
        blink: lit && (r + c) % 6 === 0,
        d: lit ? 0.6 + order++ * 0.22 : 0,
      });
    }
  }

  return (
    <svg
      viewBox="0 0 720 440"
      role="img"
      aria-label={label}
      className="w-full h-full"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <radialGradient id="xm-glow">
          <stop offset="0%" stopColor="#FFE680" stopOpacity="0.9" />
          <stop offset="60%" stopColor="#FFD23F" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#FFD23F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="xm-hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0E3FAE" />
          <stop offset="100%" stopColor="#1B5BD3" />
        </linearGradient>
      </defs>

      {/* Sierra de Collserola y torre */}
      <path d="M300 340 C380 260 460 236 520 214 C580 192 640 150 720 158 L720 440 L300 440Z" fill="url(#xm-hill)" opacity={0.9} />
      <g stroke="#0A2E8A" strokeLinecap="round">
        <line x1="668" y1="160" x2="668" y2="44" strokeWidth={4} />
        <line x1="668" y1="44" x2="668" y2="20" strokeWidth={2} />
      </g>
      <rect x="656" y="74" width="24" height="9" rx="2" fill="#0A2E8A" />
      <rect x="660" y="88" width="16" height="5" rx="2" fill="#0A2E8A" />

      {/* Torre del hospital */}
      <ellipse cx="515" cy="84" rx="72" ry="11" fill="none" stroke="#EAF2FF" strokeWidth={5} />
      <line x1="460" y1="86" x2="460" y2="92" stroke="#EAF2FF" strokeWidth={3} />
      <line x1="570" y1="86" x2="570" y2="92" stroke="#EAF2FF" strokeWidth={3} />
      <rect x="416" y="130" width="26" height="260" fill="#CFDDF3" />
      <rect x="588" y="130" width="26" height="260" fill="#CFDDF3" />
      <polyline
        points="418,140 440,160 418,180 440,200 418,220 440,240 418,260 440,280 418,300 440,320 418,340 440,360"
        fill="none"
        stroke="#0A2E8A"
        strokeWidth={2.5}
      />
      <polyline
        points="590,140 612,160 590,180 612,200 590,220 612,240 590,260 612,280 590,300 612,320 590,340 612,360"
        fill="none"
        stroke="#0A2E8A"
        strokeWidth={2.5}
      />
      <rect x="440" y="92" width="150" height="300" fill="#F7FAFF" />
      <rect x="440" y="92" width="16" height="300" fill="#DDE8F8" />
      {windows.map((w, i) => (
        <g key={i}>
          <rect x={w.x} y={w.y} width="18" height="11" rx="1.5" fill="#3D7BE0" />
          {w.lit && (
            <rect
              x={w.x}
              y={w.y}
              width="18"
              height="11"
              rx="1.5"
              className={w.blink ? "hosp-window blink" : "hosp-window"}
              style={{ "--d": `${w.d.toFixed(2)}s` } as React.CSSProperties}
            />
          )}
        </g>
      ))}

      {/* Edificio bajo con vestíbulo iluminado y la H */}
      <rect x="462" y="326" width="258" height="9" fill="#0A2E8A" />
      <rect x="468" y="335" width="252" height="55" fill="#F7FAFF" />
      <rect x="478" y="345" width="196" height="34" fill="#FFE59A" />
      {Array.from({ length: 16 }).map((_, i) => (
        <line key={i} x1={478 + i * 13} y1="345" x2={478 + i * 13} y2="379" stroke="#9DB8E0" strokeWidth={1.5} />
      ))}
      <g fill="#FCC900">
        <rect x="684" y="341" width="7" height="32" />
        <rect x="703" y="341" width="7" height="32" />
        <rect x="684" y="354" width="26" height="6" />
      </g>

      {/* Árboles nevados */}
      <Tree x={400} y={386} s={1.1} />
      <Tree x={632} y={384} s={0.9} />
      <Tree x={30} y={404} s={1.2} />
      <Tree x={70} y={410} s={0.8} />
      <Tree x={372} y={400} s={0.75} />

      {/* Hilo mágico del libro a la estrella y al hospital */}
      <path
        d="M232 352 C150 330 150 262 205 252 C238 246 250 232 236 222 M300 150 C335 146 352 116 380 118 C404 120 404 146 384 144 C364 142 380 106 436 108"
        fill="none"
        stroke="#fff"
        strokeOpacity={0.75}
        strokeWidth={2}
        strokeLinecap="round"
      />

      {/* Estrella dorada con destello */}
      <circle cx={STAR_CX} cy={STAR_CY} r="118" fill="url(#xm-glow)" className="star-glow" />
      {star.map((p, i) => {
        const n = star[(i + 1) % star.length];
        return (
          <polygon
            key={i}
            points={`${STAR_CX},${STAR_CY} ${p[0]},${p[1]} ${n[0]},${n[1]}`}
            fill={i % 2 === 0 ? "#FFD93B" : "#F2B705"}
            stroke={i % 2 === 0 ? "#FFD93B" : "#F2B705"}
            strokeWidth={0.6}
            strokeLinejoin="round"
          />
        );
      })}
      <Sparkle x={110} y={70} />
      <Sparkle x={340} y={92} s={0.8} />
      <Sparkle x={132} y={232} s={0.7} />
      <Sparkle x={372} y={34} s={0.6} />

      {/* Libro abierto */}
      <path d="M232 352 C196 326 146 322 104 334 L114 402 C156 392 200 396 232 412Z" fill="#FFFFFF" />
      <path d="M232 352 C268 326 318 322 360 334 L350 402 C308 392 264 396 232 412Z" fill="#EEF5FF" />
      <path d="M232 360 C200 340 160 338 124 346 M232 372 C204 356 166 354 130 362 M232 360 C264 340 304 338 340 346 M232 372 C260 356 298 354 334 362" fill="none" stroke="#B7CDEF" strokeWidth={1.5} />
      <line x1="232" y1="352" x2="232" y2="412" stroke="#9DB8E0" strokeWidth={2} />
    </svg>
  );
}
