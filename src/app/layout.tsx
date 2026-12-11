import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JCMT Subscription",
  description: "Multi-tenant lending operations SaaS",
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
