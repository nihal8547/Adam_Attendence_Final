import { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "../providers/AuthProvider";
import PwaInstallPrompt from "../components/PwaInstallPrompt";
import "./globals.css";

export const metadata: Metadata = {
  title: "Adam Attendance | Operations ERP",
  description: "Ultra-clean, modern operations & attendance management platform",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Adam Attendance",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} font-sans`}>
      <body className="min-h-screen bg-white text-slate-950 antialiased selection:bg-slate-900 selection:text-white">
        <AuthProvider>
          {children}
          <PwaInstallPrompt />
        </AuthProvider>
      </body>
    </html>
  );
}
