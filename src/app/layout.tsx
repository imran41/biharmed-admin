import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { AdminNavbar } from "@/components/admin-navbar";
import { PwaRegister } from "@/components/pwa-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#28328C",
  width: "device-width",
  initialScale: 1,
};

function getAdminBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
  if (!raw) return "https://admin.biharmed.com";
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    return new URL(withProto).origin;
  } catch {
    return "https://admin.biharmed.com";
  }
}

export const metadata: Metadata = {
  title: "BiharMed Admin Console",
  description: "Standalone administration portal for BiharMed Healthcare Directory.",
  metadataBase: new URL(getAdminBaseUrl()),
  alternates: {
    canonical: "/",
  },
  robots: {
    index: false,
    follow: false,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BiharMed Admin",
  },
  icons: {
    icon: "/biharmed-icon.png",
    apple: "/biharmed-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen flex flex-col bg-[#F5F7FA] text-[#333333] antialiased`}
      >
        <Providers>
          <PwaRegister />
          <AdminNavbar />
          <main className="flex-1">{children}</main>
          <footer className="bg-[#28328C] py-4 text-center text-xs text-blue-100">
            BiharMed Administration Portal • Restricted Access
          </footer>
        </Providers>
      </body>
    </html>
  );
}
