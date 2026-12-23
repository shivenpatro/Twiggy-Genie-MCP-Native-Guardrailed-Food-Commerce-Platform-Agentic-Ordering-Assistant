import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — MCP-Native Guardrailed Food Commerce",
  description:
    "Order safely via natural language, Hinglish, voice, or shared group carts powered by Twiggy Remote MCP Server with zero-trust guardrails.",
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
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#090B10] text-zinc-100 antialiased font-sans selection:bg-orange-500/30 selection:text-orange-100">
        {children}
      </body>
    </html>
  );
}
