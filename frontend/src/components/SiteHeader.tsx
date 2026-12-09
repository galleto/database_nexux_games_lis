"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectionStatus } from "./ConnectionStatus";

const NAV = [
  { href: "/", label: "Inicio" },
  { href: "/productos", label: "Catálogo" },
  { href: "/clientes", label: "Clientes" },
  { href: "/ventas", label: "Ventas" },
  { href: "/rentas", label: "Rentas" },
  { href: "/arquitectura", label: "Arquitectura" },
];

/** Encabezado de tienda: marca, navegacion principal y estado verificado de Oracle. */
export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-line-soft bg-abyss/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-8 px-4 py-3 sm:px-6 lg:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="NEXUS GAMES, inicio">
          <Logo />
          <span className="font-display text-[14px] font-semibold tracking-wide whitespace-nowrap text-ink sm:text-[15px]">
            NEXUS<span className="text-mute"> GAMES</span>
          </span>
        </Link>

        <nav aria-label="Principal" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
          {NAV.map(({ href, label }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative rounded-md px-3 py-2 text-sm whitespace-nowrap transition-colors ${
                  active ? "text-ink" : "text-mute hover:text-ink"
                }`}
              >
                {label}
                {active && <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-plasma" aria-hidden />}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto">
          <ConnectionStatus />
        </div>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#1c2338" stroke="#8e7dff" strokeOpacity=".55" />
      <path d="M9 23V9l14 14V9" fill="none" stroke="#8e7dff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
