import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PRIVAT_APP_LEISTE } from '../lib/make-one/spaces';
import { linkInArt } from '../lib/instanz/routen-arten';
import { WEG } from '../lib/wege';

// Private Instanz (27.11.): die Handy-Leiste unten darf nie auf eine Seite zeigen, die es in der privaten App nicht gibt.
describe('Handy-Leiste der privaten Instanz', () => {
  const quelle = readFileSync('components/os/Leiste.tsx', 'utf8');
  it('nennt Heute · Chat · Menü · Maki · Familie', () => {
    expect(quelle).toContain("HANDY_LEISTE_PRIVAT = ['Heute', 'Chat', 'Menü', 'Maki', 'Familie']");
  });
  it('Chat, Kalender und Familie stehen in der Leiste der privaten App und sind dort erreichbar', () => {
    for (const label of ['Chat', 'Kalender', 'Familie']) {
      const e = PRIVAT_APP_LEISTE.find(x => x.label === label);
      expect(e, label).toBeTruthy();
      expect(linkInArt(e!.href, 'privat'), label).toBe(true);
    }
  });
  it('Inbox und Netzwerken gibt es privat nicht — deshalb ersetzt', () => {
    expect(linkInArt(WEG.inbox(), 'privat')).toBe(false);
    expect(linkInArt(WEG.netzwerken(), 'privat')).toBe(false);
  });
});
