import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";

export const metadata: Metadata = {
  title: "dailyOS",
  description: "개인 생산성과 생활 관리를 위한 PWA",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "dailyOS", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#c8b6ff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: 'try{if(localStorage.getItem("dailyos-web-theme")==="dark")document.documentElement.dataset.webTheme="dark"}catch{}' }} />
      </head>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}

