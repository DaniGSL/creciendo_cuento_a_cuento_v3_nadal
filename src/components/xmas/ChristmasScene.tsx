/**
 * Ilustración navideña del banner: estrella dorada facetada, libro abierto
 * con páginas, hospital nevado (torre con escaleras exteriores y vestíbulo
 * iluminado) y la sierra de Collserola boscosa con su torre.
 * SVG en línea (sin peticiones extra); las animaciones están en globals.css.
 */

const STAR_CX = 230;
const STAR_CY = 148;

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

/** Abeto con nieve acumulada en cada piso (cuerpo azul, capas de nieve onduladas). */
function SnowTree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const tiers = [
    { ty: y, w: 44, h: 26 },
    { ty: y - 15, w: 36, h: 24 },
    { ty: y - 29, w: 26, h: 21 },
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>
      <rect x={x - 2.5} y={y - 2} width={5} height={9} fill="#123A9C" />
      {tiers.map((t, i) => {
        const l = x - t.w / 2;
        const r = x + t.w / 2;
        const top = t.ty - t.h;
        // Borde inferior festoneado de la nieve
        const scallop = `Q${x + t.w / 3} ${t.ty + 3} ${x + t.w / 6} ${t.ty - 3} Q${x} ${t.ty + 4} ${x - t.w / 6} ${t.ty - 3} Q${x - t.w / 3} ${t.ty + 3} ${l + 2} ${t.ty - 2}`;
        return (
          <g key={i}>
            <polygon points={`${x},${top} ${r},${t.ty} ${l},${t.ty}`} fill="#2A5CC8" />
            <path d={`M${x} ${top - 1} L${r - 2} ${t.ty - 2} ${scallop} Z`} fill="#F5F9FF" />
            <path d={`M${x} ${top - 1} L${r - 2} ${t.ty - 2} Q${x + t.w / 3} ${t.ty + 3} ${x + t.w / 6} ${t.ty - 3} Q${x + 4} ${t.ty} ${x} ${t.ty - 1}Z`} fill="#C9DBF6" />
          </g>
        );
      })}
    </g>
  );
}

/** Copas redondas de bosque a lo largo de una curva: dan textura a Collserola. */
function ForestRidge({
  from,
  to,
  y,
  r,
  fill,
  light,
  seed = 1,
}: {
  from: number;
  to: number;
  y: (x: number) => number;
  r: number;
  fill: string;
  light: string;
  seed?: number;
}) {
  const crowns: { cx: number; cy: number; rr: number }[] = [];
  let i = 0;
  for (let cx = from; cx <= to; cx += r * 1.25) {
    const jitter = ((i * 37 + seed * 11) % 7) - 3;
    crowns.push({ cx, cy: y(cx) + jitter, rr: r + (((i * 13 + seed) % 5) - 2) });
    i++;
  }
  return (
    <g>
      {crowns.map((c, k) => (
        <circle key={`c${k}`} cx={c.cx} cy={c.cy} r={c.rr} fill={fill} />
      ))}
      {crowns.map((c, k) => (
        <circle key={`l${k}`} cx={c.cx - c.rr * 0.3} cy={c.cy - c.rr * 0.35} r={c.rr * 0.5} fill={light} opacity={0.55} />
      ))}
    </g>
  );
}

/** Escalera exterior de la torre: estructura oscura con tramos en zigzag. */
function StairCage({ x, top, bottom, w = 30 }: { x: number; top: number; bottom: number; w?: number }) {
  const step = 22;
  const flights: string[] = [];
  const landings: number[] = [];
  for (let yy = top, k = 0; yy + step <= bottom; yy += step, k++) {
    landings.push(yy);
    const [a, b] = k % 2 === 0 ? [x + 3, x + w - 3] : [x + w - 3, x + 3];
    flights.push(`M${a} ${yy + 2} L${b} ${yy + step - 2}`);
  }
  return (
    <g>
      <rect x={x} y={top - 4} width={w} height={bottom - top + 4} fill="#D3E1F6" opacity={0.35} />
      <g stroke="#0A2E8A" strokeLinecap="round">
        {flights.map((d, i) => (
          <path key={i} d={d} strokeWidth={3} />
        ))}
        {landings.map((yy, i) => (
          <line key={i} x1={x} y1={yy} x2={x + w} y2={yy} strokeWidth={1.6} />
        ))}
        <line x1={x} y1={top - 4} x2={x} y2={bottom} strokeWidth={2.2} />
        <line x1={x + w} y1={top - 4} x2={x + w} y2={bottom} strokeWidth={2.2} />
      </g>
    </g>
  );
}

/** Una cara del libro (izquierda); la derecha se dibuja en espejo. */
function BookSide({ tint }: { tint: string }) {
  const layers = [5, 4, 3, 2, 1];
  return (
    <g>
      {/* tapa */}
      <path d="M232 420 C190 406 136 404 84 416 L88 428 C138 416 190 418 232 432Z" fill="#1D4FB8" />
      {/* canto de las hojas, en capas */}
      {layers.map((i) => (
        <path
          key={i}
          d={`M232 ${356 + i * 3} C204 ${330 + i * 3} ${158 - i} ${318 + i * 3} ${108 - i * 2} ${326 + i * 4} C${100 - i * 2} ${328 + i * 4} ${96 - i * 2} ${334 + i * 4} ${94 - i * 2} ${342 + i * 4} L${96 - i * 2} ${410 + i * 2} C146 ${398 + i * 2} 196 ${400 + i * 2} 232 ${414 + i * 2}Z`}
          fill={i % 2 === 0 ? "#D3E2F8" : "#FFFFFF"}
        />
      ))}
      {/* hoja superior */}
      <path
        d="M232 352 C204 324 158 312 110 322 C102 324 98 330 96 338 L98 406 C146 394 196 396 232 412Z"
        fill={tint}
      />
      <path
        d="M226 368 C200 350 164 342 122 348 M226 382 C200 366 166 358 124 362 M226 396 C202 382 168 374 126 376"
        fill="none"
        stroke="#B7CDEF"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      {/* sombra junto al lomo */}
      <path d="M232 352 C226 346 220 342 214 340 L214 404 C220 406 226 408 232 412Z" fill="#9DB8E0" opacity={0.35} />
    </g>
  );
}

export default function ChristmasScene({ label }: { label: string }) {
  const star = starPoints(STAR_CX, STAR_CY, 82, 34);

  // Ventanas de la fachada principal: rejilla 4×11. Unas cuantas se encienden poco a poco.
  const cols = 4;
  const rows = 11;
  const windows: { x: number; y: number; lit: boolean; blink: boolean; d: number }[] = [];
  let order = 0;
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const lit = (r * 7 + c * 3) % 5 === 0 || (r * 7 + c * 3) % 5 === 2;
      windows.push({
        x: 463 + c * 27,
        y: 104 + r * 20,
        lit,
        blink: lit && (r + c) % 6 === 0,
        d: lit ? 0.6 + order++ * 0.22 : 0,
      });
    }
  }

  // Perfil de Collserola: sube hacia la torre (x≈664) y baja suave a la izquierda
  const ridgeBack = (x: number) => {
    const t = x < 664 ? (664 - x) / 380 : (x - 664) / 200;
    return 172 + t * t * (x < 664 ? 150 : 30) + Math.sin(x / 31) * 4;
  };
  const ridgeFront = (x: number) => 300 - (x - 300) * 0.1 + Math.sin(x / 27 + 1) * 6;
  const ridgePath = (f: (x: number) => number, from: number) =>
    `M${from - 70} 440 ${Array.from({ length: Math.ceil((720 - from) / 12) + 1 }, (_, i) => {
      const x = Math.min(from + i * 12, 720);
      return `L${x} ${f(x).toFixed(1)}`;
    }).join(" ")} L720 440Z`;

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
          <stop offset="0%" stopColor="#10399F" />
          <stop offset="100%" stopColor="#164AB8" />
        </linearGradient>
        <linearGradient id="xm-forest" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0A2E8A" />
          <stop offset="100%" stopColor="#0F3CA4" />
        </linearGradient>
        <linearGradient id="xm-star-l" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="100%" stopColor="#FFD21F" />
        </linearGradient>
        <linearGradient id="xm-star-d" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F7C300" />
          <stop offset="100%" stopColor="#E09A00" />
        </linearGradient>
        <linearGradient id="xm-lobby" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF3C2" />
          <stop offset="100%" stopColor="#FFC94D" />
        </linearGradient>
        <linearGradient id="xm-tower" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E9F1FC" />
        </linearGradient>
        <linearGradient id="xm-fade-g" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.9" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        {/* Funde el borde derecho de la sierra con el cielo */}
        <mask id="xm-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="720" height="440">
          <rect width="720" height="440" fill="url(#xm-fade-g)" />
        </mask>
      </defs>

      <g mask="url(#xm-fade)">
      {/* ── Sierra de Collserola: colina lejana con la torre ── */}
      <path d={ridgePath(ridgeBack, 280)} fill="url(#xm-hill)" />
      <ForestRidge from={290} to={720} y={ridgeBack} r={12} fill="#113CA4" light="#3D77DE" seed={2} />

      {/* Torre de Collserola */}
      <g>
        <g stroke="#0A2E8A" strokeLinecap="round">
          <line x1="664" y1="176" x2="664" y2="22" strokeWidth={3.5} />
          <line x1="664" y1="22" x2="664" y2="6" strokeWidth={1.6} />
          {/* patas y tirantes */}
          <line x1="664" y1="120" x2="642" y2="176" strokeWidth={2} />
          <line x1="664" y1="120" x2="686" y2="176" strokeWidth={2} />
          <line x1="664" y1="70" x2="626" y2="182" strokeWidth={0.8} opacity={0.7} />
          <line x1="664" y1="70" x2="702" y2="182" strokeWidth={0.8} opacity={0.7} />
        </g>
        <path d="M652 88 L676 88 L672 112 L656 112Z" fill="#0A2E8A" />
        {[88, 96, 104, 112].map((yy, i) => (
          <ellipse key={i} cx="664" cy={yy} rx={i === 0 ? 17 : 14} ry="3" fill={i === 0 ? "#1C4FC0" : "#0A2E8A"} />
        ))}
        <rect x="660" y="60" width="8" height="28" fill="#0A2E8A" />
      </g>

      {/* Bosque más cercano */}
      <path d={ridgePath(ridgeFront, 300)} fill="url(#xm-forest)" />
      <ForestRidge from={300} to={720} y={ridgeFront} r={11} fill="#0B318F" light="#2A62CC" seed={5} />
      </g>

      {/* ── Hospital: torre con caras laterales y escaleras exteriores ── */}
      <StairCage x={398} top={130} bottom={392} />
      <StairCage x={604} top={130} bottom={330} />

      {/* azotea con el anillo */}
      <ellipse cx="516" cy="94" rx="88" ry="8" fill="#C9D9F2" />
      {[446, 476, 516, 556, 586].map((x, i) => (
        <line key={i} x1={x} y1="70" x2={x} y2="92" stroke="#EAF2FF" strokeWidth={3} />
      ))}
      <ellipse cx="516" cy="70" rx="80" ry="11" fill="none" stroke="#F5F9FF" strokeWidth={6} />
      <ellipse cx="516" cy="73" rx="80" ry="11" fill="none" stroke="#9DB8E0" strokeWidth={1.2} opacity={0.6} />

      {/* caras de la torre */}
      <path d="M428 100 L456 92 L456 392 L428 392Z" fill="#D6E3F7" />
      <path d="M576 92 L604 100 L604 392 L576 392Z" fill="#BFD2F0" />
      <rect x="456" y="92" width="120" height="300" fill="url(#xm-tower)" />
      <line x1="456" y1="92" x2="456" y2="392" stroke="#BFD2F0" strokeWidth={1.5} />
      <line x1="576" y1="92" x2="576" y2="392" stroke="#A9C1E8" strokeWidth={1.5} />

      {/* ventanas de las caras laterales */}
      {Array.from({ length: rows }).map((_, r) => (
        <g key={r}>
          <path d={`M434 ${108 + r * 20} L450 ${105 + r * 20} L450 ${116 + r * 20} L434 ${119 + r * 20}Z`} fill={r % 3 === 1 ? "#FFD84D" : "#2F68C8"} />
          <path d={`M582 ${105 + r * 20} L598 ${108 + r * 20} L598 ${119 + r * 20} L582 ${116 + r * 20}Z`} fill={r % 4 === 2 ? "#FFD84D" : "#2A5EBE"} />
        </g>
      ))}
      {/* ventanas de la fachada principal */}
      {windows.map((w, i) => (
        <g key={i}>
          <rect x={w.x} y={w.y} width="21" height="11" rx="1.5" fill="#3D7BE0" />
          <rect x={w.x} y={w.y} width="21" height="3" rx="1.5" fill="#6FA0EE" />
          {w.lit && (
            <rect
              x={w.x}
              y={w.y}
              width="21"
              height="11"
              rx="1.5"
              className={w.blink ? "hosp-window blink" : "hosp-window"}
              style={{ "--d": `${w.d.toFixed(2)}s` } as React.CSSProperties}
            />
          )}
        </g>
      ))}

      {/* ── Edificio bajo con vestíbulo acristalado iluminado y la H ── */}
      <rect x="476" y="322" width="244" height="9" fill="#0A2E8A" />
      <rect x="478" y="318" width="242" height="5" fill="#F5F9FF" />
      <rect x="480" y="331" width="240" height="61" fill="#EEF4FD" />
      <rect x="490" y="340" width="176" height="44" fill="url(#xm-lobby)" />
      <line x1="490" y1="354" x2="666" y2="354" stroke="#C9A24A" strokeWidth={1.2} opacity={0.7} />
      {Array.from({ length: 16 }).map((_, i) => (
        <line key={i} x1={490 + i * 11.7} y1="340" x2={490 + i * 11.7} y2="384" stroke="#8FA9D6" strokeWidth={1.4} />
      ))}
      <rect x="674" y="336" width="42" height="50" rx="2" fill="#2F68C8" />
      <g fill="#FCC900">
        <rect x="684" y="342" width="7" height="36" />
        <rect x="701" y="342" width="7" height="36" />
        <rect x="684" y="357" width="24" height="6" />
      </g>
      {/* marquesina de entrada */}
      <rect x="450" y="342" width="118" height="7" fill="#0A2E8A" />
      <rect x="450" y="340" width="118" height="3" fill="#F5F9FF" />
      <rect x="458" y="349" width="102" height="43" fill="#FFF0B8" />
      {Array.from({ length: 7 }).map((_, i) => (
        <line key={i} x1={458 + i * 17} y1="349" x2={458 + i * 17} y2="392" stroke="#8FA9D6" strokeWidth={1.6} />
      ))}

      {/* ── Árboles nevados y montículos de nieve ── */}
      <SnowTree x={404} y={398} s={1.05} />
      <SnowTree x={446} y={404} s={0.7} />
      <SnowTree x={598} y={404} s={0.7} />
      <SnowTree x={648} y={408} s={1.1} />
      <SnowTree x={350} y={360} s={0.55} />
      <SnowTree x={30} y={410} s={1.25} />
      <SnowTree x={72} y={418} s={0.8} />
      <g fill="#F3F8FF">
        <ellipse cx="420" cy="420" rx="60" ry="18" />
        <ellipse cx="560" cy="414" rx="90" ry="20" />
        <ellipse cx="680" cy="420" rx="70" ry="20" />
        <ellipse cx="40" cy="430" rx="70" ry="18" />
      </g>
      <g fill="#DCE9FB">
        <ellipse cx="480" cy="426" rx="70" ry="14" />
        <ellipse cx="640" cy="428" rx="80" ry="14" />
      </g>

      {/* Hilo mágico del libro a la estrella y al hospital */}
      <path
        d="M232 352 C150 330 150 262 205 252 C238 246 250 236 236 226 M304 138 C335 134 352 104 380 106 C404 108 404 134 384 132 C364 130 382 92 436 76"
        fill="none"
        stroke="#fff"
        strokeOpacity={0.8}
        strokeWidth={2}
        strokeLinecap="round"
      />

      {/* ── Estrella dorada facetada con destello ── */}
      <circle cx={STAR_CX} cy={STAR_CY} r="124" fill="url(#xm-glow)" className="star-glow" />
      <g style={{ filter: "drop-shadow(0 3px 4px rgba(10,46,138,0.35))" }}>
        {star.map((p, i) => {
          const n = star[(i + 1) % star.length];
          const light = i % 2 === 0;
          return (
            <polygon
              key={i}
              points={`${STAR_CX},${STAR_CY} ${p[0]},${p[1]} ${n[0]},${n[1]}`}
              fill={light ? "url(#xm-star-l)" : "url(#xm-star-d)"}
              stroke={light ? "#FFE45C" : "#EBA800"}
              strokeWidth={0.6}
              strokeLinejoin="round"
            />
          );
        })}
      </g>
      <polygon
        points={star.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke="#D99200"
        strokeWidth={1.2}
        strokeLinejoin="round"
        opacity={0.6}
      />
      <Sparkle x={108} y={66} s={1.2} />
      <Sparkle x={346} y={84} s={0.9} />
      <Sparkle x={130} y={226} s={0.8} />
      <Sparkle x={372} y={30} s={0.6} />
      <Sparkle x={330} y={208} s={0.7} />

      {/* ── Libro abierto con varias hojas ── */}
      <ellipse cx="232" cy="430" rx="160" ry="10" fill="#0A2E8A" opacity={0.25} />
      <BookSide tint="#FFFFFF" />
      <g transform="matrix(-1 0 0 1 464 0)">
        <BookSide tint="#EEF5FF" />
      </g>
      {/* hoja pasando */}
      <path
        d="M232 352 C252 330 282 316 320 312 C314 330 308 350 306 372 C280 366 256 366 232 376Z"
        fill="#FFFFFF"
        stroke="#C9DBF5"
        strokeWidth={1.2}
      />
      <line x1="232" y1="352" x2="232" y2="414" stroke="#9DB8E0" strokeWidth={2} />
    </svg>
  );
}
