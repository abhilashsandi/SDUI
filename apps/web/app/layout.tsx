import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@sdui/renderer-web/styles.css';
import './globals.css';
import { MemberHeader } from '../components/member-header';
import { Providers } from '../components/providers';

export const metadata: Metadata = { title: 'Member benefits' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MemberHeader />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
