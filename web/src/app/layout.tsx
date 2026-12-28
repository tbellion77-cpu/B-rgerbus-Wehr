import type { Metadata, Viewport } from "next";
import { Jost } from "next/font/google";
import "./globals.css";

// Jost: Hausschrift der Stadt-Website wehr.de (geometrisch, modern, gut lesbar)
const sans = Jost({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "BürgerBus Wehr: Fahrplan und Live-Karte",
  description: "Abfahrten und Live-Karte des ehrenamtlichen Bürgerbusses der Stadt Wehr (Baden).",
  formatDetection: { telephone: false },
  manifest: "/manifest.webmanifest",
  applicationName: "BürgerBus",
  appleWebApp: { capable: true, title: "BürgerBus", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }] },
};

export const viewport: Viewport = { themeColor: "#f2f2f0", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={sans.variable} suppressHydrationWarning>
      <body>
        {/* gemerkte dunkle Ansicht vor dem ersten Bild setzen */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("bb-theme")==="dunkel"){document.documentElement.dataset.theme="dark"}}catch(e){}` }} />
        {children}
      </body>
    </html>
  );
}
