import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  // The public marketing page is served as a standalone document by app/route.ts
  // and injects its own SEO head. Everything rendered through this root layout
  // is an authenticated product screen, which must not be indexed.
  metadataBase: new URL("https://signflow.cn"),
  title: {
    default: "SignFlow — Lead-to-install workflow for sign companies",
    template: "%s | SignFlow",
  },
  description: "Lead-to-install workflow for sign companies.",
  applicationName: "SignFlow",
  robots: {
    index: false,
    follow: false,
  },
  openGraph: {
    type: "website",
    siteName: "SignFlow",
    title: "SignFlow — Lead-to-install workflow for sign companies",
    description: "Lead-to-install workflow for sign companies.",
    url: "https://signflow.cn",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico?v=20261212" sizes="any" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var t=localStorage.getItem("signflow-theme");document.documentElement.dataset.theme=t==="light"||t==="dark"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){document.documentElement.dataset.theme=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
