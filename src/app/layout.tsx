import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { RegistrarServiceWorker } from "@/components/registrar-sw";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Las Flores · Finanzas", template: "%s · Las Flores" },
  description: "Gestión financiera de Corporación Las Flores: flujos de caja, estado de resultados e indicadores.",
  icons: { icon: "/logos/flores-icon.png", apple: "/app/apple-touch-icon.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0d1b2e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" suppressHydrationWarning className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <RegistrarServiceWorker />
      </body>
    </html>
  );
}
