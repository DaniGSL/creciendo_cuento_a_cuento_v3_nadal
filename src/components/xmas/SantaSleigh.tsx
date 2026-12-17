/**
 * Trineo de Papá Noel que cruza la página mientras se genera el cuento.
 *
 * SVG en línea (sin peticiones extra) dentro de una capa fija con
 * pointer-events: none: decorativo, no tapa ni bloquea nada.
 * El vuelo es solo CSS (transform) y está en globals.css (.sleigh-*):
 * en RTL vuela de derecha a izquierda y se oculta con prefers-reduced-motion.
 */

function Sparkle({ x, y, s = 1, fill = "#FCC900" }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <path
      className="sleigh-sparkle"
      d={`M${x} ${y - 7 * s} Q${x + 1.2 * s} ${y - 1.2 * s} ${x + 7 * s} ${y} Q${x + 1.2 * s} ${y + 1.2 * s} ${x} ${y + 7 * s} Q${x - 1.2 * s} ${y + 1.2 * s} ${x - 7 * s} ${y} Q${x - 1.2 * s} ${y - 1.2 * s} ${x} ${y - 7 * s}Z`}
      fill={fill}
    />
  );
}

/** Reno al galope (mirando a la derecha). cx/cy = centro del cuerpo. */
function Reindeer({ cx, cy, nose = "#5A3418" }: { cx: number; cy: number; nose?: string }) {
  const body = "#8A5A2E";
  const dark = "#5A3418";
  return (
    <g>
      {/* Patas: traseras estiradas hacia atrás, delanteras hacia delante */}
      <g stroke={dark} strokeWidth={3} strokeLinecap="round" fill="none">
        <path d={`M${cx - 10} ${cy + 4} L${cx - 22} ${cy + 10} L${cx - 28} ${cy + 9}`} />
        <path d={`M${cx - 6} ${cy + 5} L${cx - 15} ${cy + 13}`} />
        <path d={`M${cx + 9} ${cy + 4} L${cx + 20} ${cy + 9} L${cx + 26} ${cy + 6}`} />
        <path d={`M${cx + 6} ${cy + 5} L${cx + 15} ${cy + 13}`} />
      </g>
      {/* Cola */}
      <path d={`M${cx - 15} ${cy - 4} q-5 -4 -6 1 q3 1 6 1Z`} fill="#F5E6CF" />
      {/* Cuerpo, cuello y cabeza */}
      <ellipse cx={cx} cy={cy} rx={16} ry={8} fill={body} />
      <ellipse cx={cx + 2} cy={cy + 3} rx={11} ry={4} fill="#B07A45" />
      <path d={`M${cx + 9} ${cy - 3} L${cx + 17} ${cy - 15} L${cx + 23} ${cy - 13} L${cx + 15} ${cy + 1}Z`} fill={body} />
      <ellipse cx={cx + 23} cy={cy - 15} rx={7} ry={4.5} fill={body} transform={`rotate(12 ${cx + 23} ${cy - 15})`} />
      <circle cx={cx + 30} cy={cy - 13} r={2.4} fill={nose} />
      <circle cx={cx + 23} cy={cy - 17} r={1} fill="#1B1B1B" />
      {/* Oreja y astas */}
      <path d={`M${cx + 18} ${cy - 18} l-6 -2 l4 4Z`} fill={dark} />
      <g stroke={dark} strokeWidth={1.8} strokeLinecap="round" fill="none">
        <path d={`M${cx + 20} ${cy - 19} q-2 -8 -9 -11 M${cx + 17} ${cy - 25} l-5 -1 M${cx + 15} ${cy - 28} l-1 -4`} />
        <path d={`M${cx + 23} ${cy - 19} q1 -8 7 -12 M${cx + 26} ${cy - 26} l4 -1 M${cx + 28} ${cy - 29} l0 -4`} />
      </g>
      {/* Collar dorado */}
      <path d={`M${cx + 12} ${cy - 6} L${cx + 17} ${cy + 0}`} stroke="#FCC900" strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}

export default function SantaSleigh() {
  return (
    <div className="sleigh-layer" aria-hidden="true">
      <div className="sleigh-flight">
        <svg viewBox="0 0 300 110" className="sleigh-svg">
          {/* Estela de polvo de estrellas */}
          <g>
            <Sparkle x={62} y={78} s={1} />
            <Sparkle x={44} y={86} s={0.8} fill="#8EC5FF" />
            <Sparkle x={30} y={74} s={0.7} />
            <Sparkle x={16} y={88} s={0.55} fill="#8EC5FF" />
            <Sparkle x={6} y={78} s={0.45} />
            <circle cx={52} cy={70} r={1.6} fill="#FFE27A" />
            <circle cx={24} cy={82} r={1.3} fill="#FFE27A" />
          </g>

          {/* Riendas */}
          <g stroke="#FCC900" strokeWidth={1.4} fill="none">
            <path d="M156 60 Q180 66 200 58" />
            <path d="M156 60 Q215 70 256 58" />
          </g>

          <Reindeer cx={190} cy={60} />
          <Reindeer cx={246} cy={58} nose="#E0262E" />

          {/* Saco de regalos */}
          <path d="M88 55 Q84 30 100 28 Q114 30 110 55Z" fill="#1E6FE0" />
          <path d="M94 32 Q100 36 106 32" stroke="#FCC900" strokeWidth={2.4} fill="none" strokeLinecap="round" />

          {/* Papá Noel */}
          <circle cx={124} cy={48} r={12} fill="#D7263D" />
          <circle cx={126} cy={30} r={7} fill="#F6D2B5" />
          <path d="M119 31 Q120 44 128 44 Q134 42 133 31 Q126 36 119 31Z" fill="#fff" />
          <path d="M118 28 L134 27 L120 15Z" fill="#D7263D" />
          <rect x={117} y={25.5} width={18} height={4} rx={2} fill="#fff" />
          <circle cx={119.5} cy={15} r={2.8} fill="#fff" />
          <circle cx={128} cy={30} r={0.9} fill="#1B1B1B" />
          {/* Brazo con las riendas */}
          <path d="M130 46 Q142 48 152 58" stroke="#D7263D" strokeWidth={5} strokeLinecap="round" fill="none" />
          <circle cx={153} cy={59} r={2.6} fill="#fff" />

          {/* Trineo */}
          <path d="M82 52 Q76 36 90 34 L96 34 Q88 42 92 52 L150 52 Q162 52 160 64 L156 78 L96 78 Q82 78 82 52Z" fill="#D7263D" />
          <path d="M92 52 L150 52 Q162 52 160 64" stroke="#FCC900" strokeWidth={2.4} fill="none" />
          <path d="M98 66 Q112 58 126 66 Q140 74 152 64" stroke="#FCC900" strokeWidth={1.6} fill="none" opacity={0.85} />
          {/* Patín con espiral delantera */}
          <g stroke="#FCC900" strokeWidth={3} fill="none" strokeLinecap="round">
            <path d="M100 78 L100 88 M148 78 L148 88" />
            <path d="M78 88 L160 88 Q174 88 172 78 Q170 71 164 75" />
          </g>
        </svg>
      </div>
    </div>
  );
}
