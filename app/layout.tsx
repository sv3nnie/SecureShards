import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "SecureShards | Securely split and recover secrets",
  applicationName: "SecureShards",
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", type: "image/x-icon" },
      { url: "/icon.svg?v=2", type: "image/svg+xml", sizes: "any" },
    ],
  },
  description:
    "Securely split and recover secrets using Shamir's Secret Sharing algorithm and end-to-end encryption.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="#f6f6f1" />
        <meta property="og:image" content="/secureshards.png" />
      </head>
      <body>{children}</body>
    </html>
  );
}
