import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VyapaarAI",
  description: "Order extraction and merchant records",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
