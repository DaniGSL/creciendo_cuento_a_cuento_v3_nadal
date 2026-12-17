/**
 * Barra de progreso del formulario como guirnalda navideña: un cable con
 * bombillas que se van encendiendo a medida que se avanza de paso.
 *
 * Solo HTML/CSS (estilos .garland-* en globals.css). Siempre se enciende de
 * izquierda a derecha, también en árabe/urdu (decisión de Dani: el idioma del
 * cuento se elige más adelante en el propio formulario).
 * Con prefers-reduced-motion las luces se encienden sin parpadeo.
 */

const BULBS = 12;
const SAG = 9; // px que cuelga el cable entre dos enganches
const COLORS = ["#FCC900", "#E0262E", "#1E6FE0", "#2FA36B"];

export default function StepGarland({ progress, label }: { progress: number; label: string }) {
  const lit = Math.round((progress / 100) * BULBS);

  // Cable: un festón por bombilla, colgando entre enganches (coordenadas en %)
  let d = "M0 2";
  for (let i = 0; i < BULBS; i++) {
    const x0 = (i / BULBS) * 100;
    const x1 = ((i + 1) / BULBS) * 100;
    d += ` Q${(x0 + x1) / 2} ${2 + SAG * 2} ${x1} 2`;
  }

  return (
    <div
      className="garland"
      dir="ltr"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      aria-label={label}
    >
      <svg className="garland__wire" viewBox={`0 0 100 ${SAG * 2 + 4}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={d} fill="none" stroke="#4B5B86" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: BULBS }, (_, i) => {
        const on = i < lit;
        const color = COLORS[i % COLORS.length];
        return (
          <span
            key={i}
            aria-hidden="true"
            className={`garland__bulb${on ? " is-on" : ""}`}
            style={
              {
                left: `${((i + 0.5) / BULBS) * 100}%`,
                top: `${SAG + 4}px`,
                "--bulb": color,
                // Al encender, las bombillas se van prendiendo una tras otra
                transitionDelay: on ? `${(i % 4) * 90}ms` : "0ms",
                animationDelay: `${(i * 0.37) % 2.4}s`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}
