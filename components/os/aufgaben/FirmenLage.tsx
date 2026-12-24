'use client';
// ─── Lage einer Firma im Aufgaben-Space (24.12., Kevin + Malin: „Aufgabenmanagement pro Firma … sauber nutzen können“) ───────────────
// Antwort zuerst (DESIGN_STANDARD › Übersichtlichkeit): oben im Space höchstens fünf Kacheln — offen · überfällig · nächste 7 Tage · kritisch ·
// wartet — und darunter EINE Zeile „Wer hat was“ je Person im Haushalt (+ „ohne Zuständige“). Jede Kachel und jede Person ist ein Filter (Klick =
// gefilterte Liste darunter, noch ein Klick = zurück). Rechnet nichts selbst: `firmenLage` (lib/aufgaben/firmen-lage.ts). Kritisch pulsiert.

import type { CSSProperties } from 'react';
import { FARBE as C, SCHRIFT, TYP, LEUCHT, TIEF } from '@/lib/make-one/design';
import { hauch } from '@/lib/make-one/hauch';
import { Lage, type LageEintrag } from '../ui';
import { firmenLage } from '@/lib/aufgaben/firmen-lage';
import type { AufgabenFilter } from '@/lib/aufgaben/struktur';
import type { Task } from '@/types/tasks';
import type { Person } from './hilfe';

export function FirmenLage({ tasks, spaceId, heute, personen, ich, filter, setFilter }: {
  tasks: readonly Task[]; spaceId: string; heute: string; personen: readonly Person[]; ich: string;
  filter: AufgabenFilter; setFilter: (f: Partial<AufgabenFilter>) => void;
}) {
  const l = firmenLage(tasks, spaceId, heute, personen.map(p => p.speicher));
  const an = (faellig: AufgabenFilter['faellig']) => filter.faellig === faellig;
  const faellig = (f: AufgabenFilter['faellig']) => () => setFilter({ faellig: an(f) ? 'alle' : f, status: 'offen' });
  const eintraege: LageEintrag[] = [
    { id: 'offen', wert: String(l.offen), label: 'offen', unter: l.ohneDatum ? `${l.ohneDatum} ohne Datum` : 'alle mit Datum', onClick: () => setFilter({ faellig: 'alle', status: 'offen', person: undefined }) },
    { id: 'ueberfaellig', wert: String(l.ueberfaellig), label: an('ueberfaellig') ? 'überfällig · gefiltert' : 'überfällig', unter: l.ueberfaellig ? 'zuerst erledigen oder neu planen' : 'nichts liegen geblieben', bedeutung: l.ueberfaellig ? 'kritisch' : 'gut', onClick: faellig('ueberfaellig') },
    { id: 'bald', wert: String(l.bald), label: an('woche') ? 'nächste 7 Tage · gefiltert' : 'nächste 7 Tage', unter: l.heute ? `davon ${l.heute} heute` : 'heute nichts fällig', bedeutung: l.heute ? 'achtung' : 'neutral', onClick: faellig('woche') },
    { id: 'kritisch', wert: String(l.kritisch), label: 'kritisch', unter: l.kritisch ? 'pulsieren in der Liste' : 'keine kritische offen', bedeutung: l.kritisch ? 'kritisch' : 'neutral' },
    ...(l.wartet ? [{ id: 'wartet', wert: String(l.wartet), label: 'wartet', unter: 'auf eine andere Aufgabe', bedeutung: 'achtung' as const }] : []),
  ];
  const chip = (aktiv: boolean, farbe: string): CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '4px 12px', borderRadius: 999, cursor: 'pointer',
    fontFamily: SCHRIFT.text, fontSize: TYP.bedien, color: aktiv ? farbe : C.inkDim,
    border: `1px solid ${aktiv ? TIEF.rand(farbe) : hauch(.1)}`, background: aktiv ? TIEF.flaeche(farbe) : hauch(.03),
  });
  const personAn = (p: string) => filter.person === p;
  const umschalten = (p: string) => setFilter({ person: personAn(p) ? undefined : p, personen: personen.map(x => x.speicher), wer: 'alle' });
  return (
    <div style={{ display: 'grid', gap: 10, margin: '0 0 14px' }}>
      <Lage eintraege={eintraege} label="Lage dieser Firma" />
      {personen.length > 0 && (
        <div role="group" aria-label="Wer hat was" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: TYP.mikro, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: C.inkLeise, marginRight: 4 }}>Wer hat was</span>
          {l.jePerson.map(j => {
            const p = personen.find(x => x.speicher === j.person);
            return (
              <button key={j.person} type="button" aria-pressed={personAn(j.person)} onClick={() => umschalten(j.person)} className="fassbar" style={chip(personAn(j.person), C.aktiv)}
                title={`Nur Aufgaben, für die ${p?.name ?? j.person} zuständig ist`}>
                <b style={{ color: personAn(j.person) ? C.aktiv : C.ink, fontWeight: 600 }}>{j.person === ich ? `${p?.name ?? j.person} (du)` : p?.name ?? j.person}</b>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{j.offen} offen</span>
                {j.ueberfaellig > 0 && <span style={{ color: LEUCHT.kritisch, fontVariantNumeric: 'tabular-nums' }}>{j.ueberfaellig} überfällig</span>}
                {j.bald > 0 && <span style={{ color: LEUCHT.achtung, fontVariantNumeric: 'tabular-nums' }}>{j.bald} in 7 Tagen</span>}
              </button>
            );
          })}
          {l.ohneZustaendig > 0 && (
            <button type="button" aria-pressed={personAn('')} onClick={() => umschalten('')} className="fassbar" style={chip(personAn(''), LEUCHT.achtung)} title="Offene Aufgaben, für die niemand aus eurem Haushalt zuständig ist — eine Person zuweisen">
              <b style={{ fontWeight: 600 }}>ohne Zuständige</b><span style={{ fontVariantNumeric: 'tabular-nums' }}>{l.ohneZustaendig}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
