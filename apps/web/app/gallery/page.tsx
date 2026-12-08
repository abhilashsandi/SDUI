import type { Metadata } from 'next';
import { Gallery } from '../../components/gallery';

export const metadata: Metadata = { title: 'Component gallery' };

export default function Page() {
  return <Gallery />;
}
