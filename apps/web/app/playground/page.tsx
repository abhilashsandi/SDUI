import type { Metadata } from 'next';
import { Playground } from '../../components/playground';

export const metadata: Metadata = { title: 'JSON playground' };

export default function Page() {
  return <Playground />;
}
