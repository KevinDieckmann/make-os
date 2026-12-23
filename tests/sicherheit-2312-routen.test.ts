// ─── Sicherheits-Audit 23.12. — Routen, die seit 9d9e9475f neu oder geändert sind ─────────────────────────────────────────────────────
// Wächter (statisch, ohne Server):
//   · /api/state/meetings: POST und DELETE prüfen die Bau-Kennung (geteilter Bestand; ein Speichern stößt seit 23.12. die Meeting-Automatik an).
//   · /api/heute/briefing: liefert die Route den Vertriebs-Block (Markttraktion), notiert sie den Lesezugriff — nur Kennungen und Anzahl.
//   · Vertriebs-Morgenlauf: erst die fail-closed Sperre der Instanz (Not-Aus, unlesbar, Budget, Instanz privat), dann nur Business-Personen ohne Team-Konten.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const lies = (f: string) => readFileSync(f, 'utf8');
const methode = (q: string, name: string) => {
  const start = q.indexOf(`export async function ${name}(`);
  expect(start, name).toBeGreaterThan(-1);
  const rest = q.slice(start + 10);
  const ende = rest.search(/\nexport (async )?function /);
  return ende < 0 ? rest : rest.slice(0, ende);
};

describe('Sicherheits-Audit 23.12. — Routen', () => {
  it('meetings: POST und DELETE mit bauPruefen direkt nach dem Tor', () => {
    const q = lies('app/api/state/meetings/route.ts');
    for (const m of ['POST', 'DELETE']) {
      const k = methode(q, m);
      const tor = k.indexOf('imHaushaltDesInhabers(req)');
      const bau = k.indexOf('bauPruefen(req)');
      expect(tor, m).toBeGreaterThan(-1);
      expect(bau, m).toBeGreaterThan(tor);
      // vor dem ersten Schreiben
      const schreiben = k.search(/updateJson|saveJson/);
      if (schreiben > -1) expect(bau, m).toBeLessThan(schreiben);
    }
  });

  it('heute/briefing: Vertriebs-Block nur mit Lese-Protokoll (Bereich firmen, nur Kennungen/Anzahl)', () => {
    const q = lies('app/api/heute/briefing/route.ts');
    expect(q).toMatch(/if \(space === 'business' && b\.vertrieb\) leseZugriff\(req, 'firmen', \{ ids: b\.vertrieb\.haengen\.top\.map\(d => d\.id\), anzahl:/);
  });

  it('Vertriebs-Morgenlauf: Sperre der Instanz zuerst, Personen nur aus businessPersonen', () => {
    const q = lies('lib/manni/vertrieb-assist-server.ts');
    const k = methode(q, 'vertriebMorgenlauf');
    expect(k).toMatch(/sperreDerInstanz\(\)\.catch\(\(\) => 'unlesbar'/);
    expect(k).toMatch(/businessPersonen\(\)/);
    expect(k).not.toMatch(/haushaltPersonen/);
    expect(k.indexOf('sperreDerInstanz')).toBeLessThan(k.indexOf('melde('));
  });
});

describe('24.12.: Meeting-Protokolle nie still gekürzt', () => {
  it('kein slice auf den Bestand, neues über der Grenze → 413', async () => {
    const { readFileSync } = await import('node:fs');
    const q = readFileSync('app/api/state/meetings/route.ts', 'utf8');
    expect(q).not.toMatch(/f\.meetings\s*=\s*f\.meetings\.slice\(/);
    expect(q).toMatch(/throw new ZuVieleMeetings\(\)/);
    expect(q).toMatch(/status: 413/);
  });
});
