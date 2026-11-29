import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Parali Grid: satellite straw supply for India's biogas plants",
  description:
    "Parali Grid reads Sentinel-1, Sentinel-2 and NASA fire data to show compressed biogas plants where paddy straw is lying now and how much is coming to their catchment.",
};

function Logo() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <rect x="1" y="1" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M1 8h20M1 15h20M8 1v20M15 1v20" stroke="currentColor" strokeWidth="0.75" opacity="0.5" />
      <rect x="8" y="8" width="7" height="7" fill="var(--color-straw)" />
    </svg>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={archivo.variable}>
      <body className="min-h-dvh">
        <header className="border-b border-rule">
          <nav className="mx-auto flex max-w-7xl items-center gap-6 px-5 py-3 text-sm" aria-label="Main">
            <Link href="/" className="flex items-center gap-2 font-bold condensed text-base">
              <Logo />
              Parali Grid
            </Link>
            <Link href="/#plants" className="text-ink-2 hover:text-ink">Plants</Link>
            <Link href="/live" className="text-ink-2 hover:text-ink">Live fires</Link>
            <Link href="/proof" className="text-ink-2 hover:text-ink">How accurate</Link>
          </nav>
        </header>
        {children}
        <footer className="mt-24 border-t border-rule">
          <div className="mx-auto max-w-7xl px-5 py-8 text-xs text-muted leading-relaxed">
            Data: NASA FIRMS VIIRS active fires, Copernicus Sentinel-1 and Sentinel-2 via Microsoft Planetary Computer,
            ESA WorldCover 2021. Basemap: Sentinel-2 cloudless by EOX (CC BY-NC-SA 4.0). Plant locations are
            approximate town centres from public announcements.
          </div>
        </footer>
      </body>
    </html>
  );
}
