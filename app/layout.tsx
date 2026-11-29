import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// WrapWise fonts: Bricolage Grotesque (the logo font) for headings, Karla for everything else
const bricolage = localFont({
  src: "./fonts/bricolage-grotesque-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-bricolage",
  display: "swap",
});

const karla = localFont({
  src: "./fonts/karla-latin-wght-normal.woff2",
  weight: "200 800",
  variable: "--font-karla",
  display: "swap",
});

export const metadata: Metadata = {
  title: "WrapWise",
  description: "Personalized gift ideas from Canadian stores",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} ${karla.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
