"use client";

/**
 * Tió de Nadal interactivo mientras se genera el cuento.
 *
 * Flota en 3D sobre la plataforma (capa fija con el fondo atenuado):
 * se balancea, se inclina hacia el puntero y proyecta una sombra en el suelo.
 * - Escritorio (puntero fino): aparece un palo en lugar del cursor; cada
 *   golpe sobre el Tió le hace soltar un regalito por detrás.
 * - Móvil/tableta: se le dan toques con el dedo (con vibración corta si
 *   el dispositivo la admite).
 * - Teclado: el Tió es un botón; Intro/Espacio cuentan como golpe.
 * Cuando el cuento está listo (`done`), suelta el regalo grande, se despide
 * y la capa desaparece; `onFinished` avisa para navegar al cuento.
 *
 * Todo es SVG en línea + CSS (globals.css, .tio-*): sin imágenes ni
 * peticiones extra. Con prefers-reduced-motion no se mueve ni flota, y al
 * terminar se avisa al momento.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Gift = { id: number; slot: number; color: string; ribbon: string };
type Burst = { id: number; x: number; y: number };

/** Huecos del montón de regalos (coordenadas del viewBox), de abajo arriba. */
const SLOTS: { x: number; y: number }[] = [
  { x: -26, y: 190 }, { x: -6, y: 190 }, { x: 14, y: 190 }, { x: 34, y: 190 },
  { x: -16, y: 176 }, { x: 4, y: 176 }, { x: 24, y: 176 },
  { x: -6, y: 162 }, { x: 14, y: 162 },
  { x: 4, y: 148 },
];
const GIFT_COLORS: [string, string][] = [
  ["#1E6FE0", "#FCC900"],
  ["#D7263D", "#FFFFFF"],
  ["#FCC900", "#D7263D"],
  ["#2E9E5B", "#FCC900"],
  ["#8EC5FF", "#0A3FB8"],
  ["#FFFFFF", "#D7263D"],
];
/** Punto por donde salen los regalos: bajo la manta, en la parte trasera. */
const SPAWN = { x: 62, y: 178 };
const MAX_BURSTS = 6;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const FINE_POINTER = "(hover: hover) and (pointer: fine)";
function subscribeFinePointer(cb: () => void) {
  const mq = window.matchMedia(FINE_POINTER);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function getFinePointer() {
  return window.matchMedia(FINE_POINTER).matches;
}

function GiftBox({ color, ribbon, w = 16, h = 14 }: { color: string; ribbon: string; w?: number; h?: number }) {
  return (
    <g>
      <rect x={-w / 2} y={-h} width={w} height={h} rx={2} fill={color} stroke="rgba(11,31,115,0.18)" strokeWidth={0.8} />
      <rect x={-1.6} y={-h} width={3.2} height={h} fill={ribbon} />
      <rect x={-w / 2} y={-h * 0.62} width={w} height={2.6} fill={ribbon} />
      <path d={`M0 ${-h} q-6 -6 -6 -1 q0 3 6 1 q6 2 6 -1 q0 -5 -6 1Z`} fill={ribbon} />
    </g>
  );
}

export default function TioDeNadal({
  done = false,
  onFinished,
  hintPointer,
  hintTouch,
  doneText,
  label,
  status,
}: {
  done?: boolean;
  onFinished?: () => void;
  hintPointer: string;
  hintTouch: string;
  doneText: string;
  label: string;
  /** Texto de estado de la generación (escribiendo, revisando…). */
  status?: React.ReactNode;
}) {
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [hitKey, setHitKey] = useState(0);
  const finePointer = useSyncExternalStore(subscribeFinePointer, getFinePointer, () => false);
  const [leaving, setLeaving] = useState(false);
  const phase: "play" | "gift" | "leaving" = !done ? "play" : leaving ? "leaving" : "gift";
  const nextId = useRef(0);
  const count = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const tiltRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  const finishedRef = useRef(onFinished);
  useEffect(() => {
    finishedRef.current = onFinished;
  }, [onFinished]);

  // Bloquea el scroll de la página mientras flota el Tió
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Cuento listo: regalo grande → despedida → aviso para navegar
  useEffect(() => {
    if (!done) return;
    if (prefersReducedMotion()) {
      finishedRef.current?.();
      return;
    }
    const t1 = window.setTimeout(() => setLeaving(true), 1100);
    const t2 = window.setTimeout(() => finishedRef.current?.(), 1550);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [done]);

  const hit = useCallback((clientX?: number, clientY?: number) => {
    if (phase !== "play") return;
    const n = count.current++;
    const [color, ribbon] = GIFT_COLORS[n % GIFT_COLORS.length];
    const id = nextId.current++;
    const slot = n % SLOTS.length;
    // Un regalo por hueco: el nuevo sustituye al que hubiera
    setGifts((g) => [...g.filter((x) => x.slot !== slot), { id, slot, color, ribbon }]);
    setHitKey((k) => k + 1);
    const stage = stageRef.current;
    if (stage) {
      const r = stage.getBoundingClientRect();
      const x = clientX !== undefined ? clientX - r.left : r.width * 0.62;
      const y = clientY !== undefined ? clientY - r.top : r.height * 0.55;
      setBursts((b) => [...b.slice(-(MAX_BURSTS - 1)), { id, x, y }]);
    }
    if (!finePointer && typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        /* sin vibración */
      }
    }
  }, [phase, finePointer]);

  const onPointerMove = (e: React.PointerEvent) => {
    const stage = stageRef.current;
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (stickRef.current) {
      stickRef.current.style.setProperty("--x", `${x}px`);
      stickRef.current.style.setProperty("--y", `${y}px`);
      stickRef.current.dataset.visible = "true";
    }
    if (tiltRef.current && e.pointerType === "mouse") {
      // Inclinación suave hacia el puntero (máx. ~8°)
      const ry = ((x / r.width) - 0.5) * 16;
      const rx = (0.5 - (y / r.height)) * 10;
      tiltRef.current.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
      tiltRef.current.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    }
  };

  const onPointerLeave = () => {
    if (stickRef.current) stickRef.current.dataset.visible = "false";
    tiltRef.current?.style.setProperty("--ry", "0deg");
    tiltRef.current?.style.setProperty("--rx", "0deg");
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const stick = stickRef.current;
    if (stick && finePointer) {
      stick.classList.remove("is-swinging");
      void stick.offsetWidth; // reinicia la animación
      stick.classList.add("is-swinging");
    }
    const onTio = (e.target as Element).closest?.(".tio-hitbox");
    if (onTio) hit(e.clientX, e.clientY);
  };

  return (
    <div
      className={`tio-overlay${phase === "leaving" ? " is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        ref={stageRef}
        className={`tio-stage${finePointer ? " has-stick" : ""}`}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
      >
        <div className="tio-float">
          <div ref={tiltRef} className="tio-tilt">
            <button
              type="button"
              className="tio-button"
              aria-label={label}
              onClick={(e) => {
                // Los clics de ratón/dedo ya cuentan en pointerdown; aquí solo teclado
                if (e.detail === 0) hit();
              }}
            >
              <svg viewBox="-40 0 320 200" className="tio-svg" aria-hidden="true">
                <defs>
                  <linearGradient id="tio-bark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#A9713C" />
                    <stop offset="0.55" stopColor="#8A5A2E" />
                    <stop offset="1" stopColor="#5E3A1C" />
                  </linearGradient>
                  <radialGradient id="tio-face" cx="0.4" cy="0.38" r="0.7">
                    <stop offset="0" stopColor="#F6DDB0" />
                    <stop offset="0.7" stopColor="#E3B97E" />
                    <stop offset="1" stopColor="#C99459" />
                  </radialGradient>
                  <linearGradient id="tio-blanket" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#E8394F" />
                    <stop offset="1" stopColor="#A8182B" />
                  </linearGradient>
                  <linearGradient id="tio-cap" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#E8394F" />
                    <stop offset="1" stopColor="#B21D30" />
                  </linearGradient>
                </defs>

                {/* Montón de regalos (detrás del Tió) */}
                <g className="tio-pile">
                  {gifts.map((g) => {
                    const s = SLOTS[g.slot];
                    return (
                      <g
                        key={g.id}
                        className="tio-gift"
                        style={{
                          "--dx": `${s.x - SPAWN.x}px`,
                          "--dy": `${s.y - SPAWN.y}px`,
                          transform: `translate(${s.x}px, ${s.y}px)`,
                        } as React.CSSProperties}
                      >
                        <GiftBox color={g.color} ribbon={g.ribbon} />
                      </g>
                    );
                  })}
                </g>

                <g key={hitKey} className={`tio-body${hitKey > 0 ? " is-hit" : ""}`}>
                  {/* Vista frontal-lateral, estilo dibujo infantil con contorno marcado:
                      la cara mira hacia delante, el tronco se aleja hacia atrás
                      bajo la manta y la parte delantera se apoya en dos patitas. */}

                  {/* Tronco (lateral con vetas) */}
                  <path d="M212 66 L100 80 Q82 124 100 174 L216 166 Z" fill="#B5652B" stroke="#4A1E08" strokeWidth={3} strokeLinejoin="round" />
                  <g stroke="#7A3A12" strokeWidth={2.6} strokeLinecap="round" fill="none">
                    <path d="M182 82 Q164 86 154 82 Q142 78 128 86" />
                    <path d="M180 104 Q164 100 154 106 Q144 114 128 108" />
                    <path d="M150 92 q-6 6 -2 12" />
                    <path d="M182 128 Q166 124 158 132 Q150 140 132 134" />
                    <path d="M184 154 Q168 150 158 158 Q148 164 132 160" />
                    <path d="M164 142 q-6 4 -4 10" />
                  </g>

                  {/* Patitas delanteras */}
                  <g strokeLinecap="round">
                    <path d="M200 152 L186 191" stroke="#4A1E08" strokeWidth={12} />
                    <path d="M200 152 L186 191" stroke="#B5652B" strokeWidth={6.5} />
                    <path d="M232 152 L248 191" stroke="#4A1E08" strokeWidth={12} />
                    <path d="M232 152 L248 191" stroke="#B5652B" strokeWidth={6.5} />
                  </g>
                  <ellipse cx={248.5} cy={191} rx={4.5} ry={3.2} fill="#F2C08A" stroke="#4A1E08" strokeWidth={1.6} />

                  {/* Manta: cae sobre la parte trasera hasta el suelo */}
                  <path
                    d="M140 82 Q138 66 120 64 Q100 62 86 76 Q66 98 56 142 Q48 172 22 188 Q76 197 132 192 Q122 180 128 166 Q134 150 130 136 Q140 112 140 82 Z"
                    fill="#E3122E"
                    stroke="#4A1E08"
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  <path d="M122 76 Q102 78 90 96 Q76 120 70 154" stroke="#FF5468" strokeWidth={4} strokeLinecap="round" fill="none" opacity={0.7} />
                  <path d="M124 104 Q116 144 106 188" stroke="#A50E22" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.8} />

                  <g transform="translate(220 114) scale(0.84) translate(-206 -112)">
                  {/* Cara: corte del tronco */}
                  <ellipse cx={204} cy={110} rx={50} ry={54} fill="#B5652B" stroke="#4A1E08" strokeWidth={3} />
                  <ellipse cx={206} cy={112} rx={42} ry={46} fill="#F5BE86" stroke="#4A1E08" strokeWidth={2.2} />
                  <ellipse cx={208} cy={116} rx={30} ry={33} fill="none" stroke="#E2A56C" strokeWidth={1.6} opacity={0.8} />
                  {/* Corteza gruesa por encima de la cara */}
                  <path d="M156 100 Q160 60 204 56 Q250 56 254 100 Q248 70 206 68 Q166 70 156 100 Z" fill="#7A3A12" stroke="#4A1E08" strokeWidth={2.6} strokeLinejoin="round" />

                  <g className="tio-eyes-open">
                    <ellipse cx={190} cy={106} rx={9.5} ry={11} fill="#FFFFFF" stroke="#4A1E08" strokeWidth={2.4} />
                    <ellipse cx={222} cy={104} rx={9.5} ry={11} fill="#FFFFFF" stroke="#4A1E08" strokeWidth={2.4} />
                    <ellipse cx={191} cy={108} rx={5.4} ry={6.4} fill="#3A1A08" />
                    <ellipse cx={223} cy={106} rx={5.4} ry={6.4} fill="#3A1A08" />
                    <circle cx={193} cy={105} r={1.9} fill="#FFFFFF" />
                    <circle cx={225} cy={103} r={1.9} fill="#FFFFFF" />
                  </g>
                  <g className="tio-eyes-happy" stroke="#4A1E08" strokeWidth={3.2} strokeLinecap="round" fill="none">
                    <path d="M181 108 q9 -11 18 0" />
                    <path d="M213 106 q9 -11 18 0" />
                  </g>
                  {/* Mofletes */}
                  <ellipse cx={177} cy={126} rx={8.5} ry={7} fill="#F07F7A" opacity={0.85} />
                  <ellipse cx={238} cy={123} rx={8.5} ry={7} fill="#F07F7A" opacity={0.85} />
                  {/* Nariz roja */}
                  <circle cx={207} cy={122} r={9} fill="#E3122E" stroke="#4A1E08" strokeWidth={2.4} />
                  <circle cx={204} cy={119} r={2.6} fill="#FF8A95" />
                  {/* Sonrisa */}
                  <path d="M192 136 Q207 148 223 134" stroke="#4A1E08" strokeWidth={3} strokeLinecap="round" fill="none" />

                  {/* Gorro rojo con la punta caída hacia atrás */}
                  <g transform="translate(0 -9)">
                  <path
                    d="M206 34 Q176 20 152 38 Q140 48 146 58 Q152 64 158 58 Q166 46 190 46 Z"
                    fill="#E3122E"
                    stroke="#4A1E08"
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  <path
                    d="M164 74 Q164 38 202 28 Q236 24 248 52 Q252 64 248 74 Q206 54 164 74 Z"
                    fill="#E3122E"
                    stroke="#4A1E08"
                    strokeWidth={3}
                    strokeLinejoin="round"
                  />
                  <path d="M178 46 Q196 36 222 38" stroke="#FF5468" strokeWidth={3.4} strokeLinecap="round" fill="none" opacity={0.75} />
                  </g>
                  </g>

                  {/* Zona sensible a los golpes */}
                  <path
                    className="tio-hitbox"
                    d="M26 192 L60 120 L140 56 L190 20 L262 40 L262 120 L250 196 L160 196 Z"
                    fill="transparent"
                  />
                </g>

                {/* Regalo grande final: el cuento */}
                {phase !== "play" && (
                  <g className="tio-big-gift" style={{ transform: `translate(${SPAWN.x - 46}px, 192px)` }}>
                    <GiftBox color="#1E6FE0" ribbon="#FCC900" w={44} h={36} />
                  </g>
                )}
              </svg>
            </button>
          </div>
        </div>
        <div className="tio-shadow" aria-hidden="true" />

        {bursts.map((b) => (
          <span
            key={b.id}
            className="tio-burst"
            style={{ left: b.x, top: b.y }}
            aria-hidden="true"
          />
        ))}

        {finePointer && (
          <div ref={stickRef} className="tio-stick" data-visible="false" aria-hidden="true">
            <svg viewBox="0 0 80 80" width="100%" height="100%">
              <path d="M6 74 L74 6" stroke="#6B4423" strokeWidth={8} strokeLinecap="round" />
              <path d="M6 74 L74 6" stroke="#A9713C" strokeWidth={3} strokeLinecap="round" transform="translate(-1.5 -1.5)" />
              <path d="M38 42 L30 30" stroke="#6B4423" strokeWidth={4} strokeLinecap="round" />
              <ellipse cx={30} cy={28} rx={4} ry={2.4} fill="#2E9E5B" transform="rotate(-50 30 28)" />
            </svg>
          </div>
        )}
      </div>

      <div className="tio-caption" aria-live="polite">
        <p className="tio-hint">{phase === "play" ? (finePointer ? hintPointer : hintTouch) : doneText}</p>
        {phase === "play" && status}
      </div>
    </div>
  );
}
