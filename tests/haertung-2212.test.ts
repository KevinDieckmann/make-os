// Härtung 1 (22.12.): Sprung-Adressen aus Telegram/Vision Control bleiben unter /os — keine Punkt-Segmente, auch nicht kodiert.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { eigenerPfad } from '@/lib/manni/telegram-zug';

describe('Härtung 22.12. · eigene Adressen ohne Punkt-Segmente', () => {
  it('lehnt „..“ und kodiertes %2e im Pfad ab', () => {
    for (const h of ['/os/../api/konto/ich', '/os/..', '/os/%2e%2e/api/x', '/os/%2E%2e/api', '/os/.%2e/api', '/os/./x/../../api', '/os/a/..?x=1']) {
      expect(eigenerPfad(h), h).toBe(false);
    }
  });
  it('lässt normale Adressen und Punkte in Werten durch', () => {
    for (const h of ['/os', '/os/manni?space=business', '/os/kalender?offen=t-1', '/os/wissen?n=a..b', '/os/deals?k=d-1#x', '/os/v1.2']) {
      expect(eigenerPfad(h), h).toBe(true);
    }
  });
  it('buehneOeffnen nutzt dieselbe Sperre', () => {
    const q = readFileSync('components/os/manni/buehne-oeffnen.ts', 'utf8');
    expect(q).toMatch(/const eigen = [^\n]*%2e/);
  });
});

describe('Härtung 22.12. · Brain-Chat zeigt nur Loop-Funde der eigenen Sicht', () => {
  it('loopFundeFuerChat filtert mit loopInSicht, die Route reicht ?space= durch, die Ansicht schickt den Bereich', () => {
    const server = readFileSync('lib/brain/wissens-loops-server.ts', 'utf8');
    expect(server).toMatch(/loopFundeFuerChat\(heute = localDay\(\), tage = 14, sicht\?: 'privat' \| 'business'/);
    expect(server).toMatch(/fundeLesen\(heute, tage\)\)\.filter\([^\n]*loopInSicht\(l, sicht\)/);
    expect(readFileSync('lib/manni/brain-chat.ts', 'utf8')).toMatch(/loopFundeFuerChat\(undefined, undefined, bereich\)/);
    expect(readFileSync('app/api/manni/wissen/route.ts', 'utf8')).toMatch(/frageBrain\([^\n]*sichtDerAnfrage\(req\)\)/);
    expect(readFileSync('components/os/WissenView.tsx', 'utf8')).toMatch(/\/api\/manni\/wissen\?space=\$\{bereichWahl\}/);
  });
});
