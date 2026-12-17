"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import LangSelector from "./LangSelector";

export default function Nav() {
  const pathname = usePathname();
  const t = useTranslations("nav");

  const LINKS = [
    { href: "/", label: t("home") },
    { href: "/generar", label: t("generate") },
    { href: "/biblioteca", label: t("library") },
    { href: "/personajes", label: t("characters") },
    { href: "/profesionales", label: t("professionals") },
  ];

  return (
    <header className="hidden md:flex sticky top-0 z-40 w-full glass border-b border-[#D6E6FB]">
      <div className="max-w-6xl mx-auto w-full px-6 h-[68px] flex items-center justify-between">
        <Link href="/" className="font-display font-extrabold text-xl lg:text-2xl text-text-primary select-none">
          Creciendo Cuento a Cuento
        </Link>
        <nav className="flex items-center gap-6 lg:gap-10">
          {LINKS.map(({ href, label }) => {
            const active = href === "/" ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`relative text-base font-bold transition-colors py-1 text-text-primary ${
                  active
                    ? "after:absolute after:left-[-6px] after:right-[-6px] after:-bottom-2 after:h-[4px] after:rounded-full after:bg-primary"
                    : "hover:text-primary"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {/* Right side */}
        <div className="flex items-center gap-2">
          <LangSelector />
          <Link href="/perfil" className="text-text-primary hover:text-primary transition-colors" aria-label={t("profile")}>
            <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.982 18.725A7.488 7.488 0 0 0 12 15.75a7.488 7.488 0 0 0-5.982 2.975m11.963 0a9 9 0 1 0-11.963 0m11.963 0A8.966 8.966 0 0 1 12 21a8.966 8.966 0 0 1-5.982-2.275M15 9.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  );
}
