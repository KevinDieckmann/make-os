import { Suspense } from 'react';
import { UnternehmenPrivatView } from '@/components/os/unternehmen-privat/UnternehmenPrivatView';

export const metadata = { title: 'Unternehmen · MAKE OS' };

export default function UnternehmenPrivatPage() {
  return <Suspense><UnternehmenPrivatView /></Suspense>;
}
