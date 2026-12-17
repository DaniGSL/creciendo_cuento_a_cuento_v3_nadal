"use client";

import { useLayoutEffect, useState } from "react";

/**
 * Transición "pasar página" tras entrar con el código de acceso.
 *
 * La pantalla de acceso deja una marca en sessionStorage justo antes de
 * navegar; al montarse el área principal, una hoja con el cielo azul del
 * acceso gira sobre su lomo como la página de un libro y descubre el inicio.
 *
 * - Se pinta DESPUÉS de que el inicio ya está cargado: no retrasa la navegación.
 * - pointer-events: none → nunca impide tocar la página.
 * - Solo CSS (transform/opacity), < 1 s. Sin animación con prefers-reduced-motion.
 * - En RTL (árabe/urdu) el lomo está a la derecha y la hoja gira hacia la derecha.
 */

const FLAG = "xmas-page-turn";
/** Si la navegación tarda más que esto, ya no tiene sentido animar. */
const MAX_AGE_MS = 15_000;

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

export default function PageTurnReveal() {
  const [show, setShow] = useState(false);

  // useLayoutEffect: la hoja aparece antes del primer pintado del inicio,
  // así no se ve un parpadeo del contenido antes de que gire.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única de sessionStorage al montar
    if (consumePageTurn()) setShow(true);
  }, []);

  if (!show) return null;

  return (
    <div className="page-turn" aria-hidden="true">
      <div className="page-turn__shade" />
      <div
        className="page-turn__leaf"
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setShow(false);
        }}
      >
        <div className="page-turn__front xmas-sky" />
        <div className="page-turn__back" />
      </div>
    </div>
  );
}
