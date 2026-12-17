"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Transición "pasar página" tras entrar con el código de acceso.
 *
 * La pantalla de acceso deja una marca en sessionStorage justo antes de
 * navegar; al montarse el área principal, una hoja con el cielo azul del
 * acceso se levanta por la esquina inferior y se pliega hacia el lomo como la
 * página de un libro, descubriendo el inicio.
 *
 * Cómo se dibuja: la esquina de la hoja viaja en arco hasta el otro lado y la
 * línea de pliegue es la mediatriz entre la esquina original y su posición
 * actual. La parte de la hoja que queda tras el pliegue se recorta (clip-path)
 * y se muestra reflejada (matrix) con el reverso de papel. Un
 * requestAnimationFrame de 2 s actualiza unos pocos estilos por fotograma.
 *
 * - Se pinta DESPUÉS de que el inicio ya está cargado: no retrasa la navegación.
 * - pointer-events: none → nunca impide tocar la página.
 * - Sin animación con prefers-reduced-motion.
 * - En RTL (árabe/urdu) toda la capa se refleja: el lomo queda a la derecha.
 */

const FLAG = "xmas-page-turn";
/** Si la navegación tarda más que esto, ya no tiene sentido animar. */
const MAX_AGE_MS = 15_000;
const DURATION_MS = 2000;
/** Cuánto sube la esquina (fracción de la altura) a mitad del giro. */
const LIFT = 0.35;

/** Llamar justo antes de navegar desde la pantalla de acceso. */
export function requestPageTurn() {
  try {
    sessionStorage.setItem(FLAG, String(Date.now()));
  } catch {
    // Modo privado sin almacenamiento: simplemente no hay transición.
  }
}

function consumePageTurn(): boolean {
  try {
    const raw = sessionStorage.getItem(FLAG);
    if (!raw) return false;
    sessionStorage.removeItem(FLAG);
    if (Date.now() - Number(raw) > MAX_AGE_MS) return false;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

type Pt = [number, number];

/** Recorta un polígono convexo con el semiplano (P - m)·n >= 0. */
function clipHalfPlane(poly: Pt[], m: Pt, n: Pt): Pt[] {
  const side = (p: Pt) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1];
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

const EMPTY_CLIP = "polygon(0 0, 0 0, 0 0)";
const toClip = (poly: Pt[]) =>
  poly.length < 3
    ? EMPTY_CLIP
    : `polygon(${poly.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})`;

// Aceleración suave tipo seno: arranca y se posa sin brusquedad (más natural a 2 s)
const ease = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

export default function PageTurnReveal() {
  const [show, setShow] = useState(false);
  const frontRef = useRef<HTMLDivElement>(null);
  const flapRef = useRef<HTMLDivElement>(null);
  const foldRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);

  // useLayoutEffect: la hoja aparece antes del primer pintado del inicio,
  // así no se ve un parpadeo del contenido antes de que se pase.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única de sessionStorage al montar
    if (consumePageTurn()) setShow(true);
  }, []);

  useLayoutEffect(() => {
    if (!show) return;
    const front = frontRef.current;
    const flap = flapRef.current;
    const fold = foldRef.current;
    const shade = shadeRef.current;
    if (!front || !flap || !fold || !shade) return;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const page: Pt[] = [[0, 0], [W, 0], [W, H], [0, H]];
    let raf = 0;
    let start = 0;

    const draw = (p: number) => {
      // Posición de la esquina inferior: de (W,H) a (-W,H) pasando por arriba
      const tx = W - 2 * W * p;
      const ty = H - LIFT * H * Math.sin(Math.PI * p);
      const dx = W - tx;
      const dy = H - ty;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const n: Pt = [dx / len, dy / len]; // apunta hacia la esquina original
      const m: Pt = [(W + tx) / 2, (H + ty) / 2]; // punto de la línea de pliegue

      // Hoja que aún no se ha levantado
      front.style.clipPath = toClip(clipHalfPlane(page, m, [-n[0], -n[1]]));

      // Solapa: la parte tras el pliegue, reflejada sobre la línea de pliegue
      const k = 2 * (m[0] * n[0] + m[1] * n[1]);
      const a = 1 - 2 * n[0] * n[0];
      const bc = -2 * n[0] * n[1];
      const d = 1 - 2 * n[1] * n[1];
      flap.style.clipPath = toClip(clipHalfPlane(page, m, n));
      flap.style.transform = `matrix(${a},${bc},${bc},${d},${k * n[0]},${k * n[1]})`;

      // Sombra suave a lo largo del pliegue
      const angle = (Math.atan2(n[1], n[0]) * 180) / Math.PI;
      fold.style.transform = `translate(${m[0]}px, ${m[1]}px) rotate(${angle}deg)`;
      fold.style.opacity = String(Math.min(1, p * 6, (1 - p) * 4));
      shade.style.opacity = String(0.35 * (1 - p));
    };

    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / DURATION_MS);
      draw(ease(t));
      if (t < 1) raf = requestAnimationFrame(tick);
      else setShow(false);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [show]);

  if (!show) return null;

  return (
    <div className="page-turn" aria-hidden="true">
      <div ref={shadeRef} className="page-turn__shade" />
      <div ref={frontRef} className="page-turn__front xmas-sky" />
      <div ref={flapRef} className="page-turn__flap" style={{ clipPath: EMPTY_CLIP }} />
      <div ref={foldRef} className="page-turn__fold" style={{ opacity: 0 }} />
    </div>
  );
}
