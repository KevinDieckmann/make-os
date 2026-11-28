// ─── Private App ohne Maschinerie (28.11., Kevin: „kein MAKE OS mit Head of IT … das Brain muss nicht im Vordergrund stehen … kein Finanzscore“) ─
// Klickrunde: Einstellungen „nur das Nötige“ (Server 404, nicht nur versteckt), Maki nur als Leiste unten, keine Scores außer Gesundheit.
// Wächter: in `privat` gibt es Head of IT, Bauplan, Brain, Agenten, Freigaben, Loops, Score- und Fokus-Seite nicht (Middleware → 404 über
// `seiteInArt`); Leiste, Mehr-Blatt, Einstellungen und Suche führen nie dorthin. In `voll` und `business` bleibt alles wie bisher.
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { InstanzArt } from '@/lib/instanz/art';

const VARS = ['NEXT_PUBLIC_MAKE_OS_INSTANZ', 'MAKE_OS_INSTANZ'] as const;
const vorher = Object.fromEntries(VARS.map(v => [v, process.env[v]]));
afterEach(() => {
  for (const v of VARS) { if (vorher[v] === undefined) delete process.env[v]; else process.env[v] = vorher[v]; }
  vi.resetModules();
});

async function inArt(art: InstanzArt) {
  vi.resetModules();
  for (const v of VARS) process.env[v] = art;
  const [routenArten, spaces, einstellungen, seiten, raeume] = await Promise.all([
    import('@/lib/instanz/routen-arten'), import('@/lib/make-one/spaces'), import('@/lib/make-one/einstellungen'), import('@/lib/make-one/seiten'),
    import('@/lib/make-one/zuhause-raeume'),
  ]);
  return { routenArten, spaces, einstellungen, seiten, raeume };
}

const MASCHINERIE = ['/os/hoi', '/os/bauplan', '/os/datenbasis', '/os/onboarding/zusammenarbeit', '/os/wissen', '/os/agenten', '/os/stapel', '/os/loop', '/os/score', '/os/fokus'];

describe('private App ohne Maschinerie', { timeout: 120_000 }, () => {
  it('die Seiten gibt es in privat nicht — in voll und business schon', async () => {
    const m = await inArt('privat');
    for (const p of MASCHINERIE) {
      expect(m.routenArten.SEITEN_NICHT_PRIVAT.some(k => p === k || p.startsWith(`${k}/`)), p).toBe(true);
      expect(m.routenArten.seiteInArt(p, 'privat'), p).toBe(false);
      expect(m.routenArten.seiteInArt(`${p}/irgendwas`, 'privat'), p).toBe(false);
      expect(m.routenArten.seiteInArt(p, 'voll'), p).toBe(true);
      expect(m.routenArten.seiteInArt(p, 'business'), p).toBe(true);
    }
    // was bleibt: die Einrichtung, Konto, Datenschutz, Was ist neu
    for (const p of ['/os/onboarding', '/os/onboarding/gemeinsam', '/os/konto', '/os/datenschutz', '/os/neuigkeiten', '/os/system'])
      expect(m.routenArten.seiteInArt(p, 'privat'), p).toBe(true);
  });

  it('Leiste, Mehr-Blatt, Einstellungen und Suche führen in privat nie in die Maschinerie', async () => {
    const m = await inArt('privat');
    const hrefs = [
      ...m.spaces.PRIVAT_APP_LEISTE.map(e => e.href),
      ...m.raeume.MEHR_EINTRAEGE.map(e => e.href),
      ...m.einstellungen.einstellungenFuer({ nurBusiness: false }).flatMap(g => g.eintraege.map(e => e.href)),
      ...m.seiten.seitenFuer(m.seiten.SEITEN_SUCHE, { nurBusiness: false }).map(t => t.href),
    ];
    for (const h of hrefs) {
      const pfad = h.split(/[?#]/)[0];
      expect(MASCHINERIE.some(k => pfad === k || pfad.startsWith(`${k}/`)), h).toBe(false);
    }
    expect(m.spaces.PRIVAT_APP_LEISTE.some(e => e.href === '/os/stapel')).toBe(false);
    // Einstellungen: kein Head of IT, kein Bauplan, keine Dienste-Seite
    const einst = m.einstellungen.einstellungenFuer({ nurBusiness: false }).flatMap(g => g.eintraege.map(e => e.href));
    for (const weg of ['/os/hoi', '/os/bauplan', '/os/verbindungen', '/os/datenbasis']) expect(einst, weg).not.toContain(weg);
  });

  it('voll bleibt bitgleich: Einstellungen zeigen Head of IT und Bauplan weiter', async () => {
    const m = await inArt('voll');
    const einst = m.einstellungen.einstellungenFuer({ nurBusiness: false }).flatMap(g => g.eintraege.map(e => e.href));
    expect(einst).toContain('/os/hoi');
    expect(einst).toContain('/os/bauplan');
  });
});
