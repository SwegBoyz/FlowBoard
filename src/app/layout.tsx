import type { Metadata } from "next";

import { ThemeProvider } from "@/components/shell/theme-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: "FlowBoard",
  description: "A workspace for project boards.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
