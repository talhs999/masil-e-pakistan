import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import SplashIntro from '@/components/SplashIntro';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Masail-e-Pakistan · Civic Action, Water & Emergency Platform',
  description:
    'Report street waste, standing water, or water leaks across Karachi & Pakistan, track officer-verified cleanups, and reach emergency services in one tap.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${mono.variable}`}>
      <body>
        <SplashIntro />
        <div id="app-shell">{children}</div>
      </body>
    </html>
  );
}
