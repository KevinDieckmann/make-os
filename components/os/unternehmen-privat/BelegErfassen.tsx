'use client';

// Belege — Datei wählen, lesen lassen, per Klick übernehmen. Dieselben Wege wie „Beleg aus einer Mail“ (Inbox): /api/beleg liest nur,
// /api/beleg/uebernehmen schreibt erst nach dem Klick (Buchung bzw. Rechnung in `firma`, einmalig über `anfrageId`).

import { useRef, useState } from 'react';
import { Receipt } from 'lucide-react';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { datumDe } from '@/lib/finanzen/haushalt/monat';
import { neueKennung } from '@/lib/kennung';
import type { Gesellschaftskennung } from '@/lib/einheiten';
import { Karte, Ueberschrift, Knopf, Hinweis, Leerzustand } from '../ui';
import { senden } from '../inbox/daten';

interface Gelesen { partner?: string; datum?: string; betragBrutto?: number; betragNetto?: number; ustSatz?: number; kategorie?: string; zweck?: string; faellig?: string; rechnungsnummer?: string; richtung?: string; waehrung?: string; quelle?: string; format?: string; unsicher?: string[] }

export function BelegErfassen({ firma }: { firma: Gesellschaftskennung }) {
  const feldRef = useRef<HTMLInputElement>(null);
  const [laeuft, setLaeuft] = useState<'lesen' | 'speichern' | null>(null);
  const [beleg, setBeleg] = useState<Gelesen | null>(null);
  const [name, setName] = useState('');
  const [fehler, setFehler] = useState('');
  const [fertig, setFertig] = useState('');
  const [anfrageId, setAnfrageId] = useState(() => neueKennung('anf'));

  const lesen = async (datei: File) => {
    setLaeuft('lesen'); setFehler(''); setFertig(''); setName(datei.name);
    try {
      const b = new Uint8Array(await datei.arrayBuffer());
      let bin = '';
      for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
      const typ = /\.xml$/i.test(datei.name) ? 'application/xml' : datei.type || 'application/pdf';
      const x = await senden<{ beleg?: Gelesen; error?: string }>('/api/beleg', { datei: btoa(bin), medientyp: typ, name: datei.name });
      if (x.d.ok && x.d.beleg) setBeleg(x.d.beleg); else setFehler(String(x.d.error ?? x.d.fehler ?? (x.status === 403 ? 'Für Belege fehlt der Finanz-Zugang.' : 'Der Beleg ließ sich nicht lesen.')));
    } catch { setFehler('Der Beleg ließ sich nicht lesen.'); }
    setLaeuft(null);
  };
  const uebernehmen = async (ziel: 'buchung' | 'rechnung') => {
    if (!beleg) return;
    setLaeuft('speichern'); setFehler('');
    const r = await senden<{ angelegt?: string; wo?: string; error?: string }>('/api/beleg/uebernehmen', { ziel, firma, partner: beleg.partner, datum: beleg.datum, betragBrutto: beleg.betragBrutto, betragNetto: beleg.betragNetto, ustSatz: beleg.ustSatz, kategorie: beleg.kategorie, zweck: beleg.zweck, faellig: beleg.faellig, rechnungsnummer: beleg.rechnungsnummer, anfrageId });
    setLaeuft(null);
    if (r.d.ok) { setFertig(`Übernommen: ${r.d.angelegt ?? 'Beleg'}`); setBeleg(null); setAnfrageId(neueKennung('anf')); } else setFehler(String(r.d.error ?? r.d.fehler ?? 'Nicht übernommen.'));
  };
  const zahl = (n?: number) => (n == null ? '—' : `${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${beleg?.waehrung ?? 'EUR'}`);
  const ausgang = beleg?.richtung === 'ausgang';

  return (
    <Karte i={0} ton={LEUCHT.gut}>
      <Ueberschrift farbe={LEUCHT.gut} rechts={!beleg && <Knopf haupt onClick={() => feldRef.current?.click()} aus={!!laeuft}>{laeuft === 'lesen' ? 'liest …' : 'Beleg wählen'}</Knopf>}>Belege</Ueberschrift>
      <input ref={feldRef} type="file" accept="application/pdf,image/png,image/jpeg,image/webp,.xml" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void lesen(f); }} />
      {fehler && <Hinweis art="kritisch" rolle="alert">{fehler}</Hinweis>}
      {fertig && <Hinweis art="gut" rolle="status">{fertig}</Hinweis>}
      {!beleg ? (
        <Leerzustand symbol={<Receipt size={22} />} titel="Beleg ablegen" ton={LEUCHT.gut}>PDF, Foto oder E-Rechnung wählen. Das Lesen schreibt nichts — erst „Übernehmen“ legt ab.</Leerzustand>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: TYP.bedien }}>
            <span style={{ color: C.inkLeise }}>Datei</span><span>{name}</span>
            <span style={{ color: C.inkLeise }}>Partner</span><span>{beleg.partner || '—'}</span>
            <span style={{ color: C.inkLeise }}>Betrag</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{zahl(beleg.betragBrutto)}</span>
            <span style={{ color: C.inkLeise }}>Datum</span><span>{beleg.datum ? datumDe(beleg.datum) : '—'}</span>
            {beleg.rechnungsnummer && <><span style={{ color: C.inkLeise }}>Nummer</span><span>{beleg.rechnungsnummer}</span></>}
            {!!beleg.unsicher?.length && <><span style={{ color: C.inkLeise }}>Bitte prüfen</span><span>{beleg.unsicher.join(' · ')}</span></>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Knopf haupt onClick={() => uebernehmen(ausgang ? 'rechnung' : 'buchung')} aus={!!laeuft}>{ausgang ? 'Als Rechnung übernehmen' : 'Als Buchung übernehmen'}</Knopf>
            <Knopf leise onClick={() => uebernehmen(ausgang ? 'buchung' : 'rechnung')} aus={!!laeuft}>{ausgang ? 'Doch als Buchung' : 'Doch als Rechnung'}</Knopf>
            <Knopf leise onClick={() => setBeleg(null)} aus={!!laeuft}>Verwerfen</Knopf>
          </div>
        </div>
      )}
    </Karte>
  );
}
