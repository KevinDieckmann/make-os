// 23.12.: ein kurzes Diktat nach dem Anruf (ein Satz) ist auswertbar; Dateien und Protokolle behalten die Mindestlänge.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { abschnitteAus, GESPRAECH_GRENZEN } from '@/lib/manni/gespraech-auswerten';

const SATZ = 'Gutes Gespräch, sie wollen im März starten.';

describe('Diktat kurz', () => {
  it('Vorgabe lehnt einen Satz ab, die Diktat-Grenze nimmt ihn', () => {
    expect(SATZ.length).toBeLessThan(GESPRAECH_GRENZEN.minZeichen);
    expect(abschnitteAus(SATZ)).toMatchObject({ ok: false, grund: 'kurz' });
    expect(abschnitteAus(SATZ, undefined, undefined, GESPRAECH_GRENZEN.minZeichenDiktat)).toMatchObject({ ok: true, teile: [SATZ] });
    expect(abschnitteAus('Ja, gut.', undefined, undefined, GESPRAECH_GRENZEN.minZeichenDiktat)).toMatchObject({ ok: false, grund: 'kurz' });
  });
  it('der Server nimmt die kurze Grenze NUR für Text aus der Eingabe', () => {
    const src = readFileSync('lib/manni/gespraech-auswerten-server.ts', 'utf8');
    expect(src).toMatch(/q\.art === 'text' \? GESPRAECH_GRENZEN\.minZeichenDiktat : GESPRAECH_GRENZEN\.minZeichen/);
  });
});
