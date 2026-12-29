import type { Metadata, Viewport } from "next";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/literata";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady: see what your client actually said",
  description: "Paste a client's request. See what is confirmed, what is unclear and what is missing, with the client's own words beside each point.",
};
export const viewport: Viewport = { themeColor: "#e8eef2" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
