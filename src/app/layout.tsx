import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Command Center",
  description: "Personal work, knowledge and resume dashboard",
};

// Runs before first paint. Applies the sidebar's "Reduce motion" choice (<html data-motion>), and
// plays the boot animation once per tab session: after the first load (or ~1.5s into it)
// <html data-booted> switches it off, so moving between pages doesn't replay it.
const BOOT_ONCE = `(function(){var d=document.documentElement;try{if(localStorage.getItem("cc-motion")==="reduced")d.dataset.motion="reduced";if(sessionStorage.getItem("cc-booted")){d.dataset.booted="";return}sessionStorage.setItem("cc-booted","1")}catch(e){}setTimeout(function(){d.dataset.booted=""},1500)})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: BOOT_ONCE sets data-booted / data-motion on <html> before React hydrates
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_ONCE }} />
      </head>
      <body className="min-h-full bg-bg text-text">{children}</body>
    </html>
  );
}
