import type { Metadata } from "next";
import "./globals.css";
import "./launch.css";
import "./workspace-v2.css";

export const metadata: Metadata = {
  title: "Matchwork — Find the right event partners",
  description: "Research potential sponsors, mentors, judges and speakers worldwide. Review evidence, build a shortlist and manage partnership outreach in one private workspace.",
  applicationName: "Matchwork",
  openGraph: {
    title: "Matchwork — Find the right event partners",
    description: "From live partnership research to a shortlist worth pursuing. Early access for event organisers.",
    type: "website",
    siteName: "Matchwork"
  },
  twitter: { card: "summary", title: "Matchwork — Find the right event partners", description: "Discover potential partners, review sources and manage your outreach." }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-GB"><body>{children}</body></html>;
}
