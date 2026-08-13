import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Context Window",
  description:
    "Fully automated daily two-host AI-news podcast script pipeline (TEXT v0.1). API-first; no visual UI.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
