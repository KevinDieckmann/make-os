import { describe, expect, it } from 'vitest';
import { ausblickRechnen, ausblickSatz, AUSBLICK_PUNKTE } from '@/lib/heute/ausblick';
import { readFileSync } from 'node:fs';

const heute = '2026-12-28'; // Montag
const leer = { heute, termine: [], fristen: [], aufgaben: [] };

describe('Heute: die nächsten 14 Tage', () => {
  it('14 Tage ab heute, ohne alles ruhig', () => {
    const a = ausblickRechnen(leer);
    expect(a.tage).toHaveLength(14);
    expect(a.tage[0].tag).toBe(heute);
    expect(a.tage.every(t => t.ton === 'ruhig')).toBe(true);
    expect(a.satz).toBe('Die nächsten zwei Wochen sind ruhig.');
  });
  it('Termin-Stunden je Tag, Ganztägiges zählt nicht als Zeit', () => {
    const a = ausblickRechnen({ ...leer, termine: [
      { start: `${heute}T09:00:00`, ende: `${heute}T12:30:00`, ganztags: false },
      { start: `${heute}T14:00:00`, ende: `${heute}T17:00:00`, ganztags: false },
      { start: '2026-12-29T00:00:00', ende: '2026-12-30T00:00:00', ganztags: true },
    ] });
    expect(a.tage[0]).toMatchObject({ stunden: 6.5, termine: 2, ton: 'eng' });
    expect(a.tage[1]).toMatchObject({ stunden: 0, termine: 1, ton: 'ruhig' });
  });
  it('Rot nur bei Folge: kritische Aufgabe, Kündigungs-, Steuer-/Pflichtfrist', () => {
    const a = ausblickRechnen({ ...leer,
      fristen: [
        { id: 's', art: 'steuer', tag: '2027-01-10', titel: 'USt-Voranmeldung', href: '/os/kalender' },
        { id: 'm', art: 'meilenstein', tag: '2026-12-30', titel: 'Meilenstein', href: '/os/planung' },
        { id: 'k', art: 'vertrag', tag: '2026-12-31', titel: 'Vertrag', href: '/os/unternehmen', kuendigung: true },
        { id: 'x', art: 'steuer', tag: '2027-03-01', titel: 'außerhalb', href: '/os' },
        { id: 'e', art: 'steuer', tag: '2026-12-29', titel: 'erledigt', href: '/os', erledigt: true },
      ],
      aufgaben: [
        { id: 'a1', titel: 'Kritisch', faellig: '2027-01-02', kritisch: true, href: '/os/aufgaben' },
        { id: 'a2', titel: 'Normal', faellig: '2026-12-29', kritisch: false, href: '/os/aufgaben' },
        { id: 'a3', titel: 'Alt', faellig: '2026-12-20', kritisch: false, href: '/os/aufgaben' },
      ] });
    const ton = (tag: string) => a.tage.find(t => t.tag === tag)!.ton;
    expect(ton('2027-01-10')).toBe('brennt');
    expect(ton('2026-12-31')).toBe('brennt');
    expect(ton('2027-01-02')).toBe('brennt');
    expect(ton('2026-12-30')).toBe('voll');
    expect(ton('2026-12-29')).toBe('voll');
    expect(a.ueberfaellig).toBe(1);
    // Rote zuerst, nach Tag; danach alles nach Tag (am selben Tag Fristen vor Aufgaben). Außerhalb und Erledigtes fehlt.
    expect(a.punkte.map(p => p.id)).toEqual(['f:k', 'a:a1', 'f:s', 'a:a2', 'f:m']);
    expect(a.punkte.filter(p => p.ton !== 'brennt').every(p => p.ton === 'voll')).toBe(true);
    expect(a.punkte.length).toBeLessThanOrEqual(AUSBLICK_PUNKTE);
    expect(a.satz).toBe('3 Tage brennen. Als Erstes: Vertrag am Do 31.12. Dazu 1 überfällig.');
  });
  it('höchstens fünf Punkte, der Rest gezählt', () => {
    const aufgaben = Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, titel: `A${i}`, faellig: '2026-12-29', kritisch: false, href: '/os/aufgaben' }));
    const a = ausblickRechnen({ ...leer, aufgaben });
    expect(a.punkte).toHaveLength(5);
    expect(a.weitere).toBe(3);
    expect(a.tage[1].ton).toBe('eng');
  });
  it('Satz: morgen und eng', () => {
    expect(ausblickSatz([{ tag: heute, stunden: 7, termine: 3, fristen: 0, aufgaben: 0, ton: 'eng' }], [{ id: 'x', art: 'aufgabe', titel: 'Angebot', tag: '2026-12-29', inTagen: 1, href: '/os', grund: 'Aufgabe fällig', ton: 'voll' }], 0))
      .toBe('1 Tag ist eng. Als Erstes: Angebot morgen.');
  });
  it('Server liest nur über die gefilterten Wege und den Bereich', () => {
    const s = readFileSync('lib/heute/ausblick-server.ts', 'utf8');
    expect(s).toContain('ladeAufgabenSicht(person)');
    expect(s).toContain('maskieren(t, person)');
    expect(s).toContain('!t.maskiert');
    expect(s).toContain("spaceVonKalender(einst, t.kalender) === bereich");
    expect(s).toContain('f.bereich === bereich');
    expect(s).toContain('spaceVonAufgabe(t, orgs) === bereich');
    expect(s).toContain('privatAusgeblendetFuer');
  });
});

describe('Heute: seit gestern (Business)', async () => {
  const { seitGesternAus } = await import('@/lib/heute/seit-gestern');
  it('zählt je Art und Kennung einmal, ohne Mails und unbekannte Arten', () => {
    const s = seitGesternAus([
      { id: 'e1', art: 'neuer-lead' }, { id: 'e2', art: 'neuer-lead' }, { id: 'e2', art: 'neuer-lead' },
      { id: 'e3', art: 'zahlungseingang' }, { id: 'e4', art: 'neue-mail' }, { id: 'e5', art: 'unbekannt' },
    ]);
    expect(s.teile.map(t => [t.art, t.n])).toEqual([['zahlungseingang', 1], ['neuer-lead', 2]]);
    expect(s.satz).toBe('Seit gestern: 1 Zahlungseingang · 2 neue Leads.');
    expect(s.teile.every(t => t.href.startsWith('/os'))).toBe(true);
  });
  it('leer → ruhiger Satz', () => {
    expect(seitGesternAus([]).teile).toEqual([]);
  });
  it('Privat bekommt das Delta nie', () => {
    const s = readFileSync('lib/heute/briefing-server.ts', 'utf8');
    expect(s).toContain("const seitGestern = bereich === 'business'");
  });
});

describe('Route /api/heute/briefing reicht Ausblick und Seit-gestern durch', () => {
  it('beide Felder stehen in der Antwort, Seit-gestern nur Business', () => {
    const s = readFileSync('app/api/heute/briefing/route.ts', 'utf8');
    expect(s).toContain('ausblick: b.ausblick');
    expect(s).toContain("space === 'business' && b.seitGestern");
  });
});
