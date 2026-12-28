import "./globals.css";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "BAÜN Oyun Geliştirme Kampı ve Game Jam",
};

// Çerez okuması sayfaları dinamik yapar. CSP nonce'u da her istekte yeni HTML gerektirir.
export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get("tema")?.value === "light" ? "light" : "dark";
  return <html lang="tr" data-theme={theme}><body>{children}</body></html>;
}
