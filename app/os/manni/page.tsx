import { Fragment, Suspense } from 'react';
import { MissionStart } from '@/components/os/manni/MissionStart';
import { TelegramSprung } from '@/components/os/manni/TelegramSprung';
import { ASSISTENT_NAME } from '@/lib/manni/name';

export const metadata = { title: `${ASSISTENT_NAME} · Vision Control · MAKE OS` };

export default function ManniPage() {
  // Sprung aus einem Link (22.12., A5 Telegram): `?karte=` / `?oeffne=` — liest die Adresse, darum Suspense.
  return (
    <Fragment>
      <MissionStart />
      <Suspense><TelegramSprung /></Suspense>
    </Fragment>
  );
}
