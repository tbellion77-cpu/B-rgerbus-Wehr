import type { Metadata, Viewport } from "next";
import { Jost } from "next/font/google";
import "./globals.css";

// Jost: Hausschrift der Stadt-Website wehr.de (geometrisch, modern, gut lesbar)
const sans = Jost({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "BürgerBus Wehr: Fahrplan und Live-Karte",
  description: "Abfahrten und Live-Karte des ehrenamtlichen Bürgerbusses der Stadt Wehr (Baden).",
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#f6f6f4", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={sans.variable} suppressHydrationWarning>
            <body>{children}</body>
    </html>
  );
}
