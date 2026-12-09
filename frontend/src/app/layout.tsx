import type { Metadata } from "next";
import { Onest, Unbounded, IBM_Plex_Mono } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { HealthProvider } from "@/components/HealthProvider";
import { ToastProvider } from "@/components/Toast";
import "./globals.css";

// Unbounded: titulos y portadas (ancha, propia de las cajas de videojuegos).
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], weight: ["500", "600", "700"] });
// Onest: texto de interfaz.
const onest = Onest({ variable: "--font-onest", subsets: ["latin"], weight: ["400", "500", "600"] });
// Monoespaciada solo para codigo real: SKU y sentencias SQL.
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "NEXUS GAMES · Inventario de videojuegos",
  description: "Tienda e inventario de videojuegos conectado a Oracle Autonomous Database (Oracle Cloud)",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${onest.variable} ${unbounded.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <HealthProvider>
          <ToastProvider>
            <SiteHeader />
            <main className="mx-auto w-full max-w-[1400px] px-4 pb-16 sm:px-6 lg:px-10">{children}</main>
          </ToastProvider>
        </HealthProvider>
      </body>
    </html>
  );
}
