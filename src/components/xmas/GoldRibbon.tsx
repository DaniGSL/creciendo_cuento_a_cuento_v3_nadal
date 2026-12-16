/** Cinta dorada del Premi Jo Innovo 2026 (nombre oficial, se muestra en catalán). */
export default function GoldRibbon({ className = "" }: { className?: string }) {
  return (
    <div
      className={`gold-ribbon inline-flex items-center gap-2 sm:whitespace-nowrap pl-5 pr-6 py-1.5 text-[12px] md:text-[13px] lg:text-sm leading-tight text-[#0B1F73] ${className}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#0B1F73" aria-hidden="true" className="flex-shrink-0">
        <path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v2H8v-2h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3V3Zm0 4H6v1a2 2 0 0 0 1.2 1.8A5 5 0 0 1 7 8V7Zm10 0v1c0 .6-.1 1.2-.2 1.8A2 2 0 0 0 18 8V7h-1ZM6 20h12v2H6v-2Z" />
      </svg>
      <span>
        <strong className="font-extrabold">Premi Jo Innovo 2026</strong>
        <span className="hidden sm:inline"> - Atenció centrada en la persona i orientada a valor</span>
      </span>
    </div>
  );
}
