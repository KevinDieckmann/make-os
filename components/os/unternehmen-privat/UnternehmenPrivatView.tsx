'use client';

// ─── Unternehmen (private App) — die Selbstständigkeit, nur das Nötigste (27.11., PRIVAT_APP_PLAN.md) ──────────────────────────────
// Sechs Reiter über `?reiter=` (nicht `?r=`: das öffnet in der Rechnungs-Übersicht eine Rechnung): Rechnungen · Angebote · Belege · Eingenommen · Steuern · Absender (Firmierung, Anschrift, Bank, Logo, Nummernkreis — dieselbe Pflege wie Unternehmen › Absender im Business).
// Nur vorhandene Bausteine und Schreibwege, gefiltert auf die Selbstständigkeit (`SELBST`); der Name kommt aus lib/einheiten.ts.
// Bewusst nicht: Markttraktion, Pipeline, Kampagnen, Heads, Business-Index.

import { Suspense, useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { KERN_EINHEITEN, type Gesellschaftskennung } from '@/lib/einheiten';
import { angebotAusAdresse } from '@/lib/crm/adresse';
import { unternehmenPrivatLink } from '@/lib/instanz/routen-arten';
import { Seite, Reiter } from '../ui';
import { RechnungenKarte } from '../rechnung/RechnungenKarte';
import { AngebotStart } from '../crm/angebot/AngebotStart';
import { useCrm } from '../crm/daten';
import { SteuernView } from '../steuern/SteuernView';
import { BelegErfassen } from './BelegErfassen';
import { Eingenommen } from './Eingenommen';
import { Gesellschaften as Absender } from '../crm/stammdaten/Gesellschaften';

/** Die Selbstständigkeit (Einzelunternehmen) — die Kennung ist die eine in lib/einheiten.ts. */
export const SELBST: Gesellschaftskennung = 'kdc';
const REITER = [
  { id: 'rechnungen', label: 'Rechnungen' },
  { id: 'angebote', label: 'Angebote' },
  { id: 'belege', label: 'Belege' },
  { id: 'eingenommen', label: 'Eingenommen' },
  { id: 'steuern', label: 'Steuern' },
  { id: 'absender', label: 'Absender' },
] as const;
type ReiterId = (typeof REITER)[number]['id'];
const istReiter = (x: string | null): x is ReiterId => REITER.some(r => r.id === x);

function Angebote() {
  const api = useCrm();
  const q = useSearchParams();
  const link = (id?: string) => unternehmenPrivatLink('angebote', id);
  return <AngebotStart api={api} {...angebotAusAdresse(q)} nurGesellschaft={SELBST} linkFuer={link} />;
}

export function UnternehmenPrivatView() {
  const router = useRouter();
  const pfad = usePathname();
  const q = useSearchParams();
  const rohReiter = q.get('reiter');
  const reiter: ReiterId = istReiter(rohReiter) ? rohReiter : 'rechnungen';
  const name = KERN_EINHEITEN.find(e => e.id === SELBST)?.label ?? 'Unternehmen';
  const wahl = useCallback((id: ReiterId) => router.push(`${pfad}?reiter=${id}`, { scroll: false }), [router, pfad]);

  return (
    <Seite titel="Unternehmen" unter={name}>
      <div className="ui-reiter-zeile"><Reiter liste={REITER.map(r => ({ id: r.id, label: r.label }))} aktiv={reiter} onWahl={wahl} ariaLabel="Unternehmen" /></div>
      {reiter === 'rechnungen' && <Suspense><RechnungenKarte bereich="privat" /></Suspense>}
      {reiter === 'angebote' && <Suspense><Angebote /></Suspense>}
      {reiter === 'belege' && <BelegErfassen firma={SELBST} />}
      {reiter === 'eingenommen' && <Eingenommen />}
      {reiter === 'steuern' && <SteuernView bereich="privat" nurEinheit={SELBST} />}
      {reiter === 'absender' && <Absender nur={SELBST as 'kdc'} />}
    </Seite>
  );
}
