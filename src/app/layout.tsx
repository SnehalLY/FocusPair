import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FocusPair — grow together",
  description: "A private shared study diary, focus room and gentle accountability space.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
