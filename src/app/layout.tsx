import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { PwaExperience } from "@/components/pwa/PwaExperience";
import { AppOpening } from "@/components/pwa/AppOpening";
import { OpeningCrest } from "@/components/brand/OpeningCrest";
import { handoffScript } from "@/components/pwa/opening-handoff";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Racha Fortalaka",
  description: "App oficial do Racha Fortalaka.",
  applicationName: "Racha Fortalaka",
  appleWebApp: { capable: true, title: "FORTALAKA", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "any" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#171717',
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      style={{ backgroundColor: "#171717" }}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <script dangerouslySetInnerHTML={{ __html: handoffScript }} />
        <AppOpening><OpeningCrest draw /></AppOpening>
        <PwaExperience />
        {children}
      </body>
    </html>
  );
}
