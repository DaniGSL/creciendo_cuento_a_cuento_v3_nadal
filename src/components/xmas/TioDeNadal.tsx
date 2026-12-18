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
                  {/* Vista frontal-lateral: la parte trasera descansa en el suelo
                      bajo la manta y la delantera se alza sobre dos patitas. */}

                  {/* Patitas delanteras */}
                  <g strokeLinecap="round">
                    <path d="M198 150 L186 191" stroke="#4A2C14" strokeWidth={10} />
                    <path d="M198 150 L186 191" stroke="#8A5A2E" strokeWidth={4} transform="translate(-1.5 -1)" />
                    <path d="M236 148 L248 190" stroke="#4A2C14" strokeWidth={10} />
                    <path d="M236 148 L248 190" stroke="#8A5A2E" strokeWidth={4} transform="translate(-1.5 -1)" />
                  </g>

                  {/* Tronco en escorzo (de la parte trasera a la cara) */}
                  <path
                    d="M92 118 Q150 80 206 50 L232 158 Q166 172 104 184 Q70 182 70 152 Q70 126 92 118 Z"
                    fill="url(#tio-bark)"
                  />
                  <g stroke="#4A2C14" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.5}>
                    <path d="M150 92 q16 -9 30 -18" />
                    <path d="M164 150 q18 -4 34 -8" />
                    <path d="M170 116 q10 -4 20 -9" />
                    <path d="M156 128 q8 -2 14 -5" />
                  </g>
                  <ellipse cx={186} cy={134} rx={5} ry={3.4} fill="#5E3A1C" transform="rotate(-20 186 134)" />

                  {/* Manta sobre la parte trasera, cayendo hasta el suelo */}
                  <path
                    d="M58 186 Q52 152 68 128 Q98 102 138 84 Q156 76 170 74 Q180 118 178 170 Q162 178 150 174 Q136 184 120 180 Q100 190 84 184 Q72 192 58 186 Z"
                    fill="url(#tio-blanket)"
                  />
                  <g stroke="#FCC900" strokeWidth={2.6} fill="none" opacity={0.95}>
                    <path d="M60 168 Q110 156 177 150" />
                    <path d="M106 96 Q112 140 104 186" />
                    <path d="M146 80 Q156 128 150 174" />
                  </g>
                  <g stroke="#FFFFFF" strokeWidth={1.2} fill="none" opacity={0.7}>
                    <path d="M62 160 Q110 148 177 142" />
                    <path d="M112 93 Q118 140 112 182" />
                    <path d="M152 78 Q162 128 157 172" />
                  </g>
                  {/* Pliegues */}
                  <g stroke="#7A1020" strokeWidth={1.6} fill="none" opacity={0.45} strokeLinecap="round">
                    <path d="M84 150 q4 16 0 32" />
                    <path d="M132 120 q6 24 2 56" />
                  </g>

                  {/* Cara: extremo cortado del tronco, girado hacia quien mira */}
                  <ellipse cx={218} cy={104} rx={50} ry={56} fill="#5E3A1C" transform="rotate(-6 218 104)" />
                  <ellipse cx={220} cy={104} rx={44} ry={50} fill="url(#tio-face)" transform="rotate(-6 220 104)" />
                  <g fill="none" stroke="#C99459" strokeWidth={1.1} opacity={0.45}>
                    <ellipse cx={222} cy={106} rx={30} ry={35} transform="rotate(-6 222 106)" />
                    <ellipse cx={224} cy={108} rx={16} ry={19} transform="rotate(-6 224 108)" />
                  </g>
                  {/* Cejas */}
                  <g stroke="#3A2410" strokeWidth={2.4} strokeLinecap="round" fill="none">
                    <path d="M194 80 q7 -6 15 -2" />
                    <path d="M228 77 q8 -5 15 1" />
                  </g>
                  <g className="tio-eyes-open">
                    <ellipse cx={202} cy={93} rx={5.6} ry={7.4} fill="#1E140A" />
                    <ellipse cx={235} cy={91} rx={5.6} ry={7.4} fill="#1E140A" />
                    <circle cx={204} cy={90} r={2} fill="#fff" />
                    <circle cx={237} cy={88} r={2} fill="#fff" />
                  </g>
                  <g className="tio-eyes-happy" stroke="#1E140A" strokeWidth={3} strokeLinecap="round" fill="none">
                    <path d="M196 95 q6 -8 12 0" />
                    <path d="M229 93 q6 -8 12 0" />
                  </g>
                  {/* Mofletes */}
                  <ellipse cx={194} cy={113} rx={7} ry={5} fill="#F28C9B" opacity={0.7} />
                  <ellipse cx={245} cy={110} rx={7} ry={5} fill="#F28C9B" opacity={0.7} />
                  {/* Boca sonriente */}
                  <path d="M199 120 Q220 146 243 117 Q221 130 199 120 Z" fill="#6E1B12" />
                  <path d="M211 131 Q220 137 230 129 Q222 128 211 131 Z" fill="#E86A7A" />
                  {/* Nariz de rama que sobresale */}
                  <g>
                    <path d="M214 105 Q218 98 228 100 L236 104 Q238 110 232 112 L222 113 Q214 112 214 105 Z" fill="#8A5A2E" />
                    <ellipse cx={234.5} cy={107.5} rx={3.6} ry={4.4} fill="#E3B97E" transform="rotate(-10 234.5 107.5)" />
                    <ellipse cx={234.5} cy={107.5} rx={1.6} ry={2} fill="#C99459" transform="rotate(-10 234.5 107.5)" />
                  </g>

                  {/* Barretina: banda, copa y punta caída hacia atrás */}
                  <path d="M180 64 C178 36 206 18 232 22 C254 26 264 42 262 58 Q222 46 180 64 Z" fill="url(#tio-cap)" />
                  <path d="M226 24 C198 10 160 22 146 54 Q147 63 155 60 C166 42 188 36 212 40 Z" fill="url(#tio-cap)" />
                  <path d="M150 52 Q146 60 152 64 Q158 62 156 56 Z" fill="#7A1020" />
                  <path d="M176 62 Q220 44 264 56 L264 66 Q220 54 178 72 Z" fill="#7A1020" />

                  {/* Zona sensible a los golpes */}
                  <path
                    className="tio-hitbox"
                    d="M52 190 L60 120 L140 70 L180 14 L268 30 L274 110 L256 196 L170 196 Z"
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
