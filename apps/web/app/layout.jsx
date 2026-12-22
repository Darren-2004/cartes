import "./globals.css";
import "../styles/tokens.css";
import { Fraunces, DM_Sans } from "next/font/google";

const fraunces = Fraunces({ subsets:["latin"], variable:"--fraunces-font" });
const dmSans = DM_Sans({ subsets:["latin"], variable:"--dm-font" });

export const metadata = { title:"Check", description:"Jeu de cartes camerounais en ligne et hors ligne.", manifest:"/manifest.json" };
export default function RootLayout({children}) {
  return <html lang="fr" className={`${fraunces.variable} ${dmSans.variable}`}><body>{children}</body></html>;
}
