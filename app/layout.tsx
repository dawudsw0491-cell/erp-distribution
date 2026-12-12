import type { Metadata } from "next";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { Geist, Geist_Mono, Roboto } from "next/font/google";
import "./globals.css";
import MasterDataNavigationShell from "@/components/layout/master-data-navigation-shell";
import MasterDataLoading from "@/components/layout/master-data-loading";
import ActionFeedback from "@/components/feedback/action-feedback";
import NavigationProgress from "@/components/layout/navigation-progress";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "HEXA Core - Dynamic System Worjflow ",
  description: "ERP Distribution and Mobile Phone Trading Management System",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${roboto.variable} min-h-full antialiased`}
    >
      <body className="min-h-screen w-full">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <Suspense fallback={null}>
          <ActionFeedback />
        </Suspense>
        <MasterDataNavigationShell>
          <Suspense fallback={<MasterDataLoading />}>
            {children}
          </Suspense>
        </MasterDataNavigationShell>
      </body>
    </html>
  );
}
