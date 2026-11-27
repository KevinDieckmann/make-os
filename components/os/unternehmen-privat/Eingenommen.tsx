'use client';

// Eingenommen — bezahlte Rechnungen der Selbstständigkeit je Monat und Jahr. Nur Lesen über den vorhandenen Rechnungsweg
// (`useRechnungen`, der Server filtert nach Bereich Privat); gezählt wird wie in `rechnungsSummen`: Zustand „bezahlt“, Tag = bezahlt am, sonst Datum.

import { useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { LEUCHT } from '@/lib/make-one/design';
import { euroCent } from '@/lib/crm/angebote';
import { rechnungsZustand } from '@/lib/finanzen/rechnung/uebersicht';
import { localDay } from '@/lib/zeit';
import { anzahl } from '@/lib/text/zahlwort';
import { Karte, Ueberschrift, Liste, Zeile, Leer, Leerzustand, Kennzahl, Raster, Pillen } from '../ui';
import { useRechnungen } from '../rechnung/daten';

const MONAT = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export function Eingenommen() {
  const heute = localDay();
  const daten = useRechnungen({ bereich: 'privat' });
  const [jahr, setJahr] = useState(heute.slice(0, 4));

  const bezahlt = useMemo(() => (daten.stand?.rechnungen ?? [])
    .filter(r => rechnungsZustand(r, heute) === 'bezahlt')
    .map(r => ({ tag: r.bezahltAm ?? r.datum ?? '', cent: Math.round(r.betrag * 100) }))
    .filter(x => /^\d{4}-\d{2}/.test(x.tag)), [daten.stand, heute]);
  const jahre = useMemo(() => Array.from(new Set([heute.slice(0, 4), ...bezahlt.map(x => x.tag.slice(0, 4))])).sort().reverse(), [bezahlt, heute]);
  const imJahr = bezahlt.filter(x => x.tag.startsWith(jahr));
  const monate = MONAT.map((name, i) => {
    const m = `${jahr}-${String(i + 1).padStart(2, '0')}`;
    const z = imJahr.filter(x => x.tag.startsWith(m));
    return { name, cent: z.reduce((s, x) => s + x.cent, 0), n: z.length };
  });
  const summe = monate.reduce((s, m) => s + m.cent, 0);
  const monatNr = Number(heute.slice(5, 7));
  const dieserMonat = jahr === heute.slice(0, 4) ? monate[monatNr - 1].cent : null;

  if (daten.gesperrt) return null;
  if (!daten.stand) return <Karte i={0}><Leer>{daten.fehler ?? 'lade …'}</Leer></Karte>;
  if (bezahlt.length === 0) {
    return <Karte i={0}><Leerzustand symbol={<FileText size={22} />} titel="Noch nichts eingenommen">Sobald eine Rechnung als bezahlt markiert ist, erscheint sie hier — je Monat und Jahr.</Leerzustand></Karte>;
  }
  return (
    <>
      <Karte i={0} ton={LEUCHT.gut}>
        <Ueberschrift farbe={LEUCHT.gut} rechts={<Pillen liste={jahre.map(j => ({ id: j, label: j }))} aktiv={jahr} onWahl={setJahr} />}>Eingenommen</Ueberschrift>
        <Raster min={180}>
          <Kennzahl label={`Eingenommen ${jahr}`} wert={euroCent(summe)} ton={LEUCHT.gut} />
          {dieserMonat !== null && <Kennzahl label="Dieser Monat" wert={euroCent(dieserMonat)} />}
          <Kennzahl label="Bezahlte Rechnungen" wert={String(imJahr.length)} />
        </Raster>
      </Karte>
      <Karte i={1}>
        <Ueberschrift>Je Monat</Ueberschrift>
        <Liste>
          {monate.map(m => (
            <Zeile key={m.name} titel={m.name} unter={m.n ? anzahl(m.n, 'Rechnung', 'Rechnungen') : undefined}
              rechts={<span style={{ fontVariantNumeric: 'tabular-nums' }}>{m.cent ? euroCent(m.cent) : '—'}</span>} />
          ))}
        </Liste>
      </Karte>
    </>
  );
}
