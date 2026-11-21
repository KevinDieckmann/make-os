import { Suspense } from 'react';
import TeamCrm from '@/components/os/team/TeamCrm';

// Team-Freigaben (13.11. spät): Kontakte & Deals der freigegebenen Gesellschaften — nur für Team-Konten mit dem Modul „crm“
// (Middleware `OPERATIV_SEITEN`, Daten nur über /api/team/crm, gefiltert auf dem Server in lib/crm/team-sicht.ts).
export const metadata = { title: 'Kontakte & Deals · MAKE OS' };

export default function Seite() {
  return (
    <Suspense>
      <TeamCrm />
    </Suspense>
  );
}
