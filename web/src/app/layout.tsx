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
      <body className="flex min-h-dvh flex-col">
        <header className="border-b border-rule">
          <nav className="flex items-center gap-5 overflow-x-auto px-5 py-3 text-sm whitespace-nowrap" aria-label="Main">
            <Link href="/" className="flex items-center gap-2 font-bold condensed text-base">
              <Logo />
              Parali Grid
            </Link>
            <Link href="/" className="text-ink-2 hover:text-ink">Plants</Link>
            <Link href="/replay" className="text-ink-2 hover:text-ink">Season replay</Link>
            <Link href="/accuracy" className="text-ink-2 hover:text-ink">Accuracy</Link>
            <Link href="/why" className="ml-auto text-ink-2 hover:text-ink">Why Parali Grid</Link>
            <Link href="/how" className="text-ink-2 hover:text-ink">How it works</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
