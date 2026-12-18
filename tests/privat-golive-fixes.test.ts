// Wächter: Go-live-Fixes der privaten App (29.11.) — Freigaben ohne Sackgasse, Art. 15/17 für Familie und Ernährung, nie still kürzen,
// Stand/409 in den Familien-Listen, Build-Kennung in den Privat-Routen, Morgenlauf je Instanz-Art.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startBestand, wendeFamilieAn, setzeFelder, FAMILIE_GRENZEN } from '../lib/familie/speicher';
import { PaarFehler } from '../lib/familie/paar-schreiben';
import { familieMitStand } from '../lib/familie/listen-stand';
import { familieVonPerson } from '../lib/familie/ohne-person';
import { visionTeilSetzen, VisionVerboten } from '../lib/familie/vision';
import { sauberDatei, wendeAn, grenzFehler, altwegGrenze, ernaehrungVonPerson, ernaehrungOhnePerson, ERNAEHRUNG_GRENZEN } from '../lib/ernaehrung/modell';
import { laufInArt } from '../lib/instanz/laeufe';

const J = '2026-11-29T08:00:00.000Z';
const quelle = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('Freigaben in der privaten App', () => {
  it('ZoePanel verlinkt /os/stapel nur außerhalb von Maki, Maki entscheidet im Fenster', () => {
    const z = quelle('components/os/ManniPanel.tsx');
    expect(z).toMatch(/stapelOffen > 0 && !istMaki\(\) && \(\s*<Link href="\/os\/stapel"/);
    expect(z).toContain('<MakiFreigaben');
    const m = quelle('components/privat/MakiFreigaben.tsx');
    expect(m).toContain("/api/manni/stapel?space=privat");
    expect(m).not.toMatch(/href=\{?["'`]\/os\/stapel/);
    expect(quelle('components/privat/raeume/Raeume.tsx')).toContain('<MakiFreigaben zuhause');
  });
});

describe('Ernährung — nie still kürzen', () => {
  it('sauberDatei kürzt beim Lesen keine Liste', () => {
    const viele = Array.from({ length: ERNAEHRUNG_GRENZEN.einkauf + 50 }, (_, i) => ({ id: `e${i}`, text: `Posten ${i}`, erledigt: false }));
    expect(sauberDatei({ einkauf: viele }).einkauf).toHaveLength(viele.length);
  });
  it('zu langer Text und volle Liste → abgelehnt mit Grund, grenzFehler liefert den Satz', () => {
    const f = sauberDatei({});
    const lang = wendeAn(f, [{ liste: 'einkauf', op: 'upsert', eintrag: { id: 'x', text: 'a'.repeat(300), erledigt: false } }], 'p1', J);
    expect(lang.datei.einkauf).toHaveLength(0);
    expect(grenzFehler(lang.abgelehnt)).toMatch(/Zu lang/);
    const voll = sauberDatei({ einkauf: Array.from({ length: ERNAEHRUNG_GRENZEN.einkauf }, (_, i) => ({ id: `e${i}`, text: 'x', erledigt: false })) });
    const r = wendeAn(voll, [{ liste: 'einkauf', op: 'upsert', eintrag: { id: 'neu', text: 'Milch', erledigt: false } }], 'p1', J);
    expect(grenzFehler(r.abgelehnt)).toMatch(/voll/);
    expect(altwegGrenze({ grundsaetze: 'a'.repeat(2001) })).toMatch(/Zu lang/);
    expect(altwegGrenze({ grundsaetze: 'kurz' })).toBeNull();
  });
  it('Routen kürzen keine ops mehr (413 statt slice)', () => {
    for (const p of ['app/api/state/ernaehrung/route.ts', 'app/api/haushalt/route.ts', 'app/api/sport/route.ts']) {
      const q = quelle(p).split('\n').filter(z => !z.trim().startsWith('//')).join('\n');
      expect(q, p).not.toMatch(/ops\.slice\(0,|\.slice\(0, ?(200|MAX_OPS)\)/);
      expect(q, p).toContain('413');
    }
  });
  it('Art. 15/17: nur das eigene Konto-Profil', () => {
    const f = { profile: [{ person: 'p1', konto: true }, { person: 'p2', konto: true }, { person: 'gast', konto: false }] } as unknown as Parameters<typeof ernaehrungVonPerson>[0];
    expect(ernaehrungVonPerson(f, 'p1')).toHaveLength(1);
    const o = ernaehrungOhnePerson(f, 'p1');
    expect(o.anzahl).toBe(1);
    expect(o.datei.profile.map(p => p.person)).toEqual(['p2', 'gast']);
  });
});

describe('Familie — Stand je Eintrag, Teil-Merge, Grenzen', () => {
  const mitVereinbarung = () => wendeFamilieAn(startBestand(J), [{ liste: 'vereinbarungen', op: 'upsert', eintrag: { id: 'v1', text: 'Alt', wer: 'beide', faellig: null, status: 'offen' } }], 'p1', J).familie;
  it('veralteter Stand → 409 mit konflikte, nichts gespeichert', () => {
    const f = mitVereinbarung();
    const stand = (familieMitStand(f, 'p1').vereinbarungen[0] as unknown as { stand: string }).stand;
    const f2 = wendeFamilieAn(f, [{ liste: 'vereinbarungen', op: 'upsert', eintrag: { id: 'v1', text: 'Neu von p2' }, stand }], 'p2', J).familie;
    expect(f2.vereinbarungen[0]).not.toHaveProperty('stand');
    try {
      wendeFamilieAn(f2, [{ liste: 'vereinbarungen', op: 'upsert', eintrag: { id: 'v1', text: 'Neu von p1' }, stand }], 'p1', J);
      throw new Error('kein 409');
    } catch (e) {
      expect(e).toBeInstanceOf(PaarFehler);
      expect((e as PaarFehler).status).toBe(409);
      expect((e as PaarFehler).konflikte?.[0]).toMatchObject({ liste: 'vereinbarungen', id: 'v1' });
    }
  });
  it('Upsert ohne Stand führt nur die mitgeschickten Felder zusammen', () => {
    const f = wendeFamilieAn(mitVereinbarung(), [{ liste: 'vereinbarungen', op: 'upsert', eintrag: { id: 'v1', status: 'erledigt' } }], 'p2', J).familie;
    expect(f.vereinbarungen[0]).toMatchObject({ text: 'Alt', status: 'erledigt', wer: 'beide' });
  });
  it('Profil über der Grenze → 413 statt gekürzt', () => {
    expect(() => setzeFelder(startBestand(J), { profil: { stress: 'a'.repeat(FAMILIE_GRENZEN.profil + 1) } }, 'p1', J)).toThrow(PaarFehler);
  });
  it('Vision feldweise: veraltetes Leitbild → 409, zu langes → 413', () => {
    const alt = { jahr: 2026, leitbild: 'Alt', ziele: [], traeume: [] };
    expect(() => visionTeilSetzen(alt, { leitbild: 'Neu', leitbildVorher: 'Anders' }, 'p1', 2026)).toThrow(VisionVerboten);
    expect(() => visionTeilSetzen(alt, { leitbild: 'a'.repeat(1501), leitbildVorher: 'Alt' }, 'p1', 2026)).toThrow(VisionVerboten);
    const r = visionTeilSetzen(alt, { ziel: { id: 'z1', text: 'Reisen', erreicht: false } }, 'p1', 2026);
    expect(r.ok && r.vision.ziele.map(z => z.id)).toEqual(['z1']);
  });
  it('Art. 15: familieVonPerson nimmt nur Eigenes', () => {
    let f = mitVereinbarung();
    f = wendeFamilieAn(f, [{ liste: 'vereinbarungen', op: 'upsert', eintrag: { id: 'v2', text: 'Fremd', wer: 'p1', faellig: null, status: 'offen' } }], 'p2', J).familie;
    const eigen = familieVonPerson(f, 'p1');
    expect(eigen.map(e => (e.eintrag as { id?: string }).id)).toContain('v1');
    expect(eigen.map(e => (e.eintrag as { id?: string }).id)).not.toContain('v2');
  });
});

describe('Build-Kennung in den Privat-Routen', () => {
  const ROUTEN = ['state/ernaehrung', 'haushalt', 'haushalt/aktion', 'haushalt/pruefliste', 'haushalt/umzug', 'privat', 'state/rituale', 'ernaehrung/bild', 'ernaehrung/vorschlag', 'ernaehrung/rezept', 'sport'];
  it.each(ROUTEN)('%s ruft bauPruefen', r => {
    expect(quelle(`app/api/${r}/route.ts`)).toMatch(/bauPruefen\(req\)/);
  });
});

describe('Morgenlauf je Instanz-Art', () => {
  const BUSINESS = ['produkte-papierkorb', 'produkte-fortschritt', 'event-nachfassen', 'fulfillment', 'website-eingaenge', 'crm-papierkorb', 'gesellschaften', 'head-recht', 'kapazitaet-aufraeumen', 'wochenplan-festhalten', 'prozesse'];
  it('Business-Schritte stehen hinter laufInArt und laufen in privat nicht', () => {
    const q = quelle('app/api/tagesstart/route.ts');
    for (const n of BUSINESS) {
      expect(q, n).toContain(`if (laufInArt('${n}')) try {`);
      expect(laufInArt(n, 'privat'), n).toBe(false);
      expect(laufInArt(n, 'voll'), n).toBe(true);
      expect(laufInArt(n, 'business'), n).toBe(true);
    }
  });
  it('Selbstständigkeit bleibt in privat: Angebote, Mahnungen, Rechnungen ohne Tor', () => {
    const q = quelle('app/api/tagesstart/route.ts');
    for (const kopf of ['// 0) Angebote', '// 0f2) Mahnvorschläge', '// 0f3) Rechnungen vorbereiten']) {
      const i = q.indexOf(kopf);
      expect(i, kopf).toBeGreaterThan(-1);
      expect(q.slice(i, q.indexOf('try {', i)), kopf).not.toContain('laufInArt');
    }
  });
});
