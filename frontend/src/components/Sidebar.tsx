"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package } from "lucide-react";
import { ConnectionStatus } from "./ConnectionStatus";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/productos", label: "Productos", icon: Package },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="flex shrink-0 flex-col border-b border-ink-800 bg-ink-900 md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0">
      <div className="flex items-center gap-3 px-5 py-5">
        <Logo />
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-[0.18em] text-white">NEXUS</div>
          <div className="font-mono text-[10px] tracking-[0.25em] text-mute">GAMES · IMS</div>
        </div>
      </div>

      <nav aria-label="Principal" className="flex gap-1 px-3 pb-3 md:flex-col md:pb-0">
        <span className="hidden px-3 pt-2 pb-2 font-mono text-[10px] tracking-[0.2em] text-mute/70 uppercase md:block">
          Operacion
        </span>
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-ink-800 text-white shadow-[inset_2px_0_0_var(--color-signal)]"
                  : "text-mute hover:bg-ink-850 hover:text-soft"
              }`}
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto hidden p-4 md:block">
        <ConnectionStatus />
      </div>
    </aside>
  );
}

function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="7" fill="#111826" stroke="#2dd4bf" strokeOpacity=".5" />
      <path d="M9 23V9l14 14V9" fill="none" stroke="#2dd4bf" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
