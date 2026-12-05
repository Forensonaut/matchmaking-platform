import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Matchmaking — Partnership intelligence", description: "Discover better-fit partners for your next event." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
