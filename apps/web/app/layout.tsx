import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@sdui/renderer-web/styles.css';
import './globals.css';
import { Providers } from '../components/providers';

export const metadata: Metadata = { title: 'SDUI PoC' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
