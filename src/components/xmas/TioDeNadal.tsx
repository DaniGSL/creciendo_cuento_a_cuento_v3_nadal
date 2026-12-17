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
  { x: 14, y: 166 }, { x: 34, y: 166 }, { x: 54, y: 166 }, { x: 74, y: 166 },
  { x: 24, y: 152 }, { x: 44, y: 152 }, { x: 64, y: 152 },
  { x: 34, y: 138 }, { x: 54, y: 138 },
  { x: 44, y: 124 },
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
const SPAWN = { x: 104, y: 138 };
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
              <svg viewBox="0 0 300 180" className="tio-svg" aria-hidden="true">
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
                  {/* Patitas */}
                  <g stroke="#5E3A1C" strokeWidth={7} strokeLinecap="round">
                    <path d="M226 140 L230 166" />
                    <path d="M248 138 L256 165" />
                  </g>

                  {/* Tronco */}
                  <rect x={96} y={92} width={170} height={60} rx={28} fill="url(#tio-bark)" />
                  <g stroke="#5E3A1C" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.55}>
                    <path d="M170 100 q14 3 26 0" />
                    <path d="M160 140 q18 4 34 -1" />
                    <path d="M200 120 q10 2 18 0" />
                  </g>
                  {/* Nudo */}
                  <ellipse cx={186} cy={146} rx={6} ry={3} fill="#6B4423" />

                  {/* Manta (tapa la parte trasera) */}
                  <path
                    d="M90 104 Q104 82 140 84 Q172 82 190 98 L194 150 Q176 160 160 154 Q140 162 122 154 Q104 162 88 152 Z"
                    fill="url(#tio-blanket)"
                  />
                  <g stroke="#FCC900" strokeWidth={2.4} fill="none" opacity={0.95}>
                    <path d="M92 140 Q120 148 150 144 Q176 142 193 138" />
                    <path d="M94 132 Q122 140 152 136 Q178 134 193 130" strokeWidth={1.2} />
                  </g>
                  <g fill="#FFFFFF" opacity={0.9}>
                    <circle cx={118} cy={110} r={1.6} />
                    <circle cx={146} cy={102} r={1.6} />
                    <circle cx={172} cy={112} r={1.6} />
                    <circle cx={132} cy={122} r={1.6} />
                    <circle cx={160} cy={124} r={1.6} />
                  </g>

                  {/* Cara (extremo cortado del tronco) */}
                  <ellipse cx={262} cy={122} rx={24} ry={31} fill="url(#tio-face)" />
                  <ellipse cx={262} cy={122} rx={16} ry={21} fill="none" stroke="#C99459" strokeWidth={1.2} opacity={0.6} />
                  <g className="tio-eyes-open">
                    <circle cx={255} cy={114} r={3.4} fill="#2A1A0E" />
                    <circle cx={270} cy={114} r={3.4} fill="#2A1A0E" />
                    <circle cx={256.2} cy={112.8} r={1.1} fill="#fff" />
                    <circle cx={271.2} cy={112.8} r={1.1} fill="#fff" />
                  </g>
                  <g className="tio-eyes-happy" stroke="#2A1A0E" strokeWidth={2.4} strokeLinecap="round" fill="none">
                    <path d="M251 115 q4 -5 8 0" />
                    <path d="M266 115 q4 -5 8 0" />
                  </g>
                  <circle cx={250} cy={124} r={3.6} fill="#F28C9B" opacity={0.75} />
                  <circle cx={275} cy={124} r={3.6} fill="#F28C9B" opacity={0.75} />
                  <path d="M253 126 Q262 136 271 126" stroke="#2A1A0E" strokeWidth={2.4} strokeLinecap="round" fill="none" />
                  <ellipse cx={262} cy={121} rx={2.4} ry={1.8} fill="#B87444" />

                  {/* Barretina */}
                  <path d="M240 96 C238 76 252 62 272 66 C284 70 286 86 284 96 Z" fill="url(#tio-cap)" />
                  <path d="M244 76 C240 64 252 58 262 60 C246 58 226 64 214 82 Q212 90 218 88 C226 78 236 76 246 82 Z" fill="url(#tio-cap)" />
                  <circle cx={216} cy={87} r={3.2} fill="#7A1020" />
                  <path d="M238 94 Q262 100 286 94 L286 100 Q262 106 238 100 Z" fill="#7A1020" />

                  {/* Zona sensible a los golpes */}
                  <rect className="tio-hitbox" x={86} y={58} width={206} height={112} rx={30} fill="transparent" />
                </g>

                {/* Regalo grande final: el cuento */}
                {phase !== "play" && (
                  <g className="tio-big-gift" style={{ transform: `translate(${SPAWN.x - 40}px, 168px)` }}>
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
