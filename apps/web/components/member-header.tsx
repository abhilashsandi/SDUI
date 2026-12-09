'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const destinations = [
  { href: '/', title: 'Overview' },
  { href: '/offers', title: 'Offers' },
  { href: '/profile', title: 'Profile' },
  { href: '/playground', title: 'Playground' },
];

export function MemberHeader() {
  const path = usePathname();
  return (
    <header className="member-header">
      <div className="member-bar">
        <Link href="/" className="wordmark"><span aria-hidden="true" className="brand-mark" />Member benefits</Link>
        <nav aria-label="Main navigation">
          {destinations.map(({ href, title }) => (
            <Link key={href} href={href} aria-current={path === href ? 'page' : path.startsWith(href + '/') ? 'location' : undefined}>
              {title}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
