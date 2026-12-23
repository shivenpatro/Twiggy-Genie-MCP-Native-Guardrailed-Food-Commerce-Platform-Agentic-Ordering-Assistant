import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — Zero-Trust AI Food Commerce & Remote MCP",
  description:
    "Order safely via plain English, Hinglish, voice, or shared group carts — backed by 120 restaurants, 3,000 dishes, and a zero-trust Remote MCP Server.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#08080A] text-zinc-100 antialiased font-sans selection:bg-[#FF5A1F]/30 selection:text-orange-100">
        {children}
      </body>
    </html>
  );
}
