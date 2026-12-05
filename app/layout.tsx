import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Matchwork — Partnership intelligence",
  description: "Find the right organisations, build better introductions, and move partnerships forward."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
