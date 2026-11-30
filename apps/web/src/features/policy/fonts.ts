import { Inter, Source_Serif_4 } from "next/font/google";

// Reading fonts for the policy page only. next/font downloads them at build time and serves them from our own
// origin (no request to Google from the browser). The CSS variables are set on the reader's root element.
export const readingSerif = Source_Serif_4({ subsets: ["latin"], display: "swap", variable: "--font-policy-serif" });
export const readingSans = Inter({ subsets: ["latin"], display: "swap", variable: "--font-policy-sans" });
