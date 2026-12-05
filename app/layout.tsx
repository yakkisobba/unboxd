import type { Metadata } from 'next';
import './globals.css';
import { SpeedInsights } from "@vercel/speed-insights/next";

const TITLE = 'unboxd';
const DESCRIPTION = 'Your Letterboxd diary, unwrapped.';

export const metadata: Metadata = {
  // used to turn the preview image path into a full URL for link previews
  metadataBase: new URL('https://gounboxd.vercel.app'),
  title: TITLE,
  description: DESCRIPTION,
  icons: {
    icon: '/ic_unboxd.png',
  },
  // link previews (Instagram, iMessage, WhatsApp, Discord, Facebook…)
  // the image comes from app/opengraph-image.png automatically
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
    siteName: 'unboxd',
    type: 'website',
    locale: 'en_US',
  },
  // X / Twitter — large image card (uses the same image)
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
