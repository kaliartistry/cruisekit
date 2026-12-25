import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "@/lib/firebase/auth";
import AnalyticsLoader from "@/components/shared/analytics-loader";
import UtmLandingTracker from "@/components/shared/utm-landing-tracker";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/config/app-store-urls";
import { CRUISEKIT_DESCRIPTION, CRUISEKIT_TAGLINE } from "@/lib/config/brand-facts";

// Self-hosted variable fonts (latin subset). Do not use next/font/google here:
// it fetches from Google at build time, which intermittently breaks the build.
const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans-latin.woff2",
  variable: "--font-jakarta",
  weight: "400 800",
  style: "normal",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  variable: "--font-inter",
  weight: "400 700",
  style: "normal",
  display: "swap",
});

const jetbrains = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  variable: "--font-jetbrains",
  weight: "400 700",
  style: "normal",
  display: "swap",
});

const SITE_TITLE = "CruiseKit — Everything You Need for Your Cruise";
const SITE_DESCRIPTION =
  "Free cruise planner app and true cruise cost calculator for hidden costs, port-time awareness, MyDay planning, and port days on iPhone and Android.";
const OG_IMAGE = {
  url: "/cruisekit_square.png",
  width: 512,
  height: 512,
  alt: "CruiseKit — cruise planning toolkit",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://cruisekit.app"),
  title: {
    default: SITE_TITLE,
    template: "%s | CruiseKit",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "cruise cost calculator",
    "cruise planning",
    "port day planner",
    "cruise group planning",
    "cruise loyalty tracker",
    "hidden cruise costs",
    "cruise day planner",
    "cruisekit",
  ],
  openGraph: {
    siteName: "CruiseKit",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    type: "website",
    locale: "en_US",
    url: "/",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${jakarta.variable} ${inter.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <head>
        <script
          id="cruisekit-consent-default"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = window.gtag || gtag;
              gtag('consent', 'default', {
                analytics_storage: 'denied',
                ad_storage: 'denied',
                ad_user_data: 'denied',
                ad_personalization: 'denied',
                wait_for_update: 500
              });
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <AuthProvider>{children}</AuthProvider>
        <AnalyticsLoader />
        <UtmLandingTracker />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": "https://cruisekit.app/#organization",
                  name: "CruiseKit",
                  url: "https://cruisekit.app",
                  description: CRUISEKIT_DESCRIPTION,
                  slogan: CRUISEKIT_TAGLINE,
                  logo: "https://cruisekit.app/cruisekit-logo-square.png",
                  founder: { "@type": "Person", name: "Kali McCarthy" },
                },
                {
                  "@type": "WebSite",
                  name: "CruiseKit",
                  url: "https://cruisekit.app",
                },
                {
                  "@type": "SoftwareApplication",
                  "@id": "https://cruisekit.app/#app",
                  name: "CruiseKit",
                  alternateName: "CruiseKit cruise planner app",
                  alternativeHeadline: CRUISEKIT_TAGLINE,
                  description: CRUISEKIT_DESCRIPTION,
                  applicationCategory: "TravelApplication",
                  operatingSystem: "iOS, Android",
                  availableOnDevice: "iPhone, Android devices",
                  url: "https://cruisekit.app",
                  publisher: { "@id": "https://cruisekit.app/#organization" },
                  downloadUrl: [APP_STORE_URL, PLAY_STORE_URL],
                  offers: {
                    "@type": "Offer",
                    price: "0",
                    priceCurrency: "USD",
                  },
                },
              ],
            }),
          }}
        />
      </body>
    </html>
  );
}
