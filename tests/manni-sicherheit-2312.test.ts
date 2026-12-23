// ─── Sicherheitsprüfung 23.12.: drei Lücken aus dem Unterschied zum geprüften Stand — Wächter ─────────────────────────────────────────
//   1. Protokolle: `von` nur beim Anlegen; ändert eine andere Person, fällt `von` weg (keine Automatik im Namen der ersten Person).
//   2. Hintergrund-Auswertung: nur eigene Protokolle, Termin-Bezug nur aus eigenem Business-Termin.
//   4. WhatsApp: eine ältere Nachricht wird nie für eine neue eingeordnet.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const lies = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('Protokolle: `von` bleibt bei der Person, die es angelegt hat', () => {
  const route = lies('app/api/state/meetings/route.ts');
  it('kein Nachtragen von `von` beim Ändern (Altprotokolle bleiben ohne)', () => {
    expect(route).not.toMatch(/f\.meetings\[i\]\.von \?\? person/);
  });
  it('ändert eine andere Person, bleibt `von` nur, wenn es dieselbe Person ist', () => {
    expect(route).toMatch(/alt\.von && alt\.von === person \? \{ von: alt\.von \}/);
  });
});

describe('Hintergrund-Auswertung: nur eigene Protokolle und eigene Business-Termine', () => {
  const s = lies('lib/manni/gespraech-auswerten-server.ts') + lies('lib/manni/eigener-termin.ts');
  it('fremdes Protokoll im Hintergrund → abgelehnt', () => {
    expect(s).toMatch(/m && auto && \(m as \{ von\?: string \}\)\.von !== auto\.person/);
  });
  it('Termin-Bezug im Hintergrund nur über die Eigen- und Business-Prüfung', () => {
    expect(s).toMatch(/const bezugErlaubt = !auto \|\| !m\.terminId \|\| await \(await import\('\.\/eigener-termin'\)\)\.eigenerBusinessTermin\(auto\.person, m\.terminId\)/);
    expect(s).toMatch(/spaceVonKalender\(r\.einstellungen, t\.kalender\) !== 'business'/);
    expect(s).toMatch(/terminIstEigen\(/);
  });
  it('die Prüfung ist fail-closed (Fehler → kein Bezug)', () => {
    expect(s).toMatch(/\} catch \{ return false; \}/);
  });
  it('der Hintergrund-Lauf reicht die Person an die Quelle weiter', () => {
    expect(s).toMatch(/protokollQuelle\(input, auto \? \{ person \} : undefined\)/);
  });
});

describe('WhatsApp: nur die Nachricht des Ereignisses wird eingeordnet', () => {
  const s = lies('lib/manni/ausloeser-server.ts');
  it('der Zeitpunkt des Ereignisses geht mit', () => {
    expect(s).toMatch(/antwortAusschnitt\(person, e\.bezug\.gespraech, b, e\.art === 'neue-whatsapp' \? kontaktId : undefined, e\.am\)/);
  });
  it('ein Gespräch älter als 10 Minuten vor dem Ereignis zählt nicht', () => {
    expect(s).toMatch(/Date\.parse\(am\) < Date\.parse\(ab\) - 10 \* 60_000\) return null/);
  });
});
