import type { Metadata, Viewport } from "next";
import { Montserrat } from "next/font/google";
import { PwaServiceWorkerRegister } from "@/shared/components/pwa-register";
import "./globals.css";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-montserrat",
});

export const viewport: Viewport = {
  themeColor: "#0e1e30",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "SIKO KSP | Aplikasi Anggota & Administrasi Koperasi Sundawa",
  description:
    "Aplikasi PWA Koperasi Simpan Pinjam Sundawa: Portal Anggota Mobile, Simpanan, Pinjaman, Approval, dan Akuntansi SAK EP terintegrasi.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SIKO KSP",
  },
  icons: {
    icon: "/api/pwa-icon?size=192",
    apple: "/api/pwa-icon?size=192",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${montserrat.variable} h-full bg-sundawa-bg antialiased`}>
      <body className="min-h-full flex flex-col text-sundawa-text">
        <PwaServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
