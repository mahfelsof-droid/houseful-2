import type { Metadata, Viewport } from "next";
import "./globals.css";


export const metadata: Metadata = {
  title: { default: "Houseful — find your room and your people", template: "%s · Houseful" },
  description: "Student housing in St.Gallen where you meet the household before the room. Demo build.",
};

export const viewport: Viewport = { themeColor: "#f3f4f6", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CH">
      <head>
        {/* Satoshi by Indian Type Foundry, served by Fontshare under the ITF Free Font License (not redistributed in this repo). */}
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700,900&display=swap" />
      </head>
      <body className="min-h-dvh bg-paper text-ink antialiased">
        <a href="#main" className="sr-only z-50 rounded-full bg-pine px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
